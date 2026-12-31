import { useMemo, useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import { formatRelative } from "../lib/format";
import { songsOf, suggestedPeople } from "../lib/people";
import { lastSaveMs, statusInfo } from "../lib/songs";
import type { Person, ProjectInfo } from "../types";
import { useVisibleSongs } from "./LibraryView";
import { OUTCOMES, roleLabel } from "./SongPeople";
import { Profiles } from "./ProfileLookup";
import { ConfirmButton, PageHeader, StatusDot, TagEditor, btn, btnDanger, btnPrimary, btnSm, input } from "../ui";
import { dict, plural, tr } from "../i18n";

const T = dict(
  {
    people: "People",
    addPerson: "Add person",
    namePlaceholder: "Name or artist name",
    add: "Add",
    cancel: "Cancel",
    appears: (name: string, n: number) => `${name} appears in the track names of ${n} song${plural(n, "", "s")}`,
    appearsHint: "Add them if they are a real person. Other spellings can be added as aliases on their page.",
    addName: (name: string) => `Add ${name}`,
    moreNames: (n: number) => `${n} more name${plural(n, "", "s")} found in track names`,
    lessNames: "Show fewer",
    noPeople: "No people yet",
    noPeopleHint: "Add the people you work with to credit them on songs and log what you send them.",
    colPerson: "Person",
    colSongs: "Songs",
    colSends: "Sends",
    also: (names: string) => `Also ${names}`,
    songs: (n: number) => `${n} song${plural(n, "", "s")}`,
    sent: (n: number, won: number) => `${n} sent${won ? `, ${won} placed` : ""}`,
    openPerson: (name: string) => `Open ${name}`,
    breadcrumb: "Breadcrumb",
    personName: "Name",
    alsoAppearsAs: "Also appears as",
    aliasHint: "Spellings used in track names. Case doesn't matter.",
    contact: "Contact",
    contactPlaceholder: "Email, @handle, phone…",
    notes: "Notes",
    notesPlaceholder: "What they like, deals, availability…",
    songsTitle: "Songs",
    notOnAny: "Not on any song yet. Credit them on a song's page, or add the spelling used in your track names above.",
    colSong: "Song",
    colRole: "Role",
    colStage: "Stage",
    colSaved: "Saved",
    inTrackNames: "In track names",
    sentTitle: "Sent to them",
    logHint: "Log a send from any song's page, under Credits and sends.",
    removePerson: "Remove this person",
    confirmRemove: "Remove them?",
    removeWhat: "Their credits and their send log go with them. Asks you to confirm.",
  },
  {
    people: "Personnes",
    addPerson: "Ajouter une personne",
    namePlaceholder: "Nom ou nom d'artiste",
    add: "Ajouter",
    cancel: "Annuler",
    appears: (name: string, n: number) => `${name} apparaît dans les noms de pistes de ${n} son${plural(n, "", "s")}`,
    appearsHint: "Ajoute-la si c'est une vraie personne. Les autres orthographes s'ajoutent en alias sur sa page.",
    addName: (name: string) => `Ajouter ${name}`,
    moreNames: (n: number) => `${n} autre${plural(n, "", "s")} nom${plural(n, "", "s")} trouvé${plural(n, "", "s")} dans les noms de pistes`,
    lessNames: "Afficher moins",
    noPeople: "Personne pour l'instant",
    noPeopleHint: "Ajoute les personnes avec qui tu bosses pour les créditer sur les sons et noter ce que tu leur envoies.",
    colPerson: "Personne",
    colSongs: "Sons",
    colSends: "Envois",
    also: (names: string) => `Aussi ${names}`,
    songs: (n: number) => `${n} son${plural(n, "", "s")}`,
    sent: (n: number, won: number) => `${n} envoi${plural(n, "", "s")}${won ? `, ${won} placé${plural(won, "", "s")}` : ""}`,
    openPerson: (name: string) => `Ouvrir ${name}`,
    breadcrumb: "Fil d'Ariane",
    personName: "Nom",
    alsoAppearsAs: "Apparaît aussi comme",
    aliasHint: "Orthographes utilisées dans les noms de pistes. Majuscules ou pas, peu importe.",
    contact: "Contact",
    contactPlaceholder: "E-mail, @pseudo, téléphone…",
    notes: "Notes",
    notesPlaceholder: "Ce qu'il ou elle aime, deals, dispos…",
    songsTitle: "Sons",
    notOnAny: "Sur aucun son pour l'instant. Crédite cette personne sur la page d'un son, ou ajoute au-dessus l'orthographe utilisée dans tes noms de pistes.",
    colSong: "Son",
    colRole: "Rôle",
    colStage: "Étape",
    colSaved: "Enregistré",
    inTrackNames: "Dans les noms de pistes",
    sentTitle: "Envoyé à cette personne",
    logHint: "Note un envoi depuis la page de n'importe quel son, dans Crédits et envois.",
    removePerson: "Supprimer cette personne",
    confirmRemove: "La supprimer ?",
    removeWhat: "Ses crédits et son historique d'envois partent avec elle. Te demande de confirmer.",
  },
);

const CARD = "rounded border border-rule bg-panel shadow-plate";
const H2 = "flex items-baseline gap-2.5 font-display text-[22px] font-semibold uppercase leading-[26px] tracking-[0.01em] text-cream";
const COUNT = "font-mono text-xs font-normal tracking-normal text-engrave";
const TH = "border-b border-rule-strong px-2.5 py-2.5 text-left font-mono text-[10.5px] font-normal uppercase tracking-[0.14em] text-engrave";
const TD = "border-b border-rule px-2.5 py-2.5 align-middle";
const LABEL = "text-[13px] font-semibold text-cream";
/** Names found in track names shown before "N more". */
const NAMES_SHOWN = 1;

export function PeopleView() {
  const openPersonId = useAppStore((s) => s.openPersonId);
  const person = useAppStore((s) => s.workspace.people.find((p) => p.id === s.openPersonId));
  return openPersonId && person ? <PersonDetail person={person} /> : <PeopleList />;
}

function usePitchesOf(personId: string | null) {
  const songsMeta = useAppStore((s) => s.workspace.songs);
  const projects = useAppStore((s) => s.projects);
  return useMemo(() => {
    const byPath = new Map(projects.map((p) => [p.path, p]));
    const out: { song: ProjectInfo | undefined; path: string; pitch: NonNullable<(typeof songsMeta)[string]["pitches"]>[number] }[] = [];
    for (const [path, meta] of Object.entries(songsMeta))
      for (const pitch of meta.pitches ?? [])
        if (!personId || pitch.personId === personId) out.push({ song: byPath.get(path), path, pitch });
    return out.sort((a, b) => b.pitch.date.localeCompare(a.pitch.date));
  }, [songsMeta, projects, personId]);
}

function PeopleList() {
  const songs = useVisibleSongs();
  const workspace = useAppStore((s) => s.workspace);
  const createPerson = useAppStore((s) => s.createPerson);
  const openPerson = useAppStore((s) => s.openPerson);
  const [draft, setDraft] = useState<string | null>(null);
  const [allNames, setAllNames] = useState(false);
  const allPitches = usePitchesOf(null);

  const suggestions = useMemo(() => suggestedPeople(songs, workspace.people).slice(0, 12), [songs, workspace.people]);
  const rows = useMemo(
    () =>
      workspace.people
        .map((p) => ({
          person: p,
          songs: songsOf(p, songs, workspace).length,
          pitches: allPitches.filter((x) => x.pitch.personId === p.id),
        }))
        .sort((a, b) => b.songs + b.pitches.length - (a.songs + a.pitches.length)),
    [workspace, songs, allPitches],
  );
  const t = tr(T);
  const shown = allNames ? suggestions : suggestions.slice(0, NAMES_SHOWN);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto pb-8 pl-6 pr-12 pt-8">
      <PageHeader
        title={t.people}
        actions={
          <button onClick={() => setDraft("")} disabled={draft !== null} className={btnPrimary}>
            <Plus size={15} aria-hidden /> {t.addPerson}
          </button>
        }
      />

      {draft !== null && (
        <form
          className="flex max-w-[720px] shrink-0 flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.trim()) return;
            openPerson(createPerson(draft));
            setDraft(null);
          }}
        >
          <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t.namePlaceholder} aria-label={t.personName} className={`${input} h-10 min-w-[200px] flex-1 !py-0`} />
          <button type="submit" className={btn}>
            {t.add}
          </button>
          <button type="button" onClick={() => setDraft(null)} className={btn}>
            {t.cancel}
          </button>
        </form>
      )}

      {suggestions.length > 0 && (
        <ul className={`${CARD} max-w-[720px] shrink-0`}>
          {shown.map((sug) => (
            <li key={sug.name} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule px-4 py-3 last:border-b-0">
              <div className="min-w-[220px] flex-1">
                <div className="font-semibold text-cream">{t.appears(sug.name, sug.songs)}</div>
                <div className="text-[13px] leading-[18px] text-engrave">{t.appearsHint}</div>
              </div>
              <button onClick={() => createPerson(sug.name)} className={btnSm}>
                <Plus size={15} aria-hidden /> {t.addName(sug.name)}
              </button>
            </li>
          ))}
          {suggestions.length > NAMES_SHOWN && (
            <li className="px-4 py-2">
              <button onClick={() => setAllNames(!allNames)} aria-expanded={allNames} className="rounded text-[13px] text-body underline underline-offset-2 hover:text-cream focus-visible:outline-2 focus-visible:outline-cream">
                {allNames ? t.lessNames : t.moreNames(suggestions.length - NAMES_SHOWN)}
              </button>
            </li>
          )}
        </ul>
      )}

      {rows.length === 0 ? (
        <div className={`${CARD} flex max-w-[560px] shrink-0 flex-col gap-2 p-7`}>
          <h2 className={H2}>{t.noPeople}</h2>
          <p className="text-sm text-body">{t.noPeopleHint}</p>
        </div>
      ) : (
        <table className="w-full max-w-[720px] shrink-0 table-fixed border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th scope="col" className={`${TH} w-[52%]`}>
                {t.colPerson}
              </th>
              <th scope="col" className={`${TH} w-[22%]`}>
                {t.colSongs}
              </th>
              <th scope="col" className={TH}>
                {t.colSends}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ person, songs: n, pitches }) => {
              const wins = pitches.filter((x) => x.pitch.outcome === "placed" || x.pitch.outcome === "sold").length;
              const sub = [person.aliases.length ? t.also(person.aliases.join(", ")) : "", person.contact].filter(Boolean).join(", ");
              return (
                <tr key={person.id} onClick={() => openPerson(person.id)} className="cursor-pointer hover:bg-row-hover">
                  <th scope="row" className={`${TD} text-left font-normal`}>
                    <button onClick={() => openPerson(person.id)} aria-label={t.openPerson(person.name)} className="block max-w-full truncate rounded text-left font-semibold text-cream hover:underline focus-visible:outline-2 focus-visible:outline-cream">
                      {person.name}
                    </button>
                    {sub && <div className="truncate text-[13px] leading-[18px] text-engrave">{sub}</div>}
                  </th>
                  <td className={`${TD} text-[13px] text-body`}>{t.songs(n)}</td>
                  <td className={`${TD} text-[13px] text-body`}>{pitches.length ? t.sent(pitches.length, wins) : ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

function PersonDetail({ person }: { person: Person }) {
  const songs = useVisibleSongs();
  const workspace = useAppStore((s) => s.workspace);
  const updatePerson = useAppStore((s) => s.updatePerson);
  const deletePerson = useAppStore((s) => s.deletePerson);
  const openPerson = useAppStore((s) => s.openPerson);
  const openDetail = useAppStore((s) => s.openDetail);
  const pitches = usePitchesOf(person.id);
  const theirSongs = useMemo(() => songsOf(person, songs, workspace), [person, songs, workspace]);
  const t = tr(T);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto pb-8 pl-6 pr-12 pt-8">
      <nav aria-label={t.breadcrumb} className="flex shrink-0 items-center gap-2 text-[13px] text-engrave">
        <button onClick={() => openPerson(null)} className="rounded text-body hover:text-cream hover:underline focus-visible:outline-2 focus-visible:outline-cream">
          {t.people}
        </button>
        <ChevronRight size={12} aria-hidden />
        <span className="truncate">{person.name}</span>
      </nav>

      <header className="flex shrink-0 items-center gap-4">
        {person.spotify?.imageUrl && <img src={person.spotify.imageUrl} alt="" className="h-14 w-14 shrink-0 rounded-[3px] object-cover" />}
        <h1 className="min-w-0 break-words font-display text-[52px] font-semibold uppercase leading-[54px] tracking-[0.01em] text-cream">{person.name}</h1>
      </header>

      <div className="grid shrink-0 grid-cols-[minmax(280px,320px)_minmax(0,1fr)] items-start gap-6">
        <div className="flex min-w-0 flex-col gap-6">
          <div className={`${CARD} flex flex-col gap-4 p-5`}>
            <label className="flex flex-col gap-1.5">
              <span className={LABEL}>{t.personName}</span>
              <input value={person.name} onChange={(e) => updatePerson(person.id, { name: e.target.value })} className={`${input} h-10 !py-0`} />
            </label>
            <div className="flex flex-col gap-1.5">
              <span className={LABEL}>{t.alsoAppearsAs}</span>
              <TagEditor tags={person.aliases} suggestions={[]} onChange={(aliases) => updatePerson(person.id, { aliases })} />
              <span className="text-[13px] leading-[18px] text-engrave">{t.aliasHint}</span>
            </div>
            <label className="flex flex-col gap-1.5">
              <span className={LABEL}>{t.contact}</span>
              <input value={person.contact} onChange={(e) => updatePerson(person.id, { contact: e.target.value })} placeholder={t.contactPlaceholder} className={`${input} h-10 !py-0`} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={LABEL}>{t.notes}</span>
              <textarea value={person.notes} onChange={(e) => updatePerson(person.id, { notes: e.target.value })} placeholder={t.notesPlaceholder} rows={3} className={`${input} resize-y`} />
            </label>
          </div>
          <Profiles person={person} />
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <section className="flex flex-col gap-2">
            <h2 className={H2}>
              {t.songsTitle} <span className={COUNT}>{theirSongs.length}</span>
            </h2>
            {theirSongs.length === 0 ? (
              <p className={`${CARD} px-5 py-4 text-sm text-body`}>{t.notOnAny}</p>
            ) : (
              <table className="w-full table-fixed border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th scope="col" className={`${TH} w-[34%]`}>
                      {t.colSong}
                    </th>
                    <th scope="col" className={`${TH} w-[24%]`}>
                      {t.colRole}
                    </th>
                    <th scope="col" className={`${TH} w-[22%]`}>
                      {t.colStage}
                    </th>
                    <th scope="col" className={TH}>
                      {t.colSaved}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {theirSongs.map(({ song, credit, detected }) => {
                    const stage = statusInfo(workspace.songs[song.path]?.status);
                    return (
                      <tr key={song.path} onClick={() => openDetail(song.path)} className="cursor-pointer hover:bg-row-hover">
                        <th scope="row" className={`${TD} text-left`}>
                          <button onClick={() => openDetail(song.path)} className="block max-w-full truncate rounded text-left font-semibold text-cream hover:underline focus-visible:outline-2 focus-visible:outline-cream">
                            {song.name}
                          </button>
                        </th>
                        <td className={`${TD} truncate text-[13px] text-body`}>{credit ? `${roleLabel(credit.role)}${credit.split != null ? `, ${credit.split}%` : ""}` : detected ? t.inTrackNames : ""}</td>
                        <td className={TD}>
                          <span className="flex items-center gap-2 text-[13px] text-body">
                            <StatusDot color={stage.color} size={7} glow={false} /> {stage.label}
                          </span>
                        </td>
                        <td className={`${TD} text-[13px] text-engrave`}>{formatRelative(lastSaveMs(song))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>

          <section className="flex flex-col gap-2">
            <h2 className={H2}>
              {t.sentTitle} <span className={COUNT}>{pitches.length}</span>
            </h2>
            {pitches.length === 0 ? (
              <p className={`${CARD} px-5 py-4 text-sm text-body`}>{t.logHint}</p>
            ) : (
              <ul className={CARD}>
                {pitches.map(({ song, path, pitch }) => {
                  const o = OUTCOMES.find((x) => x.id === pitch.outcome);
                  return (
                    <li key={pitch.id} className="border-b border-rule last:border-b-0">
                      <button onClick={() => openDetail(path)} className="flex w-full items-center gap-4 px-4 py-2.5 text-left text-[13px] hover:bg-row-hover focus-visible:outline-2 focus-visible:outline-cream">
                        <span className="w-24 shrink-0 font-mono text-xs text-engrave">{pitch.date}</span>
                        <span className="min-w-0 flex-1 truncate font-semibold text-cream">{song?.name ?? path.split(/[/\\]/).pop()}</span>
                        <span className={`shrink-0 ${o?.tone ?? "text-body"}`}>{o?.label}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-4 border-t border-rule pt-4">
        <ConfirmButton label={t.removePerson} confirmLabel={t.confirmRemove} onConfirm={() => deletePerson(person.id)} className={btnDanger} />
        <p className="min-w-[240px] flex-1 text-[13px] leading-[18px] text-engrave">{t.removeWhat}</p>
      </div>
    </div>
  );
}
