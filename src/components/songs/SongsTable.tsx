import { useMemo, useState } from "react";
import { AlertTriangle, ArrowDown, ArrowUp, ChevronRight, Cloud, Folder, Pause, Play, Star } from "lucide-react";
import { useAppStore, type SortKey } from "../../store/useAppStore";
import { changeStage } from "../../store/stageMoves";
import { usePreview } from "../../lib/preview";
import { detectKey } from "../../lib/people";
import { dawOf } from "../../lib/daws";
import type { FolderNode } from "../../lib/folderTree";
import { formatDate } from "../../lib/format";
import { kitCell } from "../../lib/kitState";
import { KEYS, STATUSES, albumsOf, formatBpm, hasProblems, lastSaveMs, missingPlugins, missingSamples, songLabel, statusInfo } from "../../lib/songs";
import type { ProjectInfo } from "../../types";
import { Checkbox, DawBadge, KitText, MixdownText, StatusDot, StatusSelect, engrave } from "../../ui";
import { dict, plural, tr } from "../../i18n";

const T = dict(
  {
    song: "Song",
    stage: "Stage",
    bpm: "BPM",
    key: "Key",
    lastSaved: "Last saved",
    mixdown: "Mixdown",
    kit: "Launch Kit",
    release: "Release",
    sortBy: (col: string) => `Sort by ${col}`,
    selectAll: "Select all shown songs",
    selectSong: (name: string) => `Select ${name}`,
    play: (name: string) => `Play ${name}`,
    pause: (name: string) => `Pause ${name}`,
    favorite: (name: string) => `Favorite ${name}`,
    template: "template",
    inCloud: "In the cloud, not downloaded to this computer: not opened (that would download it)",
    keyFromTrack: "Found in a mixer track name. Set it on the song's page",
    pluginsMissing: (names: string) => `Plugins not installed: ${names}`,
    samplesMissing: (n: number) => `${n} missing sample${plural(n, "", "s")}`,
    unreadable: (err: string) => `Couldn't be read: ${err}`,
    folders: "Folders",
    allSongs: "All songs",
    fold: (name: string) => `Fold ${name}`,
    unfold: (name: string) => `Unfold ${name}`,
    folderIssues: (n: number) => `${n} song${plural(n, "", "s")} with issues`,
  },
  {
    song: "Son",
    stage: "Étape",
    bpm: "BPM",
    key: "Tonalité",
    lastSaved: "Dernière sauvegarde",
    mixdown: "Mixdown",
    kit: "Launch Kit",
    release: "Sortie",
    sortBy: (col: string) => `Trier par ${col}`,
    selectAll: "Sélectionner tous les sons affichés",
    selectSong: (name: string) => `Sélectionner ${name}`,
    play: (name: string) => `Écouter ${name}`,
    pause: (name: string) => `Mettre ${name} en pause`,
    favorite: (name: string) => `Mettre ${name} en favori`,
    template: "template",
    inCloud: "Dans le cloud, pas téléchargé sur cet ordinateur : pas ouvert (ça le téléchargerait)",
    keyFromTrack: "Trouvée dans un nom de piste du mixer. Règle-la sur la page du son",
    pluginsMissing: (names: string) => `Plugins pas installés : ${names}`,
    samplesMissing: (n: number) => `${n} sample${plural(n, " manquant", "s manquants")}`,
    unreadable: (err: string) => `Illisible : ${err}`,
    folders: "Dossiers",
    allSongs: "Tous les sons",
    fold: (name: string) => `Replier ${name}`,
    unfold: (name: string) => `Déplier ${name}`,
    folderIssues: (n: number) => `${n} son${plural(n, "", "s")} avec des soucis`,
  },
);

const STATUS_ORDER: Record<string, number> = Object.fromEntries(STATUSES.map((s, i) => [s.id, i + 1]));

const TH = `border-b border-rule-strong px-2.5 py-2.5 text-left font-normal ${engrave}`;
const TD = "border-b border-rule px-2.5 py-2.5 align-middle";

/** The table of the Songs page: every song the filters let through, one
 * row each. Its sort is its own (it never reorders the board). With a song
 * open in the drawer it keeps three columns, to leave the drawer its room. */
export function SongsTable({ songs, all }: { songs: ProjectInfo[]; all: ProjectInfo[] }) {
  const workspace = useAppStore((s) => s.workspace);
  const favorites = useAppStore((s) => s.settings.favorites);
  const selected = useAppStore((s) => s.selected);
  const toggleSelected = useAppStore((s) => s.toggleSelected);
  const selectAll = useAppStore((s) => s.selectAll);
  const clearSelection = useAppStore((s) => s.clearSelection);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);
  const sortKey = useAppStore((s) => s.sortKey);
  const sortDir = useAppStore((s) => s.sortDir);
  const setSort = useAppStore((s) => s.setSort);
  const detailPath = useAppStore((s) => s.detailPath);
  const openDetail = useAppStore((s) => s.openDetail);
  const playingPath = usePreview((s) => s.path);
  const paused = usePreview((s) => s.paused);
  const togglePreview = usePreview((s) => s.toggle);
  const t = tr(T);
  const compact = detailPath !== null;

  const rows = useMemo(() => {
    const dir = sortDir === "asc" ? 1 : -1;
    const statusOf = (p: ProjectInfo) => workspace.songs[p.path]?.status;
    return [...songs].sort((a, b) => {
      if (sortKey === "name") return a.name.localeCompare(b.name) * dir;
      if (sortKey === "status") return ((STATUS_ORDER[statusOf(a) ?? ""] ?? 0) - (STATUS_ORDER[statusOf(b) ?? ""] ?? 0)) * dir;
      if (sortKey === "tempo") return ((a.tempoBpm ?? -1) - (b.tempoBpm ?? -1)) * dir;
      if (sortKey === "key") return (KEYS.indexOf(workspace.songs[a.path]?.key ?? "") - KEYS.indexOf(workspace.songs[b.path]?.key ?? "")) * dir;
      if (sortKey === "versions") return (a.backups.length - b.backups.length) * dir;
      return (lastSaveMs(a) - lastSaveMs(b)) * dir;
    });
  }, [songs, workspace.songs, sortKey, sortDir]);

  const someSelected = rows.some((p) => selected.has(p.path));
  const allSelected = rows.length > 0 && rows.every((p) => selected.has(p.path));

  const head = (key: SortKey, label: string, className = "") => {
    const on = sortKey === key;
    return (
      <th scope="col" aria-sort={on ? (sortDir === "asc" ? "ascending" : "descending") : "none"} className={`${TH} ${className}`}>
        <button onClick={() => setSort(key)} title={t.sortBy(label)} className={`inline-flex items-center gap-1 uppercase tracking-[0.14em] hover:text-cream ${on ? "text-cream" : ""}`}>
          {label}
          {on && (sortDir === "asc" ? <ArrowUp size={11} aria-hidden /> : <ArrowDown size={11} aria-hidden />)}
        </button>
      </th>
    );
  };

  return (
    <table className="w-full border-separate border-spacing-0 text-sm" style={{ minWidth: compact ? 420 : 1040 }}>
      {compact ? (
        <colgroup>
          <col style={{ width: "46%" }} />
          <col style={{ width: "30%" }} />
          <col style={{ width: "24%" }} />
        </colgroup>
      ) : (
        <colgroup>
          {[4, 5, 24, 13, 6, 6, 11, 10, 9, 8, 4].map((w, i) => (
            <col key={i} style={{ width: `${w}%` }} />
          ))}
        </colgroup>
      )}
      <thead className="sticky top-0 z-10 bg-chassis">
        <tr>
          {!compact && (
            <>
              <th className={TH}>
                <Checkbox checked={allSelected} mixed={someSelected && !allSelected} label={t.selectAll} onChange={() => (allSelected ? clearSelection() : selectAll(rows.map((p) => p.path)))} />
              </th>
              <th className={TH} />
            </>
          )}
          {head("name", t.song)}
          {head("status", t.stage)}
          {!compact && (
            <>
              {head("tempo", t.bpm, "text-right")}
              {head("key", t.key)}
              {head("modified", t.lastSaved)}
            </>
          )}
          <th scope="col" className={TH}>
            {t.mixdown}
          </th>
          {!compact && (
            <>
              <th scope="col" className={TH}>
                {t.kit}
              </th>
              <th scope="col" className={TH}>
                {t.release}
              </th>
              <th className={TH} />
            </>
          )}
        </tr>
      </thead>
      <tbody className="[&>tr:last-child>*]:border-b-0">
        {rows.map((project) => {
          const isSelected = selected.has(project.path);
          const isOpen = detailPath === project.path;
          const isFavorite = favorites.includes(project.path);
          const meta = workspace.songs[project.path];
          const name = songLabel(project, all);
          const stage = statusInfo(meta?.status);
          // Newest first, as the scanner sorts them.
          const newestMix = project.renders[0]?.path;
          const playing = !!newestMix && playingPath === newestMix && !paused;
          const kit = kitCell(project, meta, workspace.albums);
          const daw = dawOf(project);
          const guessedKey = meta?.key ? null : detectKey(project.trackNames);
          return (
            <tr key={project.path} onClick={() => openDetail(isOpen ? null : project.path)} className={`cursor-pointer ${isOpen || isSelected ? "bg-raised" : "hover:bg-row-hover"}`}>
              {!compact && (
                <>
                  <td className={TD} onClick={(e) => e.stopPropagation()}>
                    <Checkbox checked={isSelected} label={t.selectSong(name)} onChange={() => toggleSelected(project.path)} />
                  </td>
                  {/* Hearing a song without opening the DAW. A song with no
                      mixdown keeps the column, so the rows stay aligned. */}
                  <td className={TD} onClick={(e) => e.stopPropagation()}>
                    {newestMix ? (
                      <button
                        onClick={() => togglePreview(newestMix, name)}
                        aria-label={playing ? t.pause(name) : t.play(name)}
                        className={`flex h-10 w-10 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream ${
                          playing ? "bg-cream text-chassis" : `border text-cream hover:border-rule-hover ${isOpen || isSelected ? "border-rule-strong bg-panel" : "border-transparent bg-raised"}`
                        }`}
                      >
                        {playing ? <Pause size={14} /> : <Play size={14} />}
                      </button>
                    ) : (
                      <span className="block h-10 w-10" aria-hidden />
                    )}
                  </td>
                </>
              )}
              <th scope="row" className={`${TD} max-w-0 text-left font-normal`}>
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      openDetail(isOpen ? null : project.path);
                    }}
                    aria-expanded={isOpen}
                    className="truncate rounded text-left font-semibold text-cream hover:underline focus-visible:outline-2 focus-visible:outline-cream"
                    title={project.path}
                  >
                    {name}
                  </button>
                  {!compact && <DawBadge short={daw.short} label={daw.label} />}
                  {hasProblems(project) && <ProblemIcon project={project} />}
                  {project.inCloud && (
                    <span title={t.inCloud} aria-label={t.inCloud} className="shrink-0 text-engrave">
                      <Cloud size={13} />
                    </span>
                  )}
                  {project.isTemplate && <span className="shrink-0 rounded-[3px] bg-raised px-1.5 text-[11px] text-body">{t.template}</span>}
                </div>
                {!compact && meta?.tags && meta.tags.length > 0 && <div className="truncate text-[13px] leading-[18px] text-engrave">{meta.tags.map((tag) => `#${tag}`).join(" ")}</div>}
              </th>
              <td className={TD}>
                {compact ? (
                  <span className="inline-flex items-center gap-2 text-[13px] text-body">
                    <StatusDot color={stage.color} glow={false} /> {stage.label}
                  </span>
                ) : (
                  <StatusSelect compact name={project.name} value={meta?.status} onChange={(status) => changeStage([project.path], status)} />
                )}
              </td>
              {!compact && (
                <>
                  <td className={`${TD} text-right font-mono text-xs tabular-nums text-body`}>{formatBpm(project.tempoBpm)}</td>
                  <td className={`${TD} font-mono text-xs text-body`}>
                    {meta?.key ??
                      (guessedKey ? (
                        <span className="italic text-engrave" title={t.keyFromTrack}>
                          {guessedKey}?
                        </span>
                      ) : (
                        <span className="text-engrave">–</span>
                      ))}
                  </td>
                  <td className={`${TD} whitespace-nowrap text-[13px] text-body`}>{formatDate(lastSaveMs(project))}</td>
                </>
              )}
              <td className={TD}>
                <MixdownText project={project} />
              </td>
              {!compact && (
                <>
                  <td className={TD}>{kit && <KitText state={kit} />}</td>
                  <td className={`${TD} text-[13px] text-body`}>
                    {albumsOf(workspace, project.path)
                      .map((a) => a.title)
                      .join(", ")}
                  </td>
                  <td className={TD} onClick={(e) => e.stopPropagation()}>
                    <button
                      onClick={() => toggleFavorite(project.path)}
                      aria-label={t.favorite(name)}
                      aria-pressed={isFavorite}
                      className={`flex h-9 w-9 items-center justify-center rounded hover:text-cream focus-visible:outline-2 focus-visible:outline-cream ${isFavorite ? "text-cream" : "text-engrave"}`}
                    >
                      <Star size={15} fill={isFavorite ? "currentColor" : "none"} />
                    </button>
                  </td>
                </>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function ProblemIcon({ project }: { project: ProjectInfo }) {
  const t = tr(T);
  const plugins = missingPlugins(project).map((p) => p.name);
  const samples = missingSamples(project).length;
  const lines = [project.readError ? t.unreadable(project.readError) : "", plugins.length ? t.pluginsMissing(plugins.join(", ")) : "", samples ? t.samplesMissing(samples) : ""].filter(Boolean);
  return (
    <span title={lines.join("\n")} className="shrink-0 text-missing" aria-label={lines.join(". ")}>
      <AlertTriangle size={13} />
    </span>
  );
}

/** The folder tree on the table's left: the watched roots and the folders
 * that hold two or more songs. Clicking a folder scopes the page to that
 * branch; the chevron folds it. Roots and their first level start open. */
export function FolderPane({ tree, selected, onSelect }: { tree: FolderNode[]; selected: string | null; onSelect: (path: string | null) => void }) {
  const t = tr(T);
  const [folded, setFolded] = useState<Set<string>>(() => {
    const deep = new Set<string>();
    const walk = (nodes: FolderNode[]) =>
      nodes.forEach((n) => {
        if (n.depth >= 1 && n.children.length) deep.add(n.path);
        walk(n.children);
      });
    walk(tree);
    return deep;
  });
  const toggle = (path: string) =>
    setFolded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });

  const row = (n: FolderNode) => {
    const on = selected !== null && selected === n.path;
    const open = !folded.has(n.path);
    return (
      <li key={n.path}>
        <div className={`flex items-center gap-1 rounded py-1.5 pr-2 text-[13px] ${on ? "bg-cream text-chassis" : "text-body hover:bg-raised"}`} style={{ paddingLeft: 6 + n.depth * 12 }}>
          {n.children.length > 0 ? (
            <button onClick={() => toggle(n.path)} aria-label={open ? t.fold(n.name) : t.unfold(n.name)} className={`shrink-0 rounded p-0.5 ${on ? "text-chassis" : "text-engrave hover:text-cream"}`}>
              <ChevronRight size={12} className={`transition-transform ${open ? "rotate-90" : ""}`} />
            </button>
          ) : (
            <span className="w-[20px] shrink-0" />
          )}
          <button onClick={() => onSelect(on ? null : n.path)} className="flex min-w-0 flex-1 items-center gap-1.5 text-left" title={n.path}>
            <Folder size={13} className="shrink-0" aria-hidden />
            <span className="truncate">{n.name}</span>
            {n.issues > 0 && (
              <span className="flex shrink-0" title={t.folderIssues(n.issues)}>
                <StatusDot color="#ff4040" size={6} glow={false} label={t.folderIssues(n.issues)} />
              </span>
            )}
            <span className={`ml-auto shrink-0 font-mono text-[11px] ${on ? "text-chassis/70" : "text-engrave"}`}>{n.count}</span>
          </button>
        </div>
        {open && n.children.length > 0 && <ul>{n.children.map(row)}</ul>}
      </li>
    );
  };

  return (
    <aside className="flex w-52 shrink-0 flex-col overflow-y-auto border-r border-rule pb-2 pr-2" aria-label={t.folders}>
      <div className={`${engrave} mb-1 px-2 py-2.5`}>{t.folders}</div>
      <ul className="flex flex-col gap-px">
        <li>
          <button onClick={() => onSelect(null)} className={`flex w-full items-center gap-1.5 rounded py-1.5 pl-[26px] pr-2 text-left text-[13px] ${selected === null ? "bg-cream text-chassis" : "text-body hover:bg-raised"}`}>
            <span className="truncate">{t.allSongs}</span>
          </button>
        </li>
        {tree.map(row)}
      </ul>
    </aside>
  );
}
