import { useMemo, useState } from "react";
import { CalendarDays, ChevronDown, ChevronRight, List, Plus } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import { buildCalendar, monthLabel, undatedReleasedSongs, type CalendarEntry } from "../../lib/calendar";
import { releaseOverview } from "../../lib/home";
import { PageHeader, StatusDot, ViewSwitch, btn, btnPrimary, btnSm, input } from "../../ui";
import { CoverTile, DateTile, Progress, T_RELEASE, kindLabel, releaseLine } from "./shared";
import { openReleaseTab } from "./ReleasePage";
import { dict, plural, tr } from "../../i18n";

const T = dict(
  {
    title: "Releases",
    view: "View",
    list: "List",
    dates: "Dates",
    newRelease: "New release",
    releaseTitle: "Release title",
    create: "Create",
    cancel: "Cancel",
    empty: "No releases yet",
    emptyBody: "A release groups songs under one title and one date. Create one, then add songs from your library.",
    open: (title: string) => `Open ${title}`,
    finishedMeans: "Finished means the track is in Prep, Release or Promotion.",
    undated: (n: number) => `${n} song${plural(n, "", "s")} in Release or Promotion ${plural(n, "has", "have")} no date, so ${plural(n, "it is", "they are")} not listed here. Put ${plural(n, "it", "them")} on a release to give ${plural(n, "it", "them")} one.`,
    showSongs: (n: number) => (n === 1 ? "Show the song" : `Show the ${n} songs`),
    hideSongs: "Hide them",
    noDates: "No release dates yet",
    noDatesHint: "Give a release a date, or set a release date in a song's Launch Kit. It shows up here with how ready it is.",
    nothingPlanned: "Nothing is planned after today.",
    noDateYet: "No date yet",
    setDate: "Set a date",
    openRelease: "Open release",
    openKit: "Open kit",
    line: (kind: string, tracks: string, when: string) => `${kind}, ${tracks}, ${when}`,
    daysAgo: (n: number) => (n === 1 ? "out since yesterday" : `out for ${n} days`),
    released: "Already out",
    showFewer: "Show fewer",
    showAll: (n: number) => `Show all ${n}`,
  },
  {
    title: "Sorties",
    view: "Vue",
    list: "Liste",
    dates: "Dates",
    newRelease: "Nouvelle sortie",
    releaseTitle: "Titre de la sortie",
    create: "Créer",
    cancel: "Annuler",
    empty: "Pas encore de sortie",
    emptyBody: "Une sortie regroupe des sons sous un titre et une date. Crées-en une, puis ajoute des sons depuis ta bibliothèque.",
    open: (title: string) => `Ouvrir ${title}`,
    finishedMeans: "Fini veut dire que le morceau est en Prépa, Sortie ou Promo.",
    undated: (n: number) => `${n} son${plural(n, "", "s")} en Sortie ou Promo ${plural(n, "n'a", "n'ont")} pas de date, donc ${plural(n, "il n'est", "ils ne sont")} pas listé${plural(n, "", "s")} ici. Mets-${plural(n, "le", "les")} dans une sortie pour ${plural(n, "lui", "leur")} en donner une.`,
    showSongs: (n: number) => (n === 1 ? "Voir le son" : `Voir les ${n} sons`),
    hideSongs: "Les masquer",
    noDates: "Pas encore de date de sortie",
    noDatesHint: "Donne une date à une sortie, ou mets une date de sortie dans le Launch Kit d'un son. Elle s'affiche ici avec où elle en est.",
    nothingPlanned: "Rien de prévu après aujourd'hui.",
    noDateYet: "Pas encore de date",
    setDate: "Choisir une date",
    openRelease: "Ouvrir la sortie",
    openKit: "Ouvrir le kit",
    line: (kind: string, tracks: string, when: string) => `${kind}, ${tracks}, ${when}`,
    daysAgo: (n: number) => (n === 1 ? "sortie depuis hier" : `sortie depuis ${n} jours`),
    released: "Déjà sorties",
    showFewer: "Afficher moins",
    showAll: (n: number) => `Tout afficher (${n})`,
  },
);

const H2 = "font-display text-[22px] font-semibold uppercase leading-[26px] tracking-[0.01em] text-cream";
const CARD = "rounded border border-rule bg-panel shadow-plate";
const PAST_SHOWN = 5;

/** Releases, as a list or by date. The two are views of the same releases:
 * the switch in the header picks one. */
export function ReleasesView() {
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  const workspace = useAppStore((s) => s.workspace);
  const createAlbum = useAppStore((s) => s.createAlbum);
  const openAlbum = useAppStore((s) => s.openAlbum);
  const [draft, setDraft] = useState<string | null>(null);
  const t = tr(T);
  const dates = view === "calendar";

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-6 overflow-y-auto pb-8 pl-6 pr-12 pt-8">
      <PageHeader
        title={t.title}
        actions={
          <>
            <ViewSwitch<"albums" | "calendar">
              label={t.view}
              value={dates ? "calendar" : "albums"}
              onChange={(v) => (v === "albums" ? openAlbum(null) : setView("calendar"))}
              options={[
                { id: "albums", label: t.list, icon: <List size={14} aria-hidden /> },
                { id: "calendar", label: t.dates, icon: <CalendarDays size={14} aria-hidden /> },
              ]}
            />
            <button onClick={() => setDraft("")} disabled={draft !== null} className={btnPrimary}>
              <Plus size={15} aria-hidden /> {t.newRelease}
            </button>
          </>
        }
      />

      {draft !== null && (
        <form
          className="flex max-w-[560px] shrink-0 flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const id = createAlbum(draft);
            setDraft(null);
            openAlbum(id);
          }}
        >
          <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t.releaseTitle} aria-label={t.releaseTitle} className={`${input} h-10 min-w-[200px] flex-1 !py-0`} />
          <button type="submit" className={btn}>
            {t.create}
          </button>
          <button type="button" onClick={() => setDraft(null)} className={btn}>
            {t.cancel}
          </button>
        </form>
      )}

      {workspace.albums.length === 0 && !dates ? (
        draft === null && (
          <div className={`${CARD} flex max-w-[560px] flex-col items-start gap-3 p-7`}>
            <h2 className={H2}>{t.empty}</h2>
            <p className="text-sm text-body">{t.emptyBody}</p>
          </div>
        )
      ) : dates ? (
        <DatesView />
      ) : (
        <ListView />
      )}
    </div>
  );
}

function ListView() {
  const workspace = useAppStore((s) => s.workspace);
  const projects = useAppStore((s) => s.projects);
  const openAlbum = useAppStore((s) => s.openAlbum);
  const t = tr(T);
  const tl = tr(T_RELEASE);
  const rows = useMemo(() => workspace.albums.map((a) => releaseOverview(a, projects, workspace)), [workspace, projects]);
  return (
    <>
      <ul className="flex shrink-0 flex-col gap-3">
        {rows.map((r) => (
          <li key={r.album.id}>
            <button
              onClick={() => openAlbum(r.album.id)}
              aria-label={t.open(r.album.title)}
              className={`${CARD} flex w-full flex-wrap items-center gap-x-5 gap-y-3 px-5 py-4 text-left hover:border-rule-strong hover:bg-row-hover focus-visible:outline-2 focus-visible:outline-cream`}
            >
              <CoverTile album={r.album} />
              <span className="min-w-[220px] flex-[2_1_260px]">
                <span className="block truncate font-display text-[28px] font-semibold uppercase leading-[30px] tracking-[0.01em] text-cream">{r.album.title}</span>
                <span className="block text-sm text-body">{releaseLine(r)}</span>
              </span>
              <span className="grid min-w-[280px] flex-[3_1_320px] grid-cols-2 gap-5">
                <Progress label={tl.tracksFinished} value={r.finished} total={r.album.trackPaths.length} />
                <Progress label={tl.kitsAccepted} value={r.kitsAccepted} total={r.album.trackPaths.length} />
              </span>
              <ChevronRight size={16} aria-hidden className="shrink-0 text-engrave" />
            </button>
          </li>
        ))}
      </ul>
      <p className="shrink-0 text-[13px] text-engrave">{t.finishedMeans}</p>
    </>
  );
}

function DatesView() {
  const projects = useAppStore((s) => s.projects);
  const workspace = useAppStore((s) => s.workspace);
  const openAlbum = useAppStore((s) => s.openAlbum);
  const openLaunchKit = useAppStore((s) => s.openLaunchKit);
  const openDetail = useAppStore((s) => s.openDetail);
  const [showUndated, setShowUndated] = useState(false);
  const [showAllPast, setShowAllPast] = useState(false);
  const t = tr(T);
  const tl = tr(T_RELEASE);

  const entries = useMemo(() => buildCalendar(projects, workspace), [projects, workspace]);
  const undatedSongs = useMemo(() => undatedReleasedSongs(projects, workspace), [projects, workspace]);
  const undatedReleases = workspace.albums.filter((a) => !a.releaseDate);
  const upcoming = entries.filter((e) => e.daysAway >= 0);
  const past = entries.filter((e) => e.daysAway < 0).reverse();
  const months = useMemo(() => {
    const groups: { label: string; items: CalendarEntry[] }[] = [];
    for (const e of upcoming) {
      const label = monthLabel(e.dateMs);
      const last = groups[groups.length - 1];
      if (last?.label === label) last.items.push(e);
      else groups.push({ label, items: [e] });
    }
    return groups;
  }, [upcoming]);

  const row = (e: CalendarEntry, isPast = false) => {
    const total = e.tracks.length;
    const when = e.daysAway >= 0 ? tl.inDays(e.daysAway) : t.daysAgo(-e.daysAway);
    return (
      <li key={e.key} className={`${CARD} flex flex-wrap items-start gap-x-5 gap-y-3 px-5 py-4 ${isPast ? "opacity-70" : ""}`}>
        <DateTile ms={e.dateMs} />
        <div className="flex min-w-[240px] flex-1 flex-col gap-2.5">
          <div>
            <h3 className="truncate font-display text-[26px] font-semibold uppercase leading-[28px] tracking-[0.01em] text-cream">{e.title}</h3>
            <div className="text-sm text-body">{t.line(kindLabel(e.kind), tl.tracks(total), when)}</div>
          </div>
          {total > 0 && (
            <div className="grid max-w-[520px] grid-cols-2 gap-5">
              <Progress label={tl.tracksFinished} value={e.finished} total={total} />
              <Progress label={tl.kitsAccepted} value={e.kitsAccepted} total={total} />
            </div>
          )}
          {e.checks.length > 0 && (
            <ul className="flex flex-col gap-0.5 text-[13px] leading-[18px]">
              {e.checks.map((c) => (
                <li key={c.message} className={c.level === "warn" ? "text-warn" : "text-engrave"}>
                  {c.message}
                </li>
              ))}
            </ul>
          )}
        </div>
        <button onClick={() => (e.source.type === "album" ? openAlbum(e.source.id) : openLaunchKit(e.source.path))} className={btnSm}>
          {e.source.type === "album" ? t.openRelease : t.openKit} <ChevronRight size={15} aria-hidden />
        </button>
      </li>
    );
  };

  return (
    <>
      {undatedSongs.length > 0 && (
        <div className={`${CARD} flex shrink-0 flex-col gap-3 px-4 py-3`}>
          <div className="flex flex-wrap items-center gap-3.5">
            <StatusDot color="var(--color-warn)" glow={false} />
            <span className="min-w-[240px] flex-1 text-sm text-body">{t.undated(undatedSongs.length)}</span>
            <button onClick={() => setShowUndated(!showUndated)} aria-expanded={showUndated} className={btnSm}>
              {showUndated ? t.hideSongs : t.showSongs(undatedSongs.length)}
            </button>
          </div>
          {showUndated && (
            <ul className="flex flex-wrap gap-2 border-t border-rule pt-3">
              {undatedSongs.map((p) => (
                <li key={p.path}>
                  <button onClick={() => openDetail(p.path)} className="rounded-[3px] bg-raised px-2.5 py-[5px] text-[13px] text-body hover:text-cream focus-visible:outline-2 focus-visible:outline-cream">
                    {p.name}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {entries.length === 0 && undatedReleases.length === 0 && (
        <div className={`${CARD} flex max-w-[560px] flex-col items-start gap-3 p-7`}>
          <h2 className={H2}>{t.noDates}</h2>
          <p className="text-sm text-body">{t.noDatesHint}</p>
        </div>
      )}
      {upcoming.length === 0 && past.length > 0 && <p className="shrink-0 text-sm text-engrave">{t.nothingPlanned}</p>}

      {months.map((m) => (
        <section key={m.label} className="flex shrink-0 flex-col gap-2.5">
          <h2 className={H2}>{m.label}</h2>
          <ul className="flex flex-col gap-3">{m.items.map((e) => row(e))}</ul>
        </section>
      ))}

      {undatedReleases.length > 0 && (
        <section className="flex shrink-0 flex-col gap-2.5">
          <h2 className={H2}>{t.noDateYet}</h2>
          <ul className="flex flex-col gap-3">
            {undatedReleases.map((a) => (
              <li key={a.id} className={`${CARD} flex flex-wrap items-center gap-4 px-4 py-3`}>
                <CoverTile album={a} size={40} />
                <button onClick={() => openAlbum(a.id)} className="min-w-[200px] flex-1 rounded text-left focus-visible:outline-2 focus-visible:outline-cream">
                  <span className="block truncate font-semibold text-cream hover:underline">{a.title}</span>
                  <span className="block text-[13px] leading-[18px] text-engrave">
                    {kindLabel(a.kind)}, {tl.tracks(a.trackPaths.length)}
                  </span>
                </button>
                <button onClick={() => openReleaseTab(a.id, "details", true)} className={btnSm}>
                  <CalendarDays size={15} aria-hidden /> {t.setDate}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {past.length > 0 && (
        <section className="flex shrink-0 flex-col gap-2.5 border-t border-rule pt-5">
          <h2 className={H2}>
            {t.released} <span className="font-sans text-[13px] font-normal normal-case tracking-normal text-engrave">{past.length}</span>
          </h2>
          <ul className="flex flex-col gap-3">{(showAllPast ? past : past.slice(0, PAST_SHOWN)).map((e) => row(e, true))}</ul>
          {past.length > PAST_SHOWN && (
            <div className="flex">
              <button onClick={() => setShowAllPast((v) => !v)} className={btnSm}>
                <ChevronDown size={15} aria-hidden className={showAllPast ? "rotate-180" : ""} /> {showAllPast ? t.showFewer : t.showAll(past.length)}
              </button>
            </div>
          )}
        </section>
      )}
    </>
  );
}
