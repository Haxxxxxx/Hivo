import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, FolderSearch, Play } from "lucide-react";
import { useAppStore, type StatusFilter } from "../../store/useAppStore";
import { usePipelineView } from "../../store/usePipelineView";
import { useInCrew } from "../../store/useCrewStore";
import { useInboxNewCount } from "../../store/usePhoneInbox";
import { attentionItems } from "../../lib/attention";
import { STALLED_DAYS } from "../../lib/crew";
import { canRenderInApp, dawOf, isSketch } from "../../lib/daws";
import { errorText } from "../../lib/errors";
import { formatDateTime, formatRelative } from "../../lib/format";
import { canWait, countdownDigits, homeReleases, latestSong, librarySummary, releaseBlockers, type HomeRelease, type HomeTask } from "../../lib/home";
import { isKitAccepted } from "../../lib/kitState";
import { meterLit } from "../../lib/songFilters";
import { STATUSES, UNSORTED, formatBpm, isFinished, lastSaveMs, renderFreshness, statusInfo } from "../../lib/songs";
import { openInFlStudio, revealInFileManager } from "../../lib/tauri";
import type { AlbumKind, ProjectInfo } from "../../types";
import { Dashboard } from "../Dashboard";
import { EmptyLibrary, useVisibleSongs } from "../LibraryView";
import { StatusDot, Tabs, btn, btnPrimary, btnSm, engrave } from "../../ui";
import { dict, locale, plural, tr } from "../../i18n";

const T = dict(
  {
    overview: "Overview",
    whatToShow: "What to show",
    latestTab: "Latest song",
    libraryTab: "Library",
    nextRelease: "Next release",
    release: "Release",
    outOn: (date: string) => `Out ${date}.`,
    outToday: "Out today.",
    noTracks: "It has no tracks yet.",
    progress: (done: number, n: number, kits: string) => `${done} of ${n} track${plural(n, " is", "s are")} finished and ${kits}.`,
    kitsNone: "no launch kit is accepted yet",
    kitsSome: (k: number, n: number) => `${k} of ${n} launch kit${plural(n, " is", "s are")} accepted`,
    kitsAll: (n: number): string => (n === 1 ? "its launch kit is accepted" : "every launch kit is accepted"),
    undated: (kind: string, n: number, done: number) => `${kind}, ${n} track${plural(n, "", "s")}. ${done} ${plural(done, "is", "are")} finished. It has no release date yet.`,
    daysLabel: (n: number) => `${n} day${plural(n, "", "s")}`,
    days: (n: number): string => (n === 1 ? "day" : "days"),
    toGo: "to go",
    openRelease: "Open release",
    latest: "Latest song",
    savedAt: (when: string) => `Saved ${when}.`,
    bpm: (v: string) => `${v} BPM`,
    keyIs: (k: string) => `key ${k}`,
    mixNone: "It has no mixdown yet.",
    mixStale: "Its mixdown is older than the project.",
    mixFresh: "Its mixdown is up to date.",
    openIn: (daw: string) => `Open in ${daw}`,
    showFolder: "Show in folder",
    openSong: "Open song",
    library: "Song library",
    songsCount: (n: number) => `${n} song${plural(n, "", "s")}`,
    libraryLine: (a: number, b: number, c: number) => `${a} in progress, ${b} finished, ${c} unsorted.`,
    clean: (p: number) => `${p}% open cleanly on this computer.`,
    openSongs: "Open Songs",
    stageLabel: (stage: string, n: number) => `${stage}: ${n} song${plural(n, "", "s")}`,
    perStage: "Songs per stage. Select a bar to see its songs.",
    pickUp: "Pick up where you left off",
    savedAgo: (stage: string, when: string) => `${stage}, saved ${when}`,
    kitToDo: (stage: string) => `${stage}, launch kit to do`,
    openNamed: (name: string, daw: string) => `Open ${name} in ${daw}`,
    needsYou: "Needs you",
    sameList: (n: number) => `${n} song${plural(n, "", "s")}, the same list as the Needs you filter in Songs`,
    nothing: "Nothing needs you right now.",
    blocking: (title: string, when: string) => `Blocking ${title}, ${when}`,
    outIn: (n: number): string => (n === 0 ? "out today" : n === 1 ? "out tomorrow" : `out in ${n} days`),
    kitsDetail: (started: number, rest: number) => `${started} in progress, ${rest} not started`,
    inSongs: (names: string, n: number) => `${names}, ${n} song${plural(n, "", "s")}`,
    andMore: (names: string, n: number) => `${names}, and ${n} more`,
    render: (n: number): string => (n === 1 ? "Render it" : n === 2 ? "Render both" : `Render all ${n}`),
    renderAgain: (n: number): string => (n === 1 ? "Render it again" : n === 2 ? "Render both again" : `Render all ${n} again`),
    renderSome: (k: number, n: number) => `Render ${k} of ${n}`,
    renderFlOnly: "Rendering from the app works with FL Studio projects.",
    renderStarted: "Rendering: see the panel at the bottom.",
    openKits: "Open kits",
    openInbox: "Open inbox",
    showSongs: "Show songs",
    canWait: (n: number) => `${n} more thing${plural(n, "", "s")} can wait`,
    scanning: "Scanning your projects…",
    noSongs: "No songs found yet",
    noProjects: "No projects in your linked folders. Check the folders in Settings, or load sample data to look around.",
    openSettings: "Open Settings",
    loadSample: "Load sample data",
  },
  {
    overview: "Vue d'ensemble",
    whatToShow: "Quoi afficher",
    latestTab: "Dernier son",
    libraryTab: "Bibliothèque",
    nextRelease: "Prochaine sortie",
    release: "Sortie",
    outOn: (date: string) => `Sort ${date}.`,
    outToday: "Sort aujourd'hui.",
    noTracks: "Elle n'a pas encore de morceau.",
    progress: (done: number, n: number, kits: string) => `${done} morceau${plural(done, "", "x")} sur ${n} ${plural(done, "est fini", "sont finis")} et ${kits}.`,
    kitsNone: "aucun launch kit n'est encore accepté",
    kitsSome: (k: number, n: number) => `${k} launch kit${plural(k, "", "s")} sur ${n} ${plural(k, "est accepté", "sont acceptés")}`,
    kitsAll: (n: number): string => (n === 1 ? "son launch kit est accepté" : "tous les launch kits sont acceptés"),
    undated: (kind: string, n: number, done: number) => `${kind}, ${n} morceau${plural(n, "", "x")}. ${done} ${plural(done, "est fini", "sont finis")}. Pas encore de date de sortie.`,
    daysLabel: (n: number) => `${n} jour${plural(n, "", "s")}`,
    days: (n: number): string => (n === 1 ? "jour" : "jours"),
    toGo: "restants",
    openRelease: "Ouvrir la sortie",
    latest: "Dernier son",
    savedAt: (when: string) => `Enregistré ${when}.`,
    bpm: (v: string) => `${v} BPM`,
    keyIs: (k: string) => `tonalité ${k}`,
    mixNone: "Il n'a pas encore de mixdown.",
    mixStale: "Son mixdown est plus vieux que le projet.",
    mixFresh: "Son mixdown est à jour.",
    openIn: (daw: string) => `Ouvrir dans ${daw}`,
    showFolder: "Afficher dans le dossier",
    openSong: "Ouvrir le son",
    library: "Bibliothèque de sons",
    songsCount: (n: number) => `${n} son${plural(n, "", "s")}`,
    libraryLine: (a: number, b: number, c: number) => `${a} en cours, ${b} fini${plural(b, "", "s")}, ${c} non trié${plural(c, "", "s")}.`,
    clean: (p: number) => `${p} % s'ouvrent proprement sur cet ordinateur.`,
    openSongs: "Ouvrir Sons",
    stageLabel: (stage: string, n: number) => `${stage} : ${n} son${plural(n, "", "s")}`,
    perStage: "Sons par étape. Choisis une barre pour voir ses sons.",
    pickUp: "Reprends où tu t'es arrêté",
    savedAgo: (stage: string, when: string) => `${stage}, enregistré ${when}`,
    kitToDo: (stage: string) => `${stage}, launch kit à faire`,
    openNamed: (name: string, daw: string) => `Ouvrir ${name} dans ${daw}`,
    needsYou: "À compléter",
    sameList: (n: number) => `${n} son${plural(n, "", "s")}, la même liste que le filtre À compléter dans Sons`,
    nothing: "Rien à compléter pour l'instant.",
    blocking: (title: string, when: string) => `Bloque ${title}, ${when}`,
    outIn: (n: number): string => (n === 0 ? "sort aujourd'hui" : n === 1 ? "sort demain" : `sort dans ${n} jours`),
    kitsDetail: (started: number, rest: number) => `${started} en cours, ${rest} pas commencé${plural(rest, "", "s")}`,
    inSongs: (names: string, n: number) => `${names}, ${n} son${plural(n, "", "s")}`,
    andMore: (names: string, n: number) => `${names}, et ${n} de plus`,
    render: (n: number): string => (n === 1 ? "Faire le rendu" : n === 2 ? "Rendre les deux" : `Rendre les ${n}`),
    renderAgain: (n: number): string => (n === 1 ? "Refaire le rendu" : n === 2 ? "Refaire les deux" : `Refaire les ${n}`),
    renderSome: (k: number, n: number) => `Rendre ${k} sur ${n}`,
    renderFlOnly: "Le rendu depuis l'app marche avec les projets FL Studio.",
    renderStarted: "Rendu en cours : regarde le panneau en bas.",
    openKits: "Ouvrir les kits",
    openInbox: "Ouvrir la boîte",
    showSongs: "Voir les sons",
    canWait: (n: number) => `${n} autre${plural(n, " chose peut", "s choses peuvent")} attendre`,
    scanning: "Scan de tes projets…",
    noSongs: "Aucun son trouvé pour l'instant",
    noProjects: "Aucun projet dans tes dossiers liés. Vérifie les dossiers dans les Réglages, ou charge les données d'exemple pour faire un tour.",
    openSettings: "Ouvrir les réglages",
    loadSample: "Charger les données d'exemple",
  },
);

const KINDS = dict<Record<AlbumKind, string>>({ album: "Album", ep: "EP", single: "Single", mixtape: "Mixtape" }, { album: "Album", ep: "EP", single: "Single", mixtape: "Mixtape" });

/** What each row of "Needs you" says after its figure. */
const TASK = dict<Record<HomeTask["kind"], (n: number) => string>>(
  {
    "no-mixdown": (n: number) => plural(n, "track has no mixdown", "tracks have no mixdown"),
    "stale-mixdown": (n: number) => plural(n, "mixdown is older than its project", "mixdowns are older than their project"),
    kits: (n: number) => plural(n, "launch kit is not accepted", "launch kits are not accepted"),
    inbox: (n: number) => plural(n, "phone capture to file", "phone captures to file"),
    render: (n: number) => plural(n, "mixdown to render", "mixdowns to render"),
    plugins: (n: number) => plural(n, "plugin isn't installed here", "plugins aren't installed here"),
    samples: (n: number) => plural(n, "sample is missing", "samples are missing"),
    unreadable: (n: number) => plural(n, "project couldn't be read", "projects couldn't be read"),
    stalled: (n: number) => `${plural(n, "song", "songs")} not saved in ${Math.round(STALLED_DAYS / 7)} weeks`,
  },
  {
    "no-mixdown": (n: number) => plural(n, "morceau n'a pas de mixdown", "morceaux n'ont pas de mixdown"),
    "stale-mixdown": (n: number) => plural(n, "mixdown est plus vieux que son projet", "mixdowns sont plus vieux que leur projet"),
    kits: (n: number) => plural(n, "launch kit n'est pas accepté", "launch kits ne sont pas acceptés"),
    inbox: (n: number) => plural(n, "capture du téléphone à classer", "captures du téléphone à classer"),
    render: (n: number) => plural(n, "mixdown à rendre", "mixdowns à rendre"),
    plugins: (n: number) => plural(n, "plugin n'est pas installé ici", "plugins ne sont pas installés ici"),
    samples: (n: number) => plural(n, "sample est manquant", "samples sont manquants"),
    unreadable: (n: number) => plural(n, "projet est illisible", "projets sont illisibles"),
    stalled: (n: number) => `${plural(n, "son pas enregistré", "sons pas enregistrés")} depuis ${Math.round(STALLED_DAYS / 7)} semaines`,
  },
);

const METER_SEGMENTS = 9;
const NAMES_SHOWN = 4;
const H1 = "mt-1 break-words font-display text-[64px] font-semibold uppercase leading-[60px] tracking-[0.01em] text-cream";
const H2 = "font-display text-[22px] font-semibold uppercase leading-[26px] tracking-[0.01em] text-cream";
const LEAD = "mt-3 max-w-[460px] text-base leading-6 text-body";

/** "today 6:07 PM" mid-sentence: the shared format starts it with a capital. */
function savedWhen(ms: number): string {
  const text = formatDateTime(ms);
  return new Date(ms).toDateString() === new Date().toDateString() ? text.charAt(0).toLowerCase() + text.slice(1) : text;
}

/** Home: what's coming, where you left off, what needs you. Fixed, not a
 * grid to arrange: the figures and charts live on Insights. */
export function HomeView() {
  const songs = useVisibleSongs();
  const inCrew = useInCrew();
  const workspace = useAppStore((s) => s.workspace);
  const demoMode = useAppStore((s) => s.demoMode);
  const scanning = useAppStore((s) => s.scanning);
  const rendering = useAppStore((s) => s.rendering);
  const hasLocal = useAppStore((s) => s.projects.length > 0 || s.settings.watchedFolders.length > 0);
  const noFolders = useAppStore((s) => s.settings.watchedFolders.length === 0);
  const inboxNew = useInboxNewCount();
  const [picked, setPicked] = useState<string | null>(null);
  const [waitOpen, setWaitOpen] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const t = tr(T);

  const releases = useMemo(() => homeReleases(songs, workspace), [songs, workspace]);
  const latest = useMemo(() => latestSong(songs), [songs]);
  const summary = useMemo(() => librarySummary(songs, workspace), [songs, workspace]);
  const attention = useMemo(() => attentionItems(songs, workspace), [songs, workspace]);
  const next = releases[0]?.daysAway != null ? releases[0] : null;
  const blockers = useMemo(() => (next ? releaseBlockers(next, workspace) : []), [next, workspace]);
  const later = useMemo(() => {
    const blocking = new Set(blockers.filter((b) => b.kind !== "kits").flatMap((b) => b.songs.map((p) => p.path)));
    return canWait(songs, workspace, { blocking, inboxNew });
  }, [songs, workspace, blockers, inboxNew]);
  const stages = useMemo(() => [{ id: "unsorted" as const, ...UNSORTED }, ...STATUSES].map((s) => ({ ...s, count: songs.filter((p) => (workspace.songs[p.path]?.status ?? "unsorted") === s.id).length })), [songs, workspace.songs]);
  // Songs still being made first; then songs in Prep whose Launch Kit isn't
  // accepted yet (the second half of the journey), so the row never goes empty.
  const pickUp = useMemo(() => {
    const statusOf = (p: ProjectInfo) => workspace.songs[p.path]?.status;
    return [
      ...songs.filter((p) => !isFinished(statusOf(p))).map((p) => ({ p, kit: false })),
      ...songs.filter((p) => statusOf(p) === "prep" && !isKitAccepted(p, workspace.songs[p.path], workspace.albums)).map((p) => ({ p, kit: true })),
    ].slice(0, 4);
  }, [songs, workspace]);

  // Members with no project folder of their own land on the crew's figures.
  if (inCrew && !hasLocal) return <Dashboard />;
  if (songs.length === 0) {
    if (!demoMode && noFolders) return <EmptyLibrary />;
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded bg-raised text-engrave">
          <FolderSearch size={28} />
        </div>
        <div className="text-base font-semibold text-cream">{scanning ? t.scanning : t.noSongs}</div>
        {!scanning && (
          <>
            <div className="max-w-sm text-sm text-engrave">{t.noProjects}</div>
            <div className="mt-2 flex gap-2">
              <button onClick={() => useAppStore.getState().setView("settings", "folders")} className={btnPrimary}>
                {t.openSettings}
              </button>
              <button onClick={() => useAppStore.getState().loadDemoData()} className={btn}>
                {t.loadSample}
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  const app = () => useAppStore.getState();
  /** Songs, as a table, with one filter set. */
  const showSongs = (set: () => void) => {
    app().resetLibraryFilters();
    set();
    usePipelineView.getState().setView("mine", "table");
    app().setView("library");
  };
  const showStage = (id: Exclude<StatusFilter, null>) => showSongs(() => app().setStatusFilter(id));
  const showNeedsYou = () => showSongs(() => app().setProblemsOnly(true));
  const openDaw = (p: ProjectInfo) => (isSketch(p) ? revealInFileManager(p.path) : openInFlStudio(p.path)).catch((e) => setMessage({ error: true, text: errorText(e) }));
  const dawName = (p: ProjectInfo) => (dawOf(p).short === "FL" ? "FL" : dawOf(p).label);
  const render = (list: ProjectInfo[]) => {
    setMessage(null);
    app()
      .startRender(list.filter(canRenderInApp).map((p) => p.path))
      .then(() => setMessage({ error: false, text: t.renderStarted }))
      .catch((e) => setMessage({ error: true, text: errorText(e) }));
  };

  const tabs = [...releases.map((r) => ({ id: `r:${r.album.id}`, label: r.album.title })), { id: "latest", label: t.latestTab }, { id: "library", label: t.libraryTab }];
  const tab = tabs.some((x) => x.id === picked) ? (picked as string) : tabs[0].id;
  const shownRelease = releases.find((r) => `r:${r.album.id}` === tab);
  const max = Math.max(0, ...stages.map((s) => s.count));

  const names = (list: ProjectInfo[]) => {
    const shown = list.slice(0, NAMES_SHOWN).map((p) => p.name).join(", ");
    return list.length > NAMES_SHOWN ? t.andMore(shown, list.length - NAMES_SHOWN) : shown;
  };
  const taskRow = (task: HomeTask) => {
    const renderable = task.songs.filter(canRenderInApp);
    const renderOff = demoMode || rendering || renderable.length === 0;
    // Only FL Studio projects render from the app: say how many will.
    const partly = renderable.length > 0 && renderable.length < task.songs.length;
    const detail =
      task.kind === "kits"
        ? t.kitsDetail(task.started ?? 0, task.count - (task.started ?? 0))
        : task.kind === "plugins"
          ? t.inSongs((task.names ?? []).slice(0, NAMES_SHOWN).join(", "), task.songs.length)
          : task.kind === "inbox"
            ? null
            : names(task.songs);
    const action =
      task.kind === "no-mixdown" || task.kind === "render" ? (
        <button onClick={() => render(task.songs)} disabled={renderOff} title={renderable.length < task.songs.length ? t.renderFlOnly : undefined} className={btnSm}>
          {partly ? t.renderSome(renderable.length, task.songs.length) : t.render(task.songs.length)}
        </button>
      ) : task.kind === "stale-mixdown" ? (
        <button onClick={() => render(task.songs)} disabled={renderOff} title={renderable.length < task.songs.length ? t.renderFlOnly : undefined} className={btnSm}>
          {partly ? t.renderSome(renderable.length, task.songs.length) : t.renderAgain(task.songs.length)}
        </button>
      ) : task.kind === "kits" ? (
        <button onClick={() => app().openLaunchKit(null)} className={btnSm}>
          {t.openKits}
        </button>
      ) : task.kind === "inbox" ? (
        <button onClick={() => app().setView("inbox")} className={btnSm}>
          {t.openInbox}
        </button>
      ) : (
        <button
          onClick={() =>
            task.kind === "plugins" && task.names?.length === 1
              ? showSongs(() => app().setPluginFilter(task.names![0]))
              : task.kind === "stalled"
                ? showSongs(() => useAppStore.setState({ sortKey: "modified", sortDir: "asc" }))
                : showNeedsYou()
          }
          className={btnSm}
        >
          {t.showSongs}
        </button>
      );
    return (
      <li key={task.kind} className="flex items-center gap-3.5 border-b border-rule px-4 py-3 last:border-b-0">
        <StatusDot color="var(--color-warn)" glow={false} />
        <span className="w-7 shrink-0 font-mono text-xl text-cream">{task.count}</span>
        <div className="min-w-0 flex-1">
          <div className="text-cream">{tr(TASK)[task.kind](task.count)}</div>
          {detail && <div className="truncate text-[13px] leading-[18px] text-engrave">{detail}</div>}
        </div>
        {action}
      </li>
    );
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-6 overflow-y-auto pb-8 pl-6 pr-12 pt-8">
      <section aria-label={t.overview} className="flex shrink-0 flex-wrap items-stretch justify-between gap-10 rounded border border-rule bg-panel px-8 pb-7 pt-5 shadow-plate">
        <div className="flex min-h-[290px] min-w-0 flex-[1_1_360px] flex-col gap-5">
          <Tabs small label={t.whatToShow} tabs={tabs} value={tab} onChange={setPicked} />
          <div role="tabpanel" className="flex flex-col gap-4">
            {shownRelease ? (
              <ReleasePanel release={shownRelease} first={shownRelease === next} />
            ) : tab === "latest" && latest ? (
              <>
                <div>
                  <div className="text-[13px] text-engrave">{t.latest}</div>
                  <h1 className={H1}>{latest.name}</h1>
                  <p className={LEAD}>
                    {t.savedAt(savedWhen(lastSaveMs(latest)))}{" "}
                    {[statusInfo(workspace.songs[latest.path]?.status).label, latest.tempoBpm ? t.bpm(formatBpm(latest.tempoBpm)) : null, workspace.songs[latest.path]?.key ? t.keyIs(workspace.songs[latest.path].key!) : null].filter(Boolean).join(", ")}.{" "}
                    {renderFreshness(latest) === "none" ? t.mixNone : renderFreshness(latest) === "stale" ? t.mixStale : t.mixFresh}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => openDaw(latest)} disabled={demoMode} className={btn}>
                    {isSketch(latest) ? t.showFolder : t.openIn(dawName(latest))}
                  </button>
                  <button onClick={() => app().openSongPage(latest.path)} className={btn}>
                    {t.openSong}
                  </button>
                </div>
              </>
            ) : (
              <>
                <div>
                  <div className="text-[13px] text-engrave">{t.library}</div>
                  <h1 className={H1}>{t.songsCount(summary.total)}</h1>
                  <p className={LEAD}>
                    {t.libraryLine(summary.inProgress, summary.finished, summary.unsorted)} {summary.cleanPercent !== null && t.clean(summary.cleanPercent)}
                  </p>
                </div>
                <div className="flex">
                  <button onClick={() => showSongs(() => {})} className={btn}>
                    {t.openSongs}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-col items-start justify-center gap-3.5">
          <div className="flex gap-[22px]">
            {stages.map((s) => {
              const lit = meterLit(s.count, max, METER_SEGMENTS);
              return (
                <button key={s.id} onClick={() => showStage(s.id)} aria-label={t.stageLabel(s.label, s.count)} className="group flex flex-col items-center gap-2.5 rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cream">
                  <span aria-hidden className="flex flex-col-reverse gap-[3px] rounded-[3px] bg-well p-1.5 shadow-well group-hover:bg-row-hover">
                    {Array.from({ length: METER_SEGMENTS }, (_, i) => (
                      <span key={i} className="block h-[9px] w-11 rounded-[1px] bg-row-hover" style={i < lit ? { background: s.color, boxShadow: `0 0 8px ${s.color}` } : undefined} />
                    ))}
                  </span>
                  <span className="font-display text-2xl font-semibold leading-6 text-cream">{s.count}</span>
                  <span className={engrave}>{s.label}</span>
                </button>
              );
            })}
          </div>
          <span className="text-[13px] text-body">{t.perStage}</span>
        </div>
      </section>

      {message && (
        <div role={message.error ? "alert" : "status"} className={`shrink-0 rounded border px-3 py-2 text-[13px] ${message.error ? "border-missing/40 bg-missing/10 text-red-300" : "border-rule-strong bg-panel text-body"}`}>
          {message.text}
        </div>
      )}

      {pickUp.length > 0 && (
        <section className="flex shrink-0 flex-col gap-2.5">
          <h2 className={H2}>{t.pickUp}</h2>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3">
            {pickUp.map(({ p, kit }) => {
              const stage = statusInfo(workspace.songs[p.path]?.status).label;
              return (
                <div key={p.path} className="flex items-stretch rounded border border-rule-strong bg-raised hover:border-engrave">
                  {/* The triangle opens the project; the name opens the song. */}
                  <button
                    onClick={() => openDaw(p)}
                    disabled={demoMode}
                    aria-label={isSketch(p) ? t.showFolder : t.openNamed(p.name, dawName(p))}
                    title={isSketch(p) ? t.showFolder : t.openNamed(p.name, dawName(p))}
                    className="flex shrink-0 items-center rounded-l pl-3.5 pr-3 text-cream hover:bg-row-hover focus-visible:outline-2 focus-visible:outline-cream disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Play size={16} aria-hidden />
                  </button>
                  <button onClick={() => (kit ? app().openLaunchKit(p.path) : app().openDetail(p.path))} className="min-w-0 flex-1 rounded-r py-3 pr-3.5 text-left focus-visible:outline-2 focus-visible:outline-cream">
                    <span className="block truncate font-semibold text-cream">{p.name}</span>
                    <span className="block truncate text-[13px] leading-[18px] text-engrave">{kit ? t.kitToDo(stage) : t.savedAgo(stage, formatRelative(lastSaveMs(p)))}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="flex shrink-0 flex-col gap-2.5">
        <div className="flex flex-wrap items-baseline gap-3">
          <h2 className={H2}>{t.needsYou}</h2>
          {attention.length > 0 ? (
            <button onClick={showNeedsYou} className="rounded text-left text-[13px] leading-[18px] text-engrave hover:text-cream hover:underline focus-visible:outline-2 focus-visible:outline-cream">
              {t.sameList(attention.length)}
            </button>
          ) : (
            blockers.length + later.length === 0 && <span className="text-[13px] leading-[18px] text-engrave">{t.nothing}</span>
          )}
        </div>
        {next && blockers.length > 0 && (
          <div className="rounded border border-rule bg-panel">
            <div className="px-4 pb-1.5 pt-2.5 text-[13px] font-semibold text-cream">{t.blocking(next.album.title, t.outIn(next.daysAway ?? 0))}</div>
            <ul>{blockers.map(taskRow)}</ul>
          </div>
        )}
        {later.length > 0 &&
          (blockers.length > 0 ? (
            // Behind what blocks a release, the rest stays folded.
            <div className="rounded border border-rule bg-panel">
              <button onClick={() => setWaitOpen(!waitOpen)} aria-expanded={waitOpen} className="flex w-full items-center gap-3 rounded px-4 py-3 text-left hover:bg-row-hover focus-visible:outline-2 focus-visible:outline-cream">
                <span className="flex text-engrave">{waitOpen ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}</span>
                <span className="min-w-0 flex-1">
                  <span className="text-cream">{t.canWait(later.length)}</span>
                  {!waitOpen && <span className="block truncate text-[13px] leading-[18px] text-engrave">{later.map((x) => `${x.count} ${tr(TASK)[x.kind](x.count)}`).join(", ")}</span>}
                </span>
              </button>
              {waitOpen && <ul className="border-t border-rule">{later.map(taskRow)}</ul>}
            </div>
          ) : (
            <ul className="rounded border border-rule bg-panel">{later.map(taskRow)}</ul>
          ))}
      </section>
    </div>
  );
}

/** One release on the overview: dated ones count down, the others say so. */
function ReleasePanel({ release, first }: { release: HomeRelease; first: boolean }) {
  const openAlbum = useAppStore((s) => s.openAlbum);
  const t = tr(T);
  const n = release.tracks.length;
  const kits = release.kitsAccepted === 0 ? t.kitsNone : release.kitsAccepted === n ? t.kitsAll(n) : t.kitsSome(release.kitsAccepted, n);
  const open = (
    <button onClick={() => openAlbum(release.album.id)} className={btn}>
      {t.openRelease}
    </button>
  );
  if (release.daysAway === null || release.dateMs === null) {
    return (
      <>
        <div>
          <div className="text-[13px] text-engrave">{t.release}</div>
          <h1 className={H1}>{release.album.title}</h1>
          <p className={LEAD}>{t.undated(tr(KINDS)[release.album.kind], n, release.finished)}</p>
        </div>
        <div className="flex">{open}</div>
      </>
    );
  }
  const date = new Date(release.dateMs).toLocaleDateString(locale(), { weekday: "long", month: "long", day: "numeric" });
  return (
    <>
      <div>
        <div className="text-[13px] text-engrave">{first ? t.nextRelease : t.release}</div>
        <h1 className={H1}>{release.album.title}</h1>
        <p className={LEAD}>
          {release.daysAway === 0 ? t.outToday : t.outOn(date)} {n === 0 ? t.noTracks : t.progress(release.finished, n, kits)}
        </p>
      </div>
      <div className="flex flex-wrap items-end gap-3.5">
        <div role="img" aria-label={t.daysLabel(release.daysAway)} className="flex gap-1.5">
          {countdownDigits(release.daysAway).map((d, i) => (
            <span key={i} className="flex h-[76px] w-[54px] items-center justify-center rounded-[3px] bg-well font-mono text-5xl font-medium text-hot shadow-well [text-shadow:0_0_12px_rgb(255_90_31/0.6)]">
              {d}
            </span>
          ))}
        </div>
        <div className="pb-2 font-display text-[22px] font-semibold uppercase leading-[22px] text-cream">
          {t.days(release.daysAway)}
          <br />
          {t.toGo}
        </div>
        <div className="ml-auto pb-2">{open}</div>
      </div>
    </>
  );
}
