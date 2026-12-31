import { useEffect, useMemo, useState } from "react";
import { create } from "zustand";
import { ChevronRight, GripVertical, Pencil, Plus, Search, X } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import { changeStage } from "../../store/stageMoves";
import { useToast } from "../../store/useToast";
import { canRenderInApp } from "../../lib/daws";
import { errorText } from "../../lib/errors";
import { releaseBlockers, releaseOverview } from "../../lib/home";
import { kitCell, kitFolderName } from "../../lib/kitState";
import { buildKit, kitTitleFor, localDayMs } from "../../lib/launchKit";
import { captionSections, runSheet } from "../../lib/releases";
import { ALBUM_COLORS, formatBpm, statusInfo } from "../../lib/songs";
import { kitFiles, revealInFileManager, type KitFile } from "../../lib/tauri";
import type { Album, AlbumKind, ProjectInfo, RunPostId, RunSheet } from "../../types";
import { ReleaseShare } from "../CrewPanel";
import { TaskRows } from "../home/TaskRows";
import { Checkbox, ConfirmButton, KitText, MixdownText, Modal, StatusDot, StatusSelect, Tabs, btn, btnDanger, btnPrimary, btnSm, input } from "../../ui";
import { CoverTile, DateTile, KIND_IDS, T_RELEASE, kindLabel, longDate, releaseLine } from "./shared";
import { dict, plural, tr } from "../../i18n";

const T = dict(
  {
    releases: "Releases",
    breadcrumb: "Breadcrumb",
    sections: "Release sections",
    tracksTab: "Tracks",
    runTab: "Run sheet",
    detailsTab: "Details",
    addSongs: "Add songs",
    exportRelease: "Export release",
    exportHint: "Renders every track, numbered, into <export folder>/<release title>.",
    blocking: "What's blocking this release",
    tracklist: "Tracklist",
    dragHint: "Drag the handle to reorder",
    newSong: "New song",
    newSongTitle: "New song for this release",
    colSong: "Song",
    colStage: "Stage",
    colKey: "Key",
    colBpm: "BPM",
    colMixdown: "Mixdown",
    colKit: "Launch Kit",
    reorder: (name: string) => `Reorder ${name}: drag, or use the up and down arrow keys`,
    openKit: (name: string) => `Open the Launch Kit of ${name}`,
    noTracks: "No tracks yet. Add songs from your library.",
    missing: (file: string) => `Missing: ${file} (moved or renamed?)`,
    trackRemove: (name: string) => `Remove ${name} from the release`,
    runIntro: "What to post, and when. Hivo lines up the caption and the files from the launch kit. You post them yourself and tick them off.",
    runFrom: "Captions and shorts from",
    runDates: "Dates are suggestions. Select a date to change it.",
    runNoDate: "Give the release a date to get suggested dates, or select a date to set one.",
    runNoTracks: "Add songs to this release first: the captions and files come from a track's launch kit.",
    postDate: (post: string) => `Date of the ${post} post`,
    backToSuggested: "Back to the suggested date",
    announce: "Announce",
    teaser: "Teaser",
    releaseDay: "Release day",
    followUp: "Follow up",
    announceWhat: "The announce caption with the cover.",
    teaserWhat: "The teaser caption with a short.",
    releaseDayWhat: "The release-day caption, link in bio.",
    followUpWhat: (names: string) => (names ? `Check back with the people you sent tracks to: ${names}.` : "Check back with the people you sent tracks to."),
    captionReady: "Caption drafted",
    captionMissing: "No caption for this post in the kit",
    coverReady: "Final cover ready",
    coverMissing: "Final cover not marked ready",
    shortReady: "Short rendered",
    shortMissing: "Short not rendered",
    nothingToPrepare: "Nothing to prepare",
    copyCaption: "Copy caption",
    copied: "Caption copied",
    showFiles: "Show files",
    hideFiles: "Hide files",
    noFiles: "Nothing in this kit's folder yet. Export the kit first.",
    posted: "Posted",
    facts: "Release facts",
    factsSub: (n: number) => (n === 1 ? "Set once, used by its launch kit" : `Set once, used by all ${n} launch kits`),
    editFacts: "Edit facts",
    done: "Done",
    releaseDate: "Release date",
    type: "Type",
    titleField: "Title",
    label: "Label",
    copyright: "℗ / © line",
    colour: "Colour",
    coverColor: (color: string) => `Cover colour ${color}`,
    notSet: "Not set",
    copyrightAuto: "Not set: each kit writes ℗, the year and the label",
    notes: "Notes",
    editNotes: "Edit notes",
    noNotes: "No notes yet.",
    notesPlaceholder: "Concept, artwork ideas, features, release plan…",
    packageExport: "Package and export",
    exportTitle: "Export the release",
    packageTitle: "Package the projects",
    packageHint: "Zips every track with its samples into <export folder>/Packages/<release title>: for a mix engineer, a collaborator, or archiving.",
    packageRelease: "Package release",
    deleteRelease: "Delete this release",
    deleteWhat: "The songs themselves are kept. Asks you to confirm.",
    deleteConfirm: "Delete the release?",
    addTo: (title: string) => `Add songs to ${title}`,
    search: "Search songs",
    nothing: "Nothing to add",
    cancel: "Cancel",
    addPicked: (n: number) => (n ? `Add ${n} song${plural(n, "", "s")}` : "Add songs"),
  },
  {
    releases: "Sorties",
    breadcrumb: "Fil d'Ariane",
    sections: "Sections de la sortie",
    tracksTab: "Morceaux",
    runTab: "Feuille de route",
    detailsTab: "Détails",
    addSongs: "Ajouter des sons",
    exportRelease: "Exporter la sortie",
    exportHint: "Fait le rendu de chaque morceau, numéroté, dans <dossier d'export>/<titre de la sortie>.",
    blocking: "Ce qui bloque cette sortie",
    tracklist: "Tracklist",
    dragHint: "Fais glisser la poignée pour réordonner",
    newSong: "Nouveau son",
    newSongTitle: "Nouveau son pour cette sortie",
    colSong: "Son",
    colStage: "Étape",
    colKey: "Tonalité",
    colBpm: "BPM",
    colMixdown: "Mixdown",
    colKit: "Launch Kit",
    reorder: (name: string) => `Réordonner ${name} : fais glisser, ou utilise les flèches haut et bas`,
    openKit: (name: string) => `Ouvrir le Launch Kit de ${name}`,
    noTracks: "Pas encore de morceau. Ajoute des sons depuis ta bibliothèque.",
    missing: (file: string) => `Introuvable : ${file} (déplacé ou renommé ?)`,
    trackRemove: (name: string) => `Retirer ${name} de la sortie`,
    runIntro: "Quoi poster, et quand. Hivo prépare le texte et les fichiers depuis le launch kit. Tu postes toi-même et tu coches.",
    runFrom: "Textes et shorts de",
    runDates: "Les dates sont des suggestions. Choisis une date pour la changer.",
    runNoDate: "Donne une date à la sortie pour avoir des dates suggérées, ou choisis une date pour en fixer une.",
    runNoTracks: "Ajoute d'abord des sons à cette sortie : les textes et les fichiers viennent du launch kit d'un morceau.",
    postDate: (post: string) => `Date du post ${post}`,
    backToSuggested: "Revenir à la date suggérée",
    announce: "Annonce",
    teaser: "Teaser",
    releaseDay: "Jour de sortie",
    followUp: "Relance",
    announceWhat: "Le texte d'annonce avec la cover.",
    teaserWhat: "Le texte du teaser avec un short.",
    releaseDayWhat: "Le texte du jour de sortie, lien en bio.",
    followUpWhat: (names: string) => (names ? `Relance les personnes à qui tu as envoyé des morceaux : ${names}.` : "Relance les personnes à qui tu as envoyé des morceaux."),
    captionReady: "Texte rédigé",
    captionMissing: "Pas de texte pour ce post dans le kit",
    coverReady: "Cover finale prête",
    coverMissing: "Cover finale pas marquée prête",
    shortReady: "Short rendu",
    shortMissing: "Short pas rendu",
    nothingToPrepare: "Rien à préparer",
    copyCaption: "Copier le texte",
    copied: "Texte copié",
    showFiles: "Voir les fichiers",
    hideFiles: "Masquer les fichiers",
    noFiles: "Rien dans le dossier de ce kit pour l'instant. Exporte d'abord le kit.",
    posted: "Posté",
    facts: "Infos de la sortie",
    factsSub: (n: number) => (n === 1 ? "Réglées une fois, reprises par son launch kit" : `Réglées une fois, reprises par les ${n} launch kits`),
    editFacts: "Modifier les infos",
    done: "Terminé",
    releaseDate: "Date de sortie",
    type: "Type",
    titleField: "Titre",
    label: "Label",
    copyright: "Ligne ℗ / ©",
    colour: "Couleur",
    coverColor: (color: string) => `Couleur de cover ${color}`,
    notSet: "Pas réglé",
    copyrightAuto: "Pas réglée : chaque kit écrit ℗, l'année et le label",
    notes: "Notes",
    editNotes: "Modifier les notes",
    noNotes: "Pas encore de notes.",
    notesPlaceholder: "Concept, idées de cover, feats, plan de sortie…",
    packageExport: "Paquet et export",
    exportTitle: "Exporter la sortie",
    packageTitle: "Empaqueter les projets",
    packageHint: "Zippe chaque morceau avec ses samples dans <dossier d'export>/Packages/<titre de la sortie> : pour un ingé son, un collaborateur, ou l'archivage.",
    packageRelease: "Empaqueter la sortie",
    deleteRelease: "Supprimer cette sortie",
    deleteWhat: "Les sons eux-mêmes sont gardés. Te demande de confirmer.",
    deleteConfirm: "Supprimer la sortie ?",
    addTo: (title: string) => `Ajouter des sons à ${title}`,
    search: "Chercher un son",
    nothing: "Rien à ajouter",
    cancel: "Annuler",
    addPicked: (n: number) => (n ? `Ajouter ${n} son${plural(n, "", "s")}` : "Ajouter des sons"),
  },
);

const H2 = "flex flex-wrap items-baseline gap-3 font-display text-[22px] font-semibold uppercase leading-[26px] tracking-[0.01em] text-cream";
const SUB = "font-sans text-[13px] font-normal normal-case leading-[18px] tracking-normal text-engrave";
const CARD = "rounded border border-rule bg-panel shadow-plate";
const TH = "border-b border-rule-strong px-2.5 py-2.5 text-left font-mono text-[10.5px] font-normal uppercase tracking-[0.14em] text-engrave";
const TD = "border-b border-rule px-2.5 align-middle";
const LABEL = "text-[13px] font-semibold text-cream";

type ReleaseTab = "tracks" | "run" | "details";

/** Which tab a release opens on (and whether its facts open for editing):
 * set by a link that means it, like "Set a date"; used once. */
const useReleaseTab = create<{ tab: ReleaseTab; edit: boolean }>(() => ({ tab: "tracks", edit: false }));

export function openReleaseTab(id: string, tab: ReleaseTab, edit = false) {
  useReleaseTab.setState({ tab, edit });
  useAppStore.getState().openAlbum(id);
}

function FactRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-rule py-2.5 text-[13px] last:border-b-0">
      <dt className="shrink-0 text-engrave">{label}</dt>
      <dd className="min-w-0 break-words text-right text-cream">{children}</dd>
    </div>
  );
}

/** One release: its tracks and what blocks it, what to post when, and the
 * facts every track's kit reads. */
export function ReleasePage({ album }: { album: Album }) {
  const projects = useAppStore((s) => s.projects);
  const workspace = useAppStore((s) => s.workspace);
  const openAlbum = useAppStore((s) => s.openAlbum);
  const startRender = useAppStore((s) => s.startRender);
  const rendering = useAppStore((s) => s.rendering);
  const demoMode = useAppStore((s) => s.demoMode);
  const [tab, setTab] = useState<ReleaseTab>(() => useReleaseTab.getState().tab);
  const [editFacts] = useState(() => useReleaseTab.getState().edit);
  const [picking, setPicking] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const t = tr(T);

  // The requested tab is for this opening only.
  useEffect(() => useReleaseTab.setState({ tab: "tracks", edit: false }), []);

  const overview = useMemo(() => releaseOverview(album, projects, workspace), [album, projects, workspace]);
  const present = overview.tracks;

  // Renders every track, numbered, into a folder named after the release.
  const exportRelease = () => {
    setMessage(null);
    const byPath = new Map(projects.map((p) => [p.path, p]));
    const numbered = album.trackPaths.map((path, i) => ({ path, p: byPath.get(path), name: "" + String(i + 1).padStart(2, "0") })).filter((x) => x.p);
    startRender(
      numbered.map((x) => x.path),
      { subfolder: album.title, names: numbered.map((x) => `${x.name} - ${x.p!.name}`) },
    ).catch((e) => setMessage({ error: true, text: errorText(e) }));
  };
  const exportOff = demoMode || rendering || present.filter(canRenderInApp).length === 0;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-6 overflow-y-auto pb-8 pl-6 pr-12 pt-8">
      <nav aria-label={t.breadcrumb} className="flex shrink-0 items-center gap-2 text-[13px] text-engrave">
        <button onClick={() => openAlbum(null)} className="rounded text-body hover:text-cream hover:underline focus-visible:outline-2 focus-visible:outline-cream">
          {t.releases}
        </button>
        <ChevronRight size={12} aria-hidden />
        <span className="truncate">{album.title}</span>
      </nav>

      <header className="flex shrink-0 flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <CoverTile album={album} size={64} />
          <div className="min-w-0">
            <h1 className="break-words font-display text-[52px] font-semibold uppercase leading-[54px] tracking-[0.01em] text-cream">{album.title}</h1>
            <div className="mt-1 text-sm text-body">
              {releaseLine(overview)} {present.length > 0 && tr(T_RELEASE).finishedOf(overview.finished, album.trackPaths.length)}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 pb-2">
          <button onClick={() => setPicking(true)} className={btn}>
            <Plus size={15} aria-hidden /> {t.addSongs}
          </button>
          <button onClick={exportRelease} disabled={exportOff} title={t.exportHint} className={btnPrimary}>
            {t.exportRelease}
          </button>
        </div>
      </header>

      <Tabs<ReleaseTab>
        label={t.sections}
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "tracks", label: t.tracksTab },
          { id: "run", label: t.runTab },
          { id: "details", label: t.detailsTab },
        ]}
      />

      {message && (
        <div role={message.error ? "alert" : "status"} className={`shrink-0 rounded border px-3 py-2 text-[13px] ${message.error ? "border-missing/40 bg-missing/10 text-red-300" : "border-rule-strong bg-panel text-body"}`}>
          {message.text}
        </div>
      )}

      {tab === "tracks" && <TracksTab album={album} onMessage={setMessage} />}
      {tab === "run" && <RunSheetTab album={album} tracks={present} />}
      {tab === "details" && <DetailsTab album={album} startEditing={editFacts} exportRelease={exportRelease} exportOff={exportOff} onMessage={setMessage} />}

      {picking && <TrackPicker album={album} onClose={() => setPicking(false)} />}
    </div>
  );
}

function TracksTab({ album, onMessage }: { album: Album; onMessage: (m: { error: boolean; text: string } | null) => void }) {
  const projects = useAppStore((s) => s.projects);
  const workspace = useAppStore((s) => s.workspace);
  const removeTrack = useAppStore((s) => s.removeTrack);
  const moveTrack = useAppStore((s) => s.moveTrack);
  const openDetail = useAppStore((s) => s.openDetail);
  const openLaunchKit = useAppStore((s) => s.openLaunchKit);
  const openNewProject = useAppStore((s) => s.openNewProject);
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const t = tr(T);

  const byPath = useMemo(() => new Map(projects.map((p) => [p.path, p])), [projects]);
  const overview = useMemo(() => releaseOverview(album, projects, workspace), [album, projects, workspace]);
  // Only a release still to come is blocked by anything.
  const blockers = useMemo(() => (overview.daysAway !== null && overview.daysAway < 0 ? [] : releaseBlockers(overview, workspace)), [overview, workspace]);
  const drop = (to: number) => {
    if (dragging !== null && dragging !== to) moveTrack(album.id, dragging, to);
    setDragging(null);
    setOver(null);
  };

  return (
    <>
      {blockers.length > 0 && (
        <section className="flex shrink-0 flex-col gap-2.5">
          <h2 className={H2}>{t.blocking}</h2>
          <TaskRows tasks={blockers} onMessage={onMessage} className={CARD} />
        </section>
      )}

      <section className="flex shrink-0 flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={H2}>
            {t.tracklist}
            {album.trackPaths.length > 1 && <span className={SUB}>{t.dragHint}</span>}
          </h2>
          <button onClick={() => openNewProject({ albumId: album.id, status: "creation" })} title={t.newSongTitle} className={btnSm}>
            <Plus size={15} aria-hidden /> {t.newSong}
          </button>
        </div>
        {album.trackPaths.length === 0 ? (
          <p className={`${CARD} px-5 py-6 text-sm text-engrave`}>{t.noTracks}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] table-fixed border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className={`${TH} w-[4%]`} />
                  <th scope="col" className={`${TH} w-[5%]`}>
                    #
                  </th>
                  <th scope="col" className={`${TH} w-[30%]`}>
                    {t.colSong}
                  </th>
                  <th scope="col" className={`${TH} w-[17%]`}>
                    {t.colStage}
                  </th>
                  <th scope="col" className={`${TH} w-[9%]`}>
                    {t.colKey}
                  </th>
                  <th scope="col" className={`${TH} w-[7%] text-right`}>
                    {t.colBpm}
                  </th>
                  <th scope="col" className={`${TH} w-[13%]`}>
                    {t.colMixdown}
                  </th>
                  <th scope="col" className={`${TH} w-[11%]`}>
                    {t.colKit}
                  </th>
                  <th className={`${TH} w-[4%]`} />
                </tr>
              </thead>
              <tbody>
                {album.trackPaths.map((path, i) => {
                  const p = byPath.get(path);
                  const name = p?.name ?? path.split(/[/\\]/).pop() ?? "";
                  const meta = workspace.songs[path];
                  const kit = p ? kitCell(p, meta, workspace.albums) : null;
                  return (
                    <tr
                      key={path}
                      onDragOver={(e) => {
                        if (dragging === null) return;
                        e.preventDefault();
                        setOver(i);
                      }}
                      onDrop={() => drop(i)}
                      className={`group h-[43px] hover:bg-row-hover ${dragging === i ? "opacity-45" : ""} ${over === i && dragging !== null && dragging !== i ? "[&>td]:border-b-cream" : ""}`}
                    >
                      <td className={TD}>
                        <button
                          draggable={album.trackPaths.length > 1}
                          onDragStart={(e) => {
                            e.dataTransfer.effectAllowed = "move";
                            e.dataTransfer.setData("text/plain", name);
                            setDragging(i);
                          }}
                          onDragEnd={() => (setDragging(null), setOver(null))}
                          onKeyDown={(e) => {
                            if (e.key === "ArrowUp") (e.preventDefault(), moveTrack(album.id, i, i - 1));
                            else if (e.key === "ArrowDown") (e.preventDefault(), moveTrack(album.id, i, i + 1));
                          }}
                          aria-label={t.reorder(name)}
                          title={t.reorder(name)}
                          className="flex h-8 w-6 cursor-grab items-center justify-center rounded text-engrave hover:text-cream focus-visible:outline-2 focus-visible:outline-cream active:cursor-grabbing"
                        >
                          <GripVertical size={14} aria-hidden />
                        </button>
                      </td>
                      <td className={`${TD} font-mono text-xs text-engrave`}>{i + 1}</td>
                      {p ? (
                        <>
                          <th scope="row" className={`${TD} text-left`}>
                            <button onClick={() => openDetail(p.path)} className="max-w-full truncate rounded font-semibold text-cream hover:underline focus-visible:outline-2 focus-visible:outline-cream">
                              {p.name}
                            </button>
                          </th>
                          <td className={TD}>
                            <StatusSelect compact name={p.name} value={meta?.status} onChange={(status) => changeStage([p.path], status)} />
                          </td>
                          <td className={`${TD} font-mono text-xs text-body`}>{meta?.key ?? "–"}</td>
                          <td className={`${TD} text-right font-mono text-xs text-body`}>{p.tempoBpm ? formatBpm(p.tempoBpm) : "–"}</td>
                          <td className={TD}>
                            <MixdownText project={p} />
                          </td>
                          <td className={TD}>
                            <button onClick={() => openLaunchKit(p.path)} aria-label={t.openKit(p.name)} title={t.openKit(p.name)} className="rounded text-left hover:underline focus-visible:outline-2 focus-visible:outline-cream">
                              <KitText state={kit ?? "notStarted"} />
                            </button>
                          </td>
                        </>
                      ) : (
                        <td colSpan={6} className={`${TD} truncate text-engrave`} title={path}>
                          {t.missing(name)}
                        </td>
                      )}
                      <td className={TD}>
                        <button
                          onClick={() => removeTrack(album.id, path)}
                          aria-label={t.trackRemove(name)}
                          title={t.trackRemove(name)}
                          className="flex h-8 w-8 items-center justify-center rounded text-engrave opacity-0 hover:text-cream focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-cream group-focus-within:opacity-100 group-hover:opacity-100"
                        >
                          <X size={14} aria-hidden />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

function RunSheetTab({ album, tracks }: { album: Album; tracks: ProjectInfo[] }) {
  const workspace = useAppStore((s) => s.workspace);
  const captionSetting = useAppStore((s) => s.settings.captionLanguage);
  const updateAlbum = useAppStore((s) => s.updateAlbum);
  const [files, setFiles] = useState<KitFile[]>([]);
  const [open, setOpen] = useState<RunPostId | null>(null);
  const t = tr(T);

  // The track the captions come from: the one picked, else the first whose
  // kit was started, else the first.
  const source = tracks.find((p) => p.path === album.runSheet?.from) ?? tracks.find((p) => !!workspace.songs[p.path]?.launchKit) ?? tracks[0];
  const meta = source ? workspace.songs[source.path] : undefined;
  const captions = useMemo(() => {
    if (!source) return null;
    const fields = buildKit({ project: source, meta: meta ?? {}, people: workspace.people, albums: workspace.albums, analysis: null, captionLanguage: meta?.launchKit?.captionLanguage ?? captionSetting ?? "fr", songs: workspace.songs });
    return captionSections(fields.find((f) => f.id === "captions")?.value ?? "");
  }, [source, meta, workspace, captionSetting]);

  const folder = source ? kitFolderName(meta, kitTitleFor(source, meta ?? {})) : null;
  useEffect(() => {
    let cancelled = false;
    setFiles([]);
    if (folder)
      kitFiles(folder)
        .then((list) => !cancelled && setFiles(list))
        .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [folder]);

  const patch = (next: RunSheet) => updateAlbum(album.id, { runSheet: { ...album.runSheet, ...next } });
  const posts = runSheet(album);
  const is = (f: KitFile, re: RegExp) => re.test(f.relative);
  const filesFor: Record<RunPostId, KitFile[]> = {
    announce: files.filter((f) => is(f, /\.(jpe?g|png)$/i)),
    teaser: files.filter((f) => is(f, /\.(mp4|mov)$/i)),
    releaseDay: files.filter((f) => is(f, /\.(mp4|mov|jpe?g|png)$/i)),
    followUp: [],
  };
  const sentTo = [...new Set(tracks.flatMap((p) => (workspace.songs[p.path]?.pitches ?? []).map((x) => workspace.people.find((person) => person.id === x.personId)?.name)).filter((n): n is string => !!n))];

  if (!source || !captions) return <p className="max-w-[640px] text-sm text-body">{t.runNoTracks}</p>;

  return (
    <div className="flex max-w-[900px] shrink-0 flex-col gap-4">
      <p className="max-w-[640px] text-base leading-6 text-body">{t.runIntro}</p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-3 text-sm text-body">
          {t.runFrom}
          <select value={source.path} onChange={(e) => patch({ from: e.target.value })} className={`${input} h-10 !w-auto min-w-[200px] !py-0`}>
            {tracks.map((p) => (
              <option key={p.path} value={p.path}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <span className="text-[13px] text-engrave">{album.releaseDate ? t.runDates : t.runNoDate}</span>
      </div>

      <ul className={CARD}>
        {posts.map((post) => {
          const name = t[post.id];
          const text = post.id === "followUp" ? "" : captions[post.id];
          const what = post.id === "announce" ? t.announceWhat : post.id === "teaser" ? t.teaserWhat : post.id === "releaseDay" ? t.releaseDayWhat : t.followUpWhat(sentTo.join(", "));
          const extra = post.id === "announce" ? (meta?.launchKit?.finalCoverDone ? { ok: true, text: t.coverReady } : { ok: false, text: t.coverMissing }) : post.id === "teaser" ? (filesFor.teaser.length ? { ok: true, text: t.shortReady } : { ok: false, text: t.shortMissing }) : null;
          const ok = post.id === "followUp" || (!!text && (extra?.ok ?? true));
          const status = post.id === "followUp" ? t.nothingToPrepare : [text ? t.captionReady : t.captionMissing, extra?.text].filter(Boolean).join(". ");
          const ms = localDayMs(post.date);
          return (
            <li key={post.id} className="flex flex-col gap-3 border-b border-rule px-4 py-4 last:border-b-0">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
                <label className="relative cursor-pointer rounded-[3px] border border-rule-strong bg-raised shadow-plate focus-within:border-cream hover:border-engrave" title={t.postDate(name)}>
                  <DateTile ms={ms} />
                  <input
                    type="date"
                    value={post.date ?? ""}
                    aria-label={t.postDate(name)}
                    onClick={(e) => {
                      try {
                        e.currentTarget.showPicker();
                      } catch {
                        // No picker to open by script here: the field still takes a typed date.
                      }
                    }}
                    onChange={(e) => patch({ dates: { ...album.runSheet?.dates, [post.id]: e.target.value || undefined } })}
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                </label>
                <div className="min-w-[220px] flex-1">
                  <h3 className="font-display text-[22px] font-semibold uppercase leading-[26px] tracking-[0.01em] text-cream">{name}</h3>
                  <div className="text-sm text-body">{what}</div>
                  <div className={`flex items-center gap-1.5 text-[13px] leading-[18px] ${ok ? "text-ok" : "text-warn"}`}>
                    <StatusDot color={ok ? "var(--color-ok)" : "var(--color-warn)"} size={6} glow={false} /> {status}
                    {post.picked && album.releaseDate && (
                      <button onClick={() => patch({ dates: { ...album.runSheet?.dates, [post.id]: undefined } })} className="ml-2 rounded text-engrave underline underline-offset-2 hover:text-cream">
                        {t.backToSuggested}
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {post.id !== "followUp" && (
                    <>
                      <button
                        disabled={!text}
                        onClick={() => void navigator.clipboard?.writeText(text).then(() => useToast.getState().show(t.copied))}
                        className={btnSm}
                      >
                        {t.copyCaption}
                      </button>
                      <button onClick={() => setOpen(open === post.id ? null : post.id)} aria-expanded={open === post.id} className={btnSm}>
                        {open === post.id ? t.hideFiles : t.showFiles}
                      </button>
                    </>
                  )}
                  <span className="pl-2">
                    <Checkbox checked={post.postedAtMs !== null} onChange={(on) => patch({ posted: { ...album.runSheet?.posted, [post.id]: on ? Date.now() : undefined } })}>
                      {t.posted}
                    </Checkbox>
                  </span>
                </div>
              </div>
              {open === post.id &&
                (filesFor[post.id].length === 0 ? (
                  <p className="text-[13px] text-engrave">{t.noFiles}</p>
                ) : (
                  <ul className="flex flex-wrap gap-2">
                    {filesFor[post.id].map((f) => (
                      <li key={f.path}>
                        <button onClick={() => void revealInFileManager(f.path).catch(() => {})} className="rounded-[3px] bg-raised px-2.5 py-[5px] font-mono text-xs text-body hover:text-cream focus-visible:outline-2 focus-visible:outline-cream">
                          {f.relative}
                        </button>
                      </li>
                    ))}
                  </ul>
                ))}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function DetailsTab({ album, startEditing, exportRelease, exportOff, onMessage }: { album: Album; startEditing: boolean; exportRelease: () => void; exportOff: boolean; onMessage: (m: { error: boolean; text: string } | null) => void }) {
  const projects = useAppStore((s) => s.projects);
  const updateAlbum = useAppStore((s) => s.updateAlbum);
  const deleteAlbum = useAppStore((s) => s.deleteAlbum);
  const startPackage = useAppStore((s) => s.startPackage);
  const packaging = useAppStore((s) => s.packaging);
  const demoMode = useAppStore((s) => s.demoMode);
  const [editing, setEditing] = useState(startEditing);
  const [editingNotes, setEditingNotes] = useState(false);
  const t = tr(T);
  const ms = localDayMs(album.releaseDate);
  const present = album.trackPaths.filter((path) => projects.some((p) => p.path === path));
  const field = `${input} h-10 !py-0`;

  return (
    <div className="flex max-w-[760px] shrink-0 flex-col gap-6">
      <div className="empty:hidden [&>*]:!mt-0">
        <ReleaseShare albumId={album.id} />
      </div>

      <section className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={H2}>
            {t.facts}
            <span className={SUB}>{t.factsSub(album.trackPaths.length)}</span>
          </h2>
          <button onClick={() => setEditing(!editing)} className={btnSm}>
            {editing ? (
              t.done
            ) : (
              <>
                <Pencil size={14} aria-hidden /> {t.editFacts}
              </>
            )}
          </button>
        </div>
        {editing ? (
          <div className={`${CARD} grid grid-cols-2 gap-4 p-5`}>
            <label className="flex flex-col gap-1.5">
              <span className={LABEL}>{t.releaseDate}</span>
              <input type="date" autoFocus={startEditing} value={album.releaseDate ?? ""} onChange={(e) => updateAlbum(album.id, { releaseDate: e.target.value || null })} className={field} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={LABEL}>{t.type}</span>
              <select value={album.kind} onChange={(e) => updateAlbum(album.id, { kind: e.target.value as AlbumKind })} className={field}>
                {KIND_IDS.map((k) => (
                  <option key={k} value={k}>
                    {kindLabel(k)}
                  </option>
                ))}
              </select>
            </label>
            <label className="col-span-2 flex flex-col gap-1.5">
              <span className={LABEL}>{t.titleField}</span>
              <input value={album.title} onChange={(e) => updateAlbum(album.id, { title: e.target.value })} className={field} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={LABEL}>{t.label}</span>
              <input value={album.label ?? ""} maxLength={120} onChange={(e) => updateAlbum(album.id, { label: e.target.value || undefined })} className={field} />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className={LABEL}>{t.copyright}</span>
              <input value={album.copyright ?? ""} maxLength={160} placeholder="℗ 2027 …" onChange={(e) => updateAlbum(album.id, { copyright: e.target.value || undefined })} className={field} />
            </label>
            <div className="col-span-2 flex flex-col gap-2">
              <span className={LABEL}>{t.colour}</span>
              <div className="flex flex-wrap gap-2">
                {ALBUM_COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => updateAlbum(album.id, { color: c })}
                    aria-label={t.coverColor(c)}
                    aria-pressed={album.color === c}
                    className={`h-7 w-7 rounded-[3px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream ${album.color === c ? "ring-2 ring-cream ring-offset-2 ring-offset-panel" : ""}`}
                    style={{ background: c }}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : (
          <dl className={`${CARD} px-5 py-1.5`}>
            <FactRow label={t.releaseDate}>{ms !== null ? longDate(ms, true) : <span className="text-engrave">{t.notSet}</span>}</FactRow>
            <FactRow label={t.type}>{kindLabel(album.kind)}</FactRow>
            <FactRow label={t.titleField}>{album.title}</FactRow>
            <FactRow label={t.label}>{album.label?.trim() || <span className="text-engrave">{t.notSet}</span>}</FactRow>
            <FactRow label={t.copyright}>{album.copyright?.trim() || <span className="text-engrave">{t.copyrightAuto}</span>}</FactRow>
          </dl>
        )}
      </section>

      <section className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={H2}>{t.notes}</h2>
          <button onClick={() => setEditingNotes(!editingNotes)} className={btnSm}>
            {editingNotes ? (
              t.done
            ) : (
              <>
                <Pencil size={14} aria-hidden /> {t.editNotes}
              </>
            )}
          </button>
        </div>
        {editingNotes ? (
          <textarea autoFocus value={album.notes} onChange={(e) => updateAlbum(album.id, { notes: e.target.value })} placeholder={t.notesPlaceholder} aria-label={t.notes} rows={5} className={`${input} resize-y`} />
        ) : (
          <p className={`${CARD} whitespace-pre-wrap px-5 py-4 text-sm ${album.notes.trim() ? "text-body" : "text-engrave"}`}>{album.notes.trim() || t.noNotes}</p>
        )}
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className={H2}>{t.packageExport}</h2>
        <div className={`${CARD} px-5`}>
          <div className="flex flex-wrap items-center gap-4 border-b border-rule py-4">
            <div className="min-w-[240px] flex-1">
              <div className="font-semibold text-cream">{t.exportTitle}</div>
              <div className="text-[13px] leading-[18px] text-engrave">{t.exportHint}</div>
            </div>
            <button onClick={exportRelease} disabled={exportOff} className={btnSm}>
              {t.exportRelease}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-4 py-4">
            <div className="min-w-[240px] flex-1">
              <div className="font-semibold text-cream">{t.packageTitle}</div>
              <div className="text-[13px] leading-[18px] text-engrave">{t.packageHint}</div>
            </div>
            <button onClick={() => startPackage(present, album.title).catch((e) => onMessage({ error: true, text: errorText(e) }))} disabled={demoMode || packaging || present.length === 0} className={btnSm}>
              {t.packageRelease}
            </button>
          </div>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-4 border-t border-rule pt-4">
        <ConfirmButton label={t.deleteRelease} confirmLabel={t.deleteConfirm} onConfirm={() => deleteAlbum(album.id)} className={btnDanger} />
        <p className="min-w-[240px] flex-1 text-[13px] leading-[18px] text-engrave">{t.deleteWhat}</p>
      </div>
    </div>
  );
}

function TrackPicker({ album, onClose }: { album: Album; onClose: () => void }) {
  const projects = useAppStore((s) => s.projects);
  const workspace = useAppStore((s) => s.workspace);
  const addTracks = useAppStore((s) => s.addTracks);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const t = tr(T);

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((p) => !p.isTemplate && !album.trackPaths.includes(p.path) && (!q || p.name.toLowerCase().includes(q)));
  }, [projects, album.trackPaths, query]);

  return (
    <Modal title={t.addTo(album.title)} onClose={onClose}>
      <label className="flex h-10 items-center gap-2.5 rounded border border-rule bg-well px-3 text-engrave focus-within:border-cream">
        <Search size={14} aria-hidden />
        <input autoFocus type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.search} aria-label={t.search} className="min-w-0 flex-1 bg-transparent text-sm text-cream placeholder:text-engrave focus:outline-none" />
      </label>
      <ul className="mt-3 max-h-80 overflow-auto">
        {candidates.map((p) => {
          const on = picked.includes(p.path);
          const status = statusInfo(workspace.songs[p.path]?.status);
          return (
            <li key={p.path} className={`flex items-center gap-3 rounded px-2 ${on ? "bg-raised" : "hover:bg-row-hover"}`}>
              <span className="min-w-0 flex-1">
                <Checkbox checked={on} onChange={() => setPicked(on ? picked.filter((x) => x !== p.path) : [...picked, p.path])}>
                  <span className="truncate text-cream">{p.name}</span>
                </Checkbox>
              </span>
              <span className="flex shrink-0 items-center gap-1.5 text-[13px] text-engrave">
                <StatusDot color={status.color} size={6} glow={false} /> {status.label}
              </span>
            </li>
          );
        })}
        {candidates.length === 0 && <li className="py-6 text-center text-sm text-engrave">{t.nothing}</li>}
      </ul>
      <div className="mt-4 flex justify-end gap-2">
        <button onClick={onClose} className={btn}>
          {t.cancel}
        </button>
        <button
          disabled={picked.length === 0}
          onClick={() => {
            addTracks(album.id, picked);
            onClose();
          }}
          className={btnPrimary}
        >
          {t.addPicked(picked.length)}
        </button>
      </div>
    </Modal>
  );
}
