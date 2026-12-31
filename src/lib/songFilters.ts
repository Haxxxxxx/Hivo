// The Songs page's filters. One set, read by the list, the board and the
// table: a filter never belongs to a view. Pure.
import type { ProjectInfo, SongStatus, Workspace } from "../types";
import { needsYou } from "./attention";
import { inFolder } from "./folderTree";

export interface SongFilters {
  /** Free text: name, folder, notes, tags, key, plugin and sample names. */
  search: string;
  /** A stage, "unsorted" for songs with none, or every stage. */
  stage: SongStatus | "unsorted" | null;
  tag: string | null;
  /** A release's id: only its tracks. */
  release: string | null;
  /** Only the songs Home lists under "Needs you". */
  needsYou: boolean;
  favoritesOnly: boolean;
  /** Songs using this plugin (set from Home's plugin list). */
  plugin: string | null;
  /** A branch of the folder tree. */
  folder: string | null;
}

export const NO_FILTERS: SongFilters = { search: "", stage: null, tag: null, release: null, needsYou: false, favoritesOnly: false, plugin: null, folder: null };

/** True when at least one filter narrows the list. */
export function filtersActive(f: SongFilters): boolean {
  return !!(f.search.trim() || f.stage || f.tag || f.release || f.needsYou || f.favoritesOnly || f.plugin || f.folder);
}

const fileName = (path: string) => path.split(/[/\\]/).pop() ?? "";

function matchesSearch(p: ProjectInfo, ws: Workspace, q: string): boolean {
  const meta = ws.songs[p.path];
  return (
    p.name.toLowerCase().includes(q) ||
    p.folder.toLowerCase().includes(q) ||
    !!meta?.notes?.toLowerCase().includes(q) ||
    !!meta?.tags?.some((t) => t.includes(q)) ||
    meta?.key?.toLowerCase() === q ||
    p.plugins.some((x) => x.name.toLowerCase().includes(q)) ||
    // "Which songs use this sample / pack?": file names only.
    p.samples.some((s) => fileName(s.path).toLowerCase().includes(q))
  );
}

/** The songs the filters let through, in the order given. `skip` leaves one
 * filter out: the stage meters count each stage as if none was picked. */
export function applySongFilters(songs: ProjectInfo[], ws: Workspace, f: SongFilters, favorites: readonly string[], skip?: keyof SongFilters): ProjectInfo[] {
  const on = (k: keyof SongFilters) => k !== skip;
  const q = on("search") ? f.search.trim().toLowerCase() : "";
  const release = on("release") && f.release ? ws.albums.find((a) => a.id === f.release) : undefined;
  // A release that is gone filters nothing out, like a tag nobody has.
  const tracks = release ? new Set(release.trackPaths) : null;
  const favs = on("favoritesOnly") && f.favoritesOnly ? new Set(favorites) : null;
  return songs.filter((p) => {
    const meta = ws.songs[p.path];
    if (q && !matchesSearch(p, ws, q)) return false;
    if (on("folder") && f.folder && !inFolder(p, f.folder)) return false;
    if (on("plugin") && f.plugin && !p.plugins.some((x) => x.name === f.plugin)) return false;
    if (on("needsYou") && f.needsYou && !needsYou(p, meta?.status)) return false;
    if (on("stage") && f.stage && (meta?.status ?? "unsorted") !== f.stage) return false;
    if (on("tag") && f.tag && !meta?.tags?.includes(f.tag)) return false;
    if (tracks && !tracks.has(p.path)) return false;
    if (favs && !favs.has(p.path)) return false;
    return true;
  });
}

/** How many songs sit in each stage ("unsorted" for none). */
export function stageCounts(songs: ProjectInfo[], ws: Workspace): Map<string, number> {
  const counts = new Map<string, number>();
  for (const p of songs) {
    const key = ws.songs[p.path]?.status ?? "unsorted";
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** Tags on these songs, the most used first. */
export function tagCounts(songs: ProjectInfo[], ws: Workspace): [string, number][] {
  const counts = new Map<string, number>();
  for (const p of songs) for (const t of ws.songs[p.path]?.tags ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** Lit segments of a stage meter: one per song while every stage fits, else
 * scaled to the fullest stage, and never dark for a stage that has songs. */
export function meterLit(count: number, max: number, segments = 10): number {
  if (count <= 0) return 0;
  if (max <= segments) return Math.min(count, segments);
  return Math.max(1, Math.round((count / max) * segments));
}
