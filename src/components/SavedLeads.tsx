import { Fragment, useMemo, useRef, useState, type MouseEvent } from "react";
import { Check, Copy, FolderOpen, Pause, Play, Plus } from "lucide-react";
import { useDigger } from "../store/useDigger";
import { useAppStore } from "../store/useAppStore";
import * as api from "../lib/tauri";
import { prodMatch, youtubeId } from "../lib/digger";
import { formatRelative } from "../lib/format";
import { dict, tr } from "../i18n";
import type { BeatFile, ProdFile, SavedLead } from "../types";
import { Checkbox, ConfirmButton, btnSm } from "../ui";
import { startSongFromBeat } from "./digger/startSong";
import { ConvertButton, LikeChip, chip, secondary } from "./DigResults";

// The Digger's "Saved prods" tab: every lead saved with "Save to Prods"
// (the text files in the beats folders' `_leads`), newest first, with the
// facts read back from the file. A lead plays again in the docked YouTube
// player; a file in the beats folders whose name matches the title is shown
// as "In your prods" and plays locally. A click on a row opens its notes in
// the Digger's right column (DigNotesPanel). Nothing here downloads anything.

const NB = " ";
const T = dict(
  {
    title: "Saved prods",
    empty: "Nothing saved yet. \"Save to Prods\" on a result keeps its link and facts here, across sessions.",
    downloadedHint: "A beat you downloaded into a beats folder (WAV, MP3, FLAC, OGG, M4A or AIFF) shows up as \"In your prods\" when its file name matches the title. Wrong or missing? Link it by hand.",
    inProds: "In your prods",
    inDownloads: "In your prods (Downloads)",
    foundAt: (path: string) => `Found at ${path}`,
    moveToBeats: "Move to beats folder",
    moveTitle: (name: string) => `Move ${name} from Downloads into your first beats folder`,
    lookInDownloads: "Also look in Downloads",
    lookInDownloadsHint: "Finds prods a converter saved to Downloads, by file name only: nothing is opened. Your computer may ask to allow it once.",
    downloadsUnreadable: "Downloads couldn't be read: allow Hivo in the system settings (Privacy → Files and folders on a Mac).",
    playBeat: (name: string) => `Play ${name}`,
    pauseBeat: (name: string) => `Pause ${name}`,
    playTitle: (title: string) => `Play ${title}`,
    showFile: "Show file",
    remove: "Remove",
    confirmRemove: "Delete the lead file?",
    noLink: "The file has no https link any more.",
    link: "Video link",
    copyLink: "Copy link",
    copied: "Copied",
    copyManual: "Selected: press ⌘C / Ctrl+C",
    savedOn: (when: string) => `Saved ${when}`,
    hasNotes: "Has a note",
    addNote: "Add a note",
    colProd: "Prod",
    colBpm: "BPM",
    colKey: "Key",
    colNote: "Note",
    startSong: "Start a song",
    startSongTitle: "A new song from this beat: its notes and phone memos move to the song; the beat file stays where it is",
    openYoutube: "Open in YouTube",
    openLink: "Open link",
    openNotes: (title: string) => `Notes on ${title}`,
    notThis: "Not this beat",
    notThisTitle: (name: string) => `${name} isn't this prod: stop showing it as "In your prods".`,
    linkedByHand: "Linked by you",
    unlinkedByHand: "Marked as not in your prods",
    resetLink: "Match by name again",
    linkBeat: "This is one of my beats…",
    linkBeatLabel: (title: string) => `Pick the beat file that is ${title}`,
    unrecognised: "Not a lead file Hivo can read (renamed, edited or copied). Show it to fix it, or delete it.",
  },
  {
    title: "Prods enregistrées",
    empty: "Rien d'enregistré pour l'instant. « Garder dans mes prods » sur un résultat garde son lien et ses infos ici, d'une session à l'autre.",
    downloadedHint: `Une prod que tu as téléchargée dans un dossier de prods (WAV, MP3, FLAC, OGG, M4A ou AIFF) apparaît comme « Dans tes prods » quand le nom du fichier correspond au titre. Erreur ou oubli${NB}? Relie-la à la main.`,
    inProds: "Dans tes prods",
    inDownloads: "Dans tes prods (Téléchargements)",
    foundAt: (path: string) => `Trouvée ici${NB}: ${path}`,
    moveToBeats: "Ranger dans le dossier de prods",
    moveTitle: (name: string) => `Déplacer ${name} de Téléchargements vers ton premier dossier de prods`,
    lookInDownloads: "Chercher aussi dans Téléchargements",
    lookInDownloadsHint: `Retrouve les prods qu'un convertisseur a mises dans Téléchargements, par le nom du fichier seulement${NB}: rien n'est ouvert. Ton ordi peut demander l'autorisation une fois.`,
    downloadsUnreadable: `Téléchargements n'a pas pu être lu${NB}: autorise Hivo dans les réglages du système (Confidentialité → Fichiers et dossiers sur Mac).`,
    playBeat: (name: string) => `Écouter ${name}`,
    pauseBeat: (name: string) => `Pause ${name}`,
    playTitle: (title: string) => `Écouter ${title}`,
    showFile: "Voir le fichier",
    remove: "Retirer",
    confirmRemove: "Supprimer le fichier de la prod ?",
    noLink: "Le fichier n'a plus de lien https.",
    link: "Lien de la vidéo",
    copyLink: "Copier le lien",
    copied: "Copié",
    copyManual: "Sélectionné : fais ⌘C / Ctrl+C",
    savedOn: (when: string) => `Enregistrée ${when}`,
    hasNotes: "A une note",
    addNote: "Ajouter une note",
    colProd: "Prod",
    colBpm: "BPM",
    colKey: "Tonalité",
    colNote: "Note",
    startSong: "Démarrer un son",
    startSongTitle: "Un nouveau son à partir de cette prod : ses notes et ses mémos du téléphone passent au son ; le fichier de la prod reste où il est",
    openYoutube: "Ouvrir dans YouTube",
    openLink: "Ouvrir le lien",
    openNotes: (title: string) => `Notes sur ${title}`,
    notThis: "Pas cette prod",
    notThisTitle: (name: string) => `${name} n'est pas cette prod${NB}: ne plus l'afficher « Dans tes prods ».`,
    linkedByHand: "Reliée par toi",
    unlinkedByHand: "Marquée comme pas dans tes prods",
    resetLink: "Comparer par le nom à nouveau",
    linkBeat: "C'est une de mes prods…",
    linkBeatLabel: (title: string) => `Choisis le fichier de prod qui est ${title}`,
    unrecognised: `Pas un fichier de prod que Hivo sait lire (renommé, modifié ou copié). Affiche-le pour le corriger, ou supprime-le.`,
  },
);

/** Beats offered in the "This is one of my beats…" list, at most. */
const MAX_LINK_OPTIONS = 500;

interface Props {
  beats: BeatFile[];
  /** The beat the Digger's own audio element is playing (its path). */
  playingBeat: string | null;
  onPlayBeat: (beat: BeatFile) => void;
  /** The saved prod whose notes are open (its url hash). */
  selected: string | null;
  /** Open a row's notes: from a click on the row (`e`: DiggerView ignores
   * clicks on its controls) or from its Notes button (no `e`). */
  onSelect: (hash: string, e?: MouseEvent) => void;
}

export function SavedLeads({ beats, playingBeat, onPlayBeat, selected, onSelect }: Props) {
  const t = tr(T);
  const leads = useDigger((s) => s.leads);
  const leadError = useDigger((s) => s.leadError);
  const leadBeats = useAppStore((s) => s.workspace.leadBeats);
  const lookInDownloads = useAppStore((s) => !!s.settings.prodMatchDownloads);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const prodScan = useDigger((s) => s.prodScan);
  const moveError = useDigger((s) => s.moveError);
  const reload = useDigger((s) => s.load);
  const files = prodScan?.files ?? [];
  const byName = useMemo(() => beats.slice().sort((a, b) => a.name.localeCompare(b.name)).slice(0, MAX_LINK_OPTIONS), [beats]);

  const demoMode = useAppStore((s) => s.demoMode);

  return (
    <div className="flex max-w-[1100px] flex-col gap-3" aria-label={t.title}>
      {leadError && <div role="alert" className={ALERT}>{leadError}</div>}
      {leads.length === 0 ? (
        <p className="py-4 text-sm text-engrave">{t.empty}</p>
      ) : (
        <>
          <table className="w-full table-fixed border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th className={`${TH} w-[52px]`} />
                <th scope="col" className={TH}>
                  {t.colProd}
                </th>
                <th scope="col" className={`${TH} w-[64px] text-right`}>
                  {t.colBpm}
                </th>
                <th scope="col" className={`${TH} w-[64px]`}>
                  {t.colKey}
                </th>
                <th scope="col" className={`${TH} w-[120px]`}>
                  {t.colNote}
                </th>
                <th className={`${TH} w-[290px]`} />
              </tr>
            </thead>
            <tbody>
              {leads.map((lead) => {
                if (lead.unrecognised) return <UnrecognisedRow key={lead.path} lead={lead} />;
                const found = prodMatch(lead, beats, files, leadBeats?.[lead.hash]);
                return (
                  <LeadRow
                    key={lead.path}
                    lead={lead}
                    beat={found?.beat ?? null}
                    file={found?.file ?? null}
                    manual={leadBeats?.[lead.hash]}
                    linkable={byName}
                    playingBeat={playingBeat}
                    onPlayBeat={onPlayBeat}
                    selected={selected === lead.hash}
                    onSelect={(e) => onSelect(lead.hash, e)}
                    canStart={!demoMode}
                  />
                );
              })}
            </tbody>
          </table>
          {moveError && <div role="alert" className={ALERT}>{moveError}</div>}
          <p className="text-[13px] leading-[18px] text-engrave">{t.downloadedHint}</p>
          <Checkbox checked={lookInDownloads} onChange={(on) => void updateSettings({ prodMatchDownloads: on }).then(() => reload())}>
            <span className="text-[13px] text-body">
              {t.lookInDownloads}
              <span className="block leading-[18px] text-engrave">{t.lookInDownloadsHint}</span>
            </span>
          </Checkbox>
          {lookInDownloads && prodScan?.downloadsUnreadable && <p className="text-[13px] text-warn">{t.downloadsUnreadable}</p>}
        </>
      )}
    </div>
  );
}

const ALERT = "rounded border border-missing/40 bg-missing/10 px-3 py-2 text-[13px] text-cream";
const TH = "border-b border-rule-strong px-2.5 py-2.5 text-left font-mono text-[10.5px] font-normal uppercase tracking-[0.14em] text-engrave";
const TD = "border-b border-rule px-2.5 py-2 align-middle";
const quiet = "rounded text-body underline underline-offset-2 hover:text-cream focus-visible:outline-2 focus-visible:outline-cream";

/** Copying the raw video address: the button sits in the actions row (left
 * of Convert), the address itself is shown as text; when the clipboard is
 * refused the address is selected, ready for ⌘C. */
function useCopyLink(url: string) {
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const field = useRef<HTMLInputElement>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
      window.setTimeout(() => setState("idle"), 3000);
    } catch {
      setState("manual");
      window.setTimeout(() => field.current?.select(), 0);
    }
  };
  return { state, field, copy };
}

/** A `.md` in `_leads` that doesn't read as a lead: shown, revealable, deletable. */
function UnrecognisedRow({ lead }: { lead: SavedLead }) {
  const t = tr(T);
  const deleteLead = useDigger((s) => s.deleteLead);
  return (
    <tr>
      <td className={TD} />
      <td colSpan={3} className={TD}>
        <span className="block truncate text-body" title={lead.path}>
          {lead.title}.md
        </span>
        <span className="block text-[13px] leading-[18px] text-engrave">{t.unrecognised}</span>
      </td>
      <td colSpan={2} className={TD}>
        <span className="flex items-center justify-end gap-3">
          <button type="button" onClick={() => void api.revealInFileManager(lead.path)} className={btnSm}>
            <FolderOpen size={14} aria-hidden /> {t.showFile}
          </button>
          <ConfirmButton label={t.remove} confirmLabel={t.confirmRemove} onConfirm={() => void deleteLead(lead.path)} className={`${quiet} text-[13px]`} />
        </span>
      </td>
    </tr>
  );
}

interface RowProps {
  lead: SavedLead;
  beat: BeatFile | null;
  /** No beat in the list, but a file that confirms it (AIFF in a beats folder, or Downloads). */
  file: ProdFile | null;
  /** The user's own link (`Workspace.leadBeats`): a path, null, or none. */
  manual: string | null | undefined;
  linkable: BeatFile[];
  playingBeat: string | null;
  onPlayBeat: (b: BeatFile) => void;
  selected: boolean;
  onSelect: (e?: MouseEvent) => void;
  /** "Start a song" is off on sample data, like in the notes panel. */
  canStart: boolean;
}

/** One saved prod: the row says what it is and offers the two things you do
 * most (start a song on it, open it); selecting it opens its notes beside
 * the list and unfolds the rest (link, convert, the file, the beat it is). */
function LeadRow({ lead, beat, file, manual, linkable, playingBeat, onPlayBeat, selected, onSelect, canStart }: RowProps) {
  const t = tr(T);
  const moveProdToBeats = useDigger((s) => s.moveProdToBeats);
  const [moving, setMoving] = useState(false);
  const setLeadBeat = useAppStore((s) => s.setLeadBeat);
  const setPlaying = useDigger((s) => s.setPlaying);
  const deleteLead = useDigger((s) => s.deleteLead);
  const hasNote = useAppStore((s) => !!s.workspace.leadNotes?.[lead.hash]);
  const id = lead.url ? youtubeId(lead.url) : null;
  const link = useCopyLink(lead.url);
  const who = [lead.producer, lead.year].filter(Boolean).join(", ");
  const sub = [who, t.savedOn(lead.savedOn || formatRelative(lead.modifiedAtMs))].filter(Boolean).join(" · ");
  const localPlaying = !!beat && playingBeat === beat.path;
  const cell = `${TD} ${selected ? "bg-raised" : ""}`;

  return (
    <Fragment>
      <tr onClick={(e) => onSelect(e)} className={`cursor-pointer ${selected ? "" : "hover:bg-row-hover"}`}>
        <td className={cell}>
          {beat ? (
            <button type="button" onClick={() => onPlayBeat(beat)} aria-label={localPlaying ? t.pauseBeat(beat.name) : t.playBeat(beat.name)} title={beat.name} className={`${btnSm} !px-2`}>
              {localPlaying ? <Pause size={13} aria-hidden /> : <Play size={13} aria-hidden />}
            </button>
          ) : id ? (
            <button type="button" onClick={() => setPlaying({ id, title: lead.title })} aria-label={t.playTitle(lead.title)} className={`${btnSm} !px-2`}>
              <Play size={13} aria-hidden />
            </button>
          ) : null}
        </td>
        <td className={cell}>
          <span className="block truncate font-semibold text-cream" title={lead.title}>
            {lead.title}
          </span>
          <span className="flex min-w-0 items-center gap-2">
            {beat && (
              <span className={`${chip(true)} shrink-0 whitespace-nowrap !py-0`} title={beat.path}>
                {t.inProds}
              </span>
            )}
            {file && (
              <span className={`${chip(true)} shrink-0 whitespace-nowrap !py-0`} title={t.foundAt(file.path)}>
                {file.place === "downloads" ? t.inDownloads : t.inProds}
              </span>
            )}
            <span className="min-w-0 truncate text-[13px] leading-[18px] text-engrave">{sub}</span>
          </span>
        </td>
        <td className={`${cell} text-right font-mono text-xs text-body`}>{lead.bpm != null ? Math.round(lead.bpm) : ""}</td>
        <td className={`${cell} font-mono text-xs text-body`}>{lead.key ?? ""}</td>
        <td className={cell}>
          <button type="button" onClick={() => onSelect()} aria-label={t.openNotes(lead.title)} aria-pressed={selected} className={`${quiet} text-[13px] ${hasNote ? "" : "!text-engrave"}`}>
            {hasNote ? t.hasNotes : t.addNote}
          </button>
        </td>
        <td className={cell}>
          <span className="flex items-center justify-end gap-2">
            {beat && canStart && (
              <button type="button" title={t.startSongTitle} onClick={() => startSongFromBeat(beat)} className={btnSm}>
                <Plus size={14} aria-hidden /> {t.startSong}
              </button>
            )}
            {lead.url && (
              <button type="button" onClick={() => void api.openExternal(lead.url)} className={btnSm}>
                {id ? t.openYoutube : t.openLink}
              </button>
            )}
          </span>
        </td>
      </tr>
      {selected && (
        <tr>
          <td className={`${TD} bg-raised`} />
          <td colSpan={5} className={`${TD} bg-raised !pt-0 pb-3`}>
            <div className="flex flex-col gap-2">
              {lead.traits.length > 0 && <div className="truncate text-[13px] text-body">{lead.traits.join(" · ")}</div>}
              {lead.summary && <p className="line-clamp-2 text-[13px] leading-[18px] text-body">{lead.summary}</p>}
              {lead.url ? (
                <input
                  ref={link.field}
                  readOnly
                  value={lead.url}
                  onFocus={(e) => e.currentTarget.select()}
                  aria-label={t.link}
                  className="w-full bg-transparent font-mono text-xs text-engrave focus:text-cream focus:outline-none"
                />
              ) : (
                <p className="text-[13px] text-engrave">{t.noLink}</p>
              )}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-engrave">
                {beat && manual === undefined && (
                  <button type="button" onClick={() => setLeadBeat(lead.hash, null)} title={t.notThisTitle(beat.name)} className={quiet}>
                    {t.notThis}
                  </button>
                )}
                {manual !== undefined && (
                  <>
                    <span>{manual === null ? t.unlinkedByHand : t.linkedByHand}</span>
                    <button type="button" onClick={() => setLeadBeat(lead.hash, undefined)} className={quiet}>
                      {t.resetLink}
                    </button>
                  </>
                )}
                {!beat && !file && linkable.length > 0 && (
                  <select
                    value=""
                    onChange={(e) => e.target.value && setLeadBeat(lead.hash, e.target.value)}
                    aria-label={t.linkBeatLabel(lead.title)}
                    className="h-8 max-w-[18rem] rounded border border-rule-strong bg-well px-2 text-[13px] text-body focus:border-cream focus:outline-none"
                  >
                    <option value="">{t.linkBeat}</option>
                    {linkable.map((b) => (
                      <option key={b.path} value={b.path}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {file?.place === "downloads" && (
                  <button
                    type="button"
                    disabled={moving}
                    onClick={() => {
                      setMoving(true);
                      void moveProdToBeats(file.path).finally(() => setMoving(false));
                    }}
                    title={t.moveTitle(file.name)}
                    className={`${secondary} flex items-center gap-1`}
                  >
                    <FolderOpen size={11} aria-hidden /> {t.moveToBeats}
                  </button>
                )}
                {beat && id && (
                  <button type="button" onClick={() => setPlaying({ id, title: lead.title })} aria-label={t.playTitle(lead.title)} className={`${secondary} flex items-center gap-1`}>
                    <Play size={11} aria-hidden /> YouTube
                  </button>
                )}
                {lead.url && (
                  <button type="button" onClick={() => void link.copy()} aria-label={t.copyLink} className={`${secondary} flex items-center gap-1`}>
                    {link.state === "copied" ? <Check size={11} aria-hidden /> : <Copy size={11} aria-hidden />}
                    {link.state === "copied" ? t.copied : link.state === "manual" ? t.copyManual : t.copyLink}
                  </button>
                )}
                {lead.url && <ConvertButton url={lead.url} />}
                {lead.url && <LikeChip id={id ?? lead.url} title={lead.title} />}
                <button type="button" onClick={() => void api.revealInFileManager(lead.path)} className={`${secondary} flex items-center gap-1`}>
                  <FolderOpen size={11} aria-hidden /> {t.showFile}
                </button>
                <ConfirmButton label={t.remove} confirmLabel={t.confirmRemove} onConfirm={() => void deleteLead(lead.path)} className={`${quiet} ml-auto text-[13px]`} />
              </div>
            </div>
          </td>
        </tr>
      )}
    </Fragment>
  );
}
