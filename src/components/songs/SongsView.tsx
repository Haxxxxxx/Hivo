import { useEffect, useMemo, useState } from "react";
import { Archive, FolderSearch, LayoutTemplate, List, RefreshCw, Search, SquareKanban, Star, Table2, TriangleAlert } from "lucide-react";
import { useAppStore, type StatusFilter } from "../../store/useAppStore";
import { usePipelineView, type PipelineViewKind } from "../../store/usePipelineView";
import { usePreview } from "../../lib/preview";
import { needsYou } from "../../lib/attention";
import { buildFolderTree, hasFolderNode } from "../../lib/folderTree";
import { isNetworkPath } from "../../lib/relink";
import { applySongFilters, filtersActive, meterLit, stageCounts, tagCounts, type SongFilters } from "../../lib/songFilters";
import { STATUSES, UNSORTED, folderLabel } from "../../lib/songs";
import { errorText } from "../../lib/errors";
import { NoMatchCard, ScanningStrip, UnreachableStrip } from "../states/SongStates";
import { EmptyLibrary, useVisibleSongs } from "../LibraryView";
import { PipelineBoard } from "../pipeline/PipelineBoard";
import { PipelineList } from "../pipeline/PipelineList";
import { BoardSwitcher } from "../pipeline/shared";
import { PipelineSourceProvider } from "../pipeline/source";
import { useMineSource } from "../pipeline/mine";
import { MenuButton, PageHeader, ViewSwitch, btn, btnSm, engrave } from "../../ui";
import { NowPlaying } from "./NowPlaying";
import { SelectionBar } from "./SelectionBar";
import { FolderPane, SongsTable } from "./SongsTable";
import { dict, tr } from "../../i18n";

const T = dict(
  {
    title: "Songs",
    subTable: "Every song and every column. Select a column heading to sort.",
    subList: "Grouped by stage, with fewer columns.",
    subBoard: "Drag a card to change its stage.",
    view: "View",
    list: "List",
    board: "Board",
    table: "Table",
    byStage: "Filter by stage",
    all: "All",
    search: "Search songs",
    tags: "Tags",
    noTags: "No tags yet.",
    release: "Release",
    noReleases: "No releases yet.",
    needsYou: "Needs you",
    favorites: "Favorites",
    archived: "Archived",
    templates: "Templates",
    rescan: "Rescan folders",
    showing: "Showing:",
    fStage: (v: string) => `Stage: ${v}`,
    fTag: (v: string) => `Tag: #${v}`,
    fRelease: (v: string) => `Release: ${v}`,
    fSearch: (v: string) => `Search: ${v}`,
    fPlugin: (v: string) => `Plugin: ${v}`,
    fFolder: (v: string) => `Folder: ${v}`,
    clearAll: "Clear all",
    noMatch: "No songs match",
    noMatchBody: "Nothing in your library fits this search and these filters.",
    clearFilters: "Clear search and filters",
    scanning: "Scanning your project folders…",
    scanHint: "Songs appear as they are read",
    unreachableTitle: "A project folder can't be read",
    unreachableBody: "Its drive may be unplugged or the folder was moved. Its songs are hidden until it's back; their stages, notes and credits are kept, and nothing was deleted.",
    unreachableNetworkTitle: "A linked folder is a network path",
    unreachableNetworkBody:
      `Hivo never opens one directly (on Windows that would send your sign-in to that computer). Map the share to a drive letter (or mount it) and link that instead. Its songs' stages, notes and credits are kept.`,
    skippedLinks: (n: number, example: string) =>
      `${n === 1 ? "1 folder" : `${n} folders`} inside your linked folders ${n === 1 ? "is a shortcut" : "are shortcuts"} (symlink or junction), like ${example}. Hivo doesn't follow ${n === 1 ? "it" : "them"}, so the songs in ${n === 1 ? "it aren't" : "them aren't"} listed: link the real folder in Settings instead.`,
    retry: "Retry",
    repoint: "It moved: find it",
    repointTitle: "Pick the folder's new place (a drive with another letter, a renamed folder). Every song's data follows.",
    unlink: "Unlink",
    unlinkConfirm: "Unlink it?",
  },
  {
    title: "Sons",
    subTable: "Tous les sons, toutes les colonnes. Clique un en-tête pour trier.",
    subList: "Groupés par étape, avec moins de colonnes.",
    subBoard: "Fais glisser une carte pour changer son étape.",
    view: "Vue",
    list: "Liste",
    board: "Tableau",
    table: "Table",
    byStage: "Filtrer par étape",
    all: "Tous",
    search: "Chercher un son",
    tags: "Tags",
    noTags: "Pas encore de tag.",
    release: "Sortie",
    noReleases: "Pas encore de sortie.",
    needsYou: "À compléter",
    favorites: "Favoris",
    archived: "Archivés",
    templates: "Templates",
    rescan: "Rescanner les dossiers",
    showing: "Affichés :",
    fStage: (v: string) => `Étape : ${v}`,
    fTag: (v: string) => `Tag : #${v}`,
    fRelease: (v: string) => `Sortie : ${v}`,
    fSearch: (v: string) => `Recherche : ${v}`,
    fPlugin: (v: string) => `Plugin : ${v}`,
    fFolder: (v: string) => `Dossier : ${v}`,
    clearAll: "Tout effacer",
    noMatch: "Aucun son ne correspond",
    noMatchBody: "Rien dans ta bibliothèque ne correspond à cette recherche et à ces filtres.",
    clearFilters: "Effacer la recherche et les filtres",
    scanning: "Scan de tes dossiers de projets…",
    scanHint: "Les sons apparaissent au fur et à mesure",
    unreachableTitle: "Un dossier de projets est illisible",
    unreachableBody: "Son disque est peut-être débranché, ou le dossier a été déplacé. Ses sons sont masqués jusqu'à son retour ; leurs étapes, notes et crédits sont gardés, et rien n'a été supprimé.",
    unreachableNetworkTitle: "Un dossier lié est un chemin réseau",
    unreachableNetworkBody:
      `Hivo n'en ouvre jamais directement (sous Windows, ça enverrait ton identifiant à cet ordinateur). Associe le partage à une lettre de lecteur (ou monte-le) et lie celle-ci à la place. Les étapes, notes et crédits de ses sons sont gardés.`,
    skippedLinks: (n: number, example: string) =>
      `${n === 1 ? "1 dossier" : `${n} dossiers`} dans tes dossiers liés ${n === 1 ? "est un raccourci" : "sont des raccourcis"} (lien symbolique ou jonction), comme ${example}. Hivo ne ${n === 1 ? "le" : "les"} suit pas, donc ${n === 1 ? "ses sons ne sont pas listés" : "leurs sons ne sont pas listés"} : lie plutôt le vrai dossier dans Réglages.`,
    retry: "Réessayer",
    repoint: "Il a bougé : le retrouver",
    repointTitle: "Choisis le nouvel emplacement du dossier (disque avec une autre lettre, dossier renommé). Les infos de chaque son suivent.",
    unlink: "Délier",
    unlinkConfirm: "Le délier ?",
  },
);

const METER_SEGMENTS = 9;
const pressed = "!border-cream";

/** Songs: your library as a list, a board or a table. One model under the
 * three (src/lib/pipeline.ts): columns, a song's stage and every edit are
 * shared; only the table's sort is its own. One row of filters for all. */
export function SongsView() {
  const settings = useAppStore((s) => s.settings);
  const demoMode = useAppStore((s) => s.demoMode);
  const workspace = useAppStore((s) => s.workspace);
  const projects = useAppStore((s) => s.projects);
  const scanning = useAppStore((s) => s.scanning);
  const rescan = useAppStore((s) => s.rescan);
  const kind = usePipelineView((s) => s.view.mine);
  const setKind = usePipelineView((s) => s.setView);
  const search = useAppStore((s) => s.search);
  const setSearch = useAppStore((s) => s.setSearch);
  const statusFilter = useAppStore((s) => s.statusFilter);
  const setStatusFilter = useAppStore((s) => s.setStatusFilter);
  const tagFilter = useAppStore((s) => s.tagFilter);
  const setTagFilter = useAppStore((s) => s.setTagFilter);
  const releaseFilter = useAppStore((s) => s.releaseFilter);
  const setReleaseFilter = useAppStore((s) => s.setReleaseFilter);
  const pluginFilter = useAppStore((s) => s.pluginFilter);
  const problemsOnly = useAppStore((s) => s.problemsOnly);
  const setProblemsOnly = useAppStore((s) => s.setProblemsOnly);
  const favoritesOnly = useAppStore((s) => s.favoritesOnly);
  const setFavoritesOnly = useAppStore((s) => s.setFavoritesOnly);
  const folderFilter = useAppStore((s) => s.folderFilter);
  const setFolderFilter = useAppStore((s) => s.setFolderFilter);
  const showArchived = useAppStore((s) => s.showArchived);
  const setShowArchived = useAppStore((s) => s.setShowArchived);
  const showTemplates = useAppStore((s) => s.showTemplates);
  const setShowTemplates = useAppStore((s) => s.setShowTemplates);
  const resetLibraryFilters = useAppStore((s) => s.resetLibraryFilters);
  const selected = useAppStore((s) => s.selected);
  const unreachable = useAppStore((s) => s.unreachable);
  const skippedLinks = useAppStore((s) => s.skippedLinks);
  const repointFolder = useAppStore((s) => s.repointFolder);
  const removeWatchedFolder = useAppStore((s) => s.removeWatchedFolder);
  const [error, setError] = useState<string | null>(null);
  const t = tr(T);
  const table = kind === "table";

  // The table also lists archived songs and templates when asked; the list
  // and the board never do.
  const librarySongs = useVisibleSongs(true);
  const pipelineSongs = useVisibleSongs();
  const base = table ? librarySongs : pipelineSongs;
  // The stage is picked on the table's meters; the list and the board
  // already split by stage, so it doesn't narrow them.
  const filters: SongFilters = useMemo(
    () => ({ search, stage: table ? statusFilter : null, tag: tagFilter, release: releaseFilter, needsYou: problemsOnly, favoritesOnly, plugin: pluginFilter, folder: table ? folderFilter : null }),
    [search, table, statusFilter, tagFilter, releaseFilter, problemsOnly, favoritesOnly, pluginFilter, folderFilter],
  );
  const shown = useMemo(() => applySongFilters(base, workspace, filters, settings.favorites), [base, workspace, filters, settings.favorites]);
  const active = filtersActive(filters);
  const source = useMineSource(useMemo(() => ({ shown, active }), [shown, active]));

  // The same songs Home lists, whatever else is filtered.
  const needCount = useMemo(() => pipelineSongs.filter((p) => needsYou(p, workspace.songs[p.path]?.status)).length, [pipelineSongs, workspace.songs]);
  const tags = useMemo(() => tagCounts(base, workspace), [base, workspace]);
  // Each stage counted as if no stage was picked.
  const perStage = useMemo(() => stageCounts(applySongFilters(base, workspace, filters, settings.favorites, "stage"), workspace), [base, workspace, filters, settings.favorites]);
  const stageTotal = useMemo(() => [...perStage.values()].reduce((a, b) => a + b, 0), [perStage]);
  const stageMax = useMemo(() => Math.max(0, ...perStage.values()), [perStage]);
  const archivedCount = useMemo(() => projects.filter((p) => workspace.songs[p.path]?.archived).length, [projects, workspace.songs]);
  const templateCount = useMemo(() => projects.filter((p) => p.isTemplate).length, [projects]);
  const tree = useMemo(() => buildFolderTree(librarySongs), [librarySongs]);

  // A folder filter whose node is gone (songs moved, folder unlinked or
  // unreachable) would leave "No songs match" with nothing to click.
  useEffect(() => {
    if (folderFilter && !scanning && !hasFolderNode(tree, folderFilter)) setFolderFilter(null);
  }, [folderFilter, scanning, tree, setFolderFilter]);

  // Leaving Songs stops what was playing: its bar lives here.
  useEffect(() => () => usePreview.getState().stop(), []);

  // Bulk actions only touch the selected songs that are on screen.
  const selectedPaths = useMemo(() => shown.filter((p) => selected.has(p.path)).map((p) => p.path), [shown, selected]);

  if (settings.watchedFolders.length === 0 && !demoMode) return <EmptyLibrary />;

  const doRescan = () => {
    setError(null);
    rescan().catch((e) => setError(errorText(e)));
  };
  const stages: { id: Exclude<StatusFilter, null>; label: string; color: string }[] = [{ id: "unsorted", ...UNSORTED }, ...STATUSES];
  const release = workspace.albums.find((a) => a.id === releaseFilter);
  const pills = [
    filters.stage ? t.fStage(stages.find((s) => s.id === filters.stage)?.label ?? "") : null,
    tagFilter ? t.fTag(tagFilter) : null,
    release ? t.fRelease(release.title) : null,
    search.trim() ? t.fSearch(search.trim()) : null,
    pluginFilter ? t.fPlugin(pluginFilter) : null,
    filters.folder ? t.fFolder(folderLabel(filters.folder)) : null,
  ].filter((p): p is string => !!p);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4 overflow-hidden pb-4 pl-6 pr-12 pt-8">
      <PageHeader
        title={t.title}
        sub={table ? t.subTable : kind === "list" ? t.subList : t.subBoard}
        actions={
          <ViewSwitch<PipelineViewKind>
            label={t.view}
            value={kind}
            onChange={(v) => setKind("mine", v)}
            options={[
              { id: "list", label: t.list, icon: <List size={14} aria-hidden /> },
              { id: "board", label: t.board, icon: <SquareKanban size={14} aria-hidden /> },
              { id: "table", label: t.table, icon: <Table2 size={14} aria-hidden /> },
            ]}
          />
        }
      />

      {table && (
        <section aria-label={t.byStage} className="flex shrink-0 flex-wrap gap-1.5 rounded border border-rule bg-panel p-2 shadow-plate">
          <button
            aria-pressed={statusFilter === null}
            onClick={() => setStatusFilter(null)}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-[3px] border px-3.5 py-2 hover:bg-row-hover ${statusFilter === null ? "border-cream" : "border-transparent"}`}
          >
            <span className="font-display text-[22px] font-semibold leading-[22px] text-cream">{stageTotal}</span>
            <span className={engrave}>{t.all}</span>
          </button>
          {stages.map((s) => {
            const count = perStage.get(s.id) ?? 0;
            const lit = meterLit(count, stageMax, METER_SEGMENTS);
            const on = statusFilter === s.id;
            return (
              <button
                key={s.id}
                aria-pressed={on}
                onClick={() => setStatusFilter(on ? null : s.id)}
                className={`flex min-w-[84px] flex-1 basis-[84px] flex-col gap-1.5 rounded-[3px] border px-2.5 py-2 text-left hover:bg-row-hover ${on ? "border-cream" : "border-transparent"}`}
              >
                <span className="flex gap-0.5 rounded-sm bg-well p-1 shadow-well" aria-hidden>
                  {Array.from({ length: METER_SEGMENTS }, (_, i) => (
                    <span key={i} className="h-3.5 flex-1 rounded-[1px] bg-row-hover" style={i < lit ? { background: s.color } : undefined} />
                  ))}
                </span>
                <span className="flex items-baseline justify-between gap-2">
                  <span className={engrave}>{s.label}</span>
                  <span className="font-display text-lg font-semibold leading-[18px] text-cream">{count}</span>
                </span>
              </button>
            );
          })}
        </section>
      )}

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <label className="flex h-10 min-w-[200px] max-w-[360px] flex-1 basis-60 items-center gap-2.5 rounded border border-rule bg-well px-3 text-engrave focus-within:border-cream">
          <Search size={14} aria-hidden />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setSearch("")}
            aria-label={t.search}
            placeholder={t.search}
            className="min-w-0 flex-1 bg-transparent text-sm text-cream placeholder:text-engrave focus:outline-none"
          />
        </label>
        <MenuButton label={t.tags} value={tagFilter} empty={t.noTags} options={tags.map(([tag, n]) => ({ value: tag, label: `#${tag}`, detail: n }))} onPick={(tag) => setTagFilter(tagFilter === tag ? null : tag)} />
        <MenuButton
          label={t.release}
          value={release ? release.id : null}
          empty={t.noReleases}
          options={workspace.albums.map((a) => ({ value: a.id, label: a.title, detail: a.trackPaths.length }))}
          onPick={(id) => setReleaseFilter(releaseFilter === id ? null : id)}
        />
        <button aria-pressed={problemsOnly} onClick={() => setProblemsOnly(!problemsOnly)} className={`${btn} ${problemsOnly ? pressed : ""}`}>
          <TriangleAlert size={15} aria-hidden /> {t.needsYou}
          <span className="font-mono text-xs font-normal text-warn">{needCount}</span>
        </button>
        <button aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(!favoritesOnly)} className={`${btn} ${favoritesOnly ? pressed : ""}`}>
          <Star size={15} aria-hidden fill={favoritesOnly ? "currentColor" : "none"} /> {t.favorites}
        </button>
        {/* Table only: archived songs and templates never sit on the
            pipeline. Shown when there is something to show. */}
        {table && (archivedCount > 0 || showArchived) && (
          <button aria-pressed={showArchived} onClick={() => setShowArchived(!showArchived)} className={`${btn} ${showArchived ? pressed : ""}`}>
            <Archive size={15} aria-hidden /> {t.archived}
            <span className="font-mono text-xs font-normal text-engrave">{archivedCount}</span>
          </button>
        )}
        {table && templateCount > 0 && (
          <button aria-pressed={showTemplates} onClick={() => setShowTemplates(!showTemplates)} className={`${btn} ${showTemplates ? pressed : ""}`}>
            <LayoutTemplate size={15} aria-hidden /> {t.templates}
            <span className="font-mono text-xs font-normal text-engrave">{templateCount}</span>
          </button>
        )}
        <button onClick={doRescan} disabled={scanning || demoMode} className={`${btn} !w-10 !px-0`} title={t.rescan} aria-label={t.rescan}>
          <RefreshCw size={15} className={scanning ? "motion-safe:animate-spin" : ""} />
        </button>
      </div>

      {pills.length > 0 && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <span className="text-[13px] text-engrave">{t.showing}</span>
          {pills.map((p) => (
            <span key={p} className="max-w-[280px] truncate rounded-[3px] bg-raised px-2.5 py-[5px] text-[13px] text-body">
              {p}
            </span>
          ))}
          <button onClick={resetLibraryFilters} className={btnSm}>
            {t.clearAll}
          </button>
        </div>
      )}

      {scanning && !demoMode && <ScanningStrip label={t.scanning} hint={t.scanHint} skeleton={table && shown.length === 0} />}
      {!demoMode &&
        unreachable.map((folder) => {
          const network = isNetworkPath(folder);
          return (
            <UnreachableStrip
              key={folder}
              title={network ? t.unreachableNetworkTitle : t.unreachableTitle}
              folder={folder}
              body={network ? t.unreachableNetworkBody : t.unreachableBody}
              retry={{ label: t.retry, run: doRescan, disabled: scanning }}
              repoint={{ label: t.repoint, title: t.repointTitle, run: () => void repointFolder(folder).catch((e) => setError(errorText(e))) }}
              unlink={{ label: t.unlink, confirm: t.unlinkConfirm, run: () => void removeWatchedFolder(folder).catch((e) => setError(errorText(e))) }}
            />
          );
        })}
      {!demoMode && skippedLinks.count > 0 && (
        <div role="status" className="flex shrink-0 items-center gap-2 rounded border border-rule px-3 py-2 text-[13px] text-engrave">
          <FolderSearch size={14} className="shrink-0" />
          <span className="min-w-0 flex-1 break-all">{t.skippedLinks(skippedLinks.count, skippedLinks.examples[0] ?? "")}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="shrink-0 rounded border border-missing/40 bg-missing/10 px-3 py-2 text-[13px] text-red-300">
          {error}
        </div>
      )}

      {table && selected.size > 0 && <SelectionBar paths={selectedPaths} hidden={selected.size - selectedPaths.length} onError={setError} />}

      {table ? (
        <div className="flex min-h-0 flex-1 gap-4">
          {tree.length > 0 && <FolderPane tree={tree} selected={folderFilter} onSelect={setFolderFilter} />}
          <div className="min-w-0 flex-1 overflow-auto">
            {shown.length > 0 ? (
              <SongsTable songs={shown} all={librarySongs} />
            ) : scanning && !demoMode ? null : (
              <NoMatchCard title={t.noMatch} body={t.noMatchBody} clearLabel={t.clearFilters} onClear={active || showArchived ? resetLibraryFilters : undefined} />
            )}
          </div>
        </div>
      ) : active && shown.length === 0 && !scanning ? (
        <div className="min-h-0 flex-1">
          <NoMatchCard title={t.noMatch} body={t.noMatchBody} clearLabel={t.clearFilters} onClear={resetLibraryFilters} />
        </div>
      ) : (
        <>
          {source.boards && source.boards.list.length > 0 && (
            <div className="flex shrink-0 items-center gap-2">
              <BoardSwitcher boards={source.boards} moveToBoard={source.moveToBoard} />
            </div>
          )}
          <PipelineSourceProvider value={source}>
            <div className="flex min-h-0 flex-1 flex-col">{kind === "list" ? <PipelineList /> : <PipelineBoard />}</div>
          </PipelineSourceProvider>
        </>
      )}

      <NowPlaying />
    </div>
  );
}
