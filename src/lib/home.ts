import type { Album, ProjectInfo, Workspace } from "../types";
import { attentionReasons } from "./attention";
import { stalledSongs } from "./crew";
import { isKitAccepted } from "./kitState";
import { localDayMs } from "./launchKit";
import { hasProblems, isFinished, lastSaveMs, missingPlugins, missingSamples, renderFreshness } from "./songs";

// What Home shows: the releases still to come, what blocks the next one,
// and what can wait. Pure: the screen (components/home/HomeView) only draws.

const DAY = 24 * 60 * 60 * 1000;
/** Release tabs on Home: the next ones, not the whole list. */
export const MAX_HOME_RELEASES = 3;

export interface HomeRelease {
  album: Album;
  /** Its tracks found in the library, in track order. */
  tracks: ProjectInfo[];
  finished: number;
  kitsAccepted: number;
  /** Whole days until the date; null without a date. */
  daysAway: number | null;
  dateMs: number | null;
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Where one release stands: its tracks, how many are finished, how many
 * kits are accepted, and how far its date is (negative once it's out). */
export function releaseOverview(album: Album, songs: ProjectInfo[], ws: Workspace, today = new Date()): HomeRelease {
  const byPath = new Map(songs.map((p) => [p.path, p]));
  const tracks = album.trackPaths.map((p) => byPath.get(p)).filter((p): p is ProjectInfo => !!p);
  const dateMs = localDayMs(album.releaseDate);
  return {
    album,
    tracks,
    finished: tracks.filter((t) => isFinished(ws.songs[t.path]?.status)).length,
    kitsAccepted: tracks.filter((t) => isKitAccepted(t, ws.songs[t.path], ws.albums)).length,
    dateMs,
    daysAway: dateMs === null ? null : Math.round((dateMs - startOfDay(today)) / DAY),
  };
}

/** Releases that aren't out yet: dated ones soonest first (today counts),
 * then the ones with no date, in the order they were made. */
export function homeReleases(songs: ProjectInfo[], ws: Workspace, today = new Date(), max = MAX_HOME_RELEASES): HomeRelease[] {
  const all = ws.albums.map((album) => releaseOverview(album, songs, ws, today));
  const dated = all.filter((r) => r.daysAway !== null && r.daysAway >= 0).sort((a, b) => (a.daysAway ?? 0) - (b.daysAway ?? 0));
  const undated = all.filter((r) => r.daysAway === null).sort((a, b) => a.album.createdAtMs - b.album.createdAtMs);
  return [...dated, ...undated].slice(0, max);
}

/** The song saved last (backups count), or null in an empty library. */
export function latestSong(songs: ProjectInfo[]): ProjectInfo | null {
  let best: ProjectInfo | null = null;
  for (const p of songs) if (!best || lastSaveMs(p) > lastSaveMs(best)) best = p;
  return best;
}

export interface LibrarySummary {
  total: number;
  inProgress: number;
  finished: number;
  unsorted: number;
  /** Percent of songs that open cleanly on this computer; null when empty. */
  cleanPercent: number | null;
}

export function librarySummary(songs: ProjectInfo[], ws: Workspace): LibrarySummary {
  let inProgress = 0;
  let finished = 0;
  let unsorted = 0;
  for (const p of songs) {
    const s = ws.songs[p.path]?.status;
    if (!s) unsorted++;
    else if (isFinished(s)) finished++;
    else inProgress++;
  }
  const clean = songs.filter((p) => !hasProblems(p)).length;
  return { total: songs.length, inProgress, finished, unsorted, cleanPercent: songs.length ? Math.round((clean / songs.length) * 100) : null };
}

export type HomeTaskKind = "no-mixdown" | "stale-mixdown" | "kits" | "inbox" | "render" | "plugins" | "samples" | "unreadable" | "stalled";

export interface HomeTask {
  kind: HomeTaskKind;
  /** The figure the row leads with (songs, except samples and plugins). */
  count: number;
  songs: ProjectInfo[];
  /** `kits`: how many are started. `plugins`: their names. */
  started?: number;
  names?: string[];
}

/** What stands between a release and its date: tracks with no mixdown,
 * mixdowns older than their project, Launch Kits not accepted. */
export function releaseBlockers(release: HomeRelease, ws: Workspace): HomeTask[] {
  const out: HomeTask[] = [];
  const none = release.tracks.filter((t) => renderFreshness(t) === "none");
  if (none.length) out.push({ kind: "no-mixdown", count: none.length, songs: none });
  const stale = release.tracks.filter((t) => renderFreshness(t) === "stale");
  if (stale.length) out.push({ kind: "stale-mixdown", count: stale.length, songs: stale });
  const kits = release.tracks.filter((t) => !isKitAccepted(t, ws.songs[t.path], ws.albums));
  if (kits.length) out.push({ kind: "kits", count: kits.length, songs: kits, started: kits.filter((t) => !!ws.songs[t.path]?.launchKit).length });
  return out;
}

/** The rest of what needs you, none of it urgent: phone captures to file,
 * mixdowns to render, plugins and samples this computer lacks, projects
 * that couldn't be read, songs left for three weeks. `blocking` holds the
 * songs already listed against the next release, so nothing shows twice. */
export function canWait(songs: ProjectInfo[], ws: Workspace, opts: { blocking?: Set<string>; inboxNew?: number; now?: number } = {}): HomeTask[] {
  const out: HomeTask[] = [];
  if (opts.inboxNew) out.push({ kind: "inbox", count: opts.inboxNew, songs: [] });
  const render = songs.filter((p) => !opts.blocking?.has(p.path) && attentionReasons(p, ws.songs[p.path]?.status).some((r) => r.kind === "no-mixdown" || r.kind === "stale-mixdown"));
  if (render.length) out.push({ kind: "render", count: render.length, songs: render });
  const withPlugins = songs.filter((p) => missingPlugins(p).length > 0);
  const names = [...new Set(withPlugins.flatMap((p) => missingPlugins(p).map((x) => x.name)))].sort((a, b) => a.localeCompare(b));
  if (names.length) out.push({ kind: "plugins", count: names.length, songs: withPlugins, names });
  const withSamples = songs.filter((p) => missingSamples(p).length > 0);
  if (withSamples.length) out.push({ kind: "samples", count: withSamples.reduce((n, p) => n + missingSamples(p).length, 0), songs: withSamples });
  const unreadable = songs.filter((p) => !!p.readError);
  if (unreadable.length) out.push({ kind: "unreadable", count: unreadable.length, songs: unreadable });
  const stalled = stalledSongs(songs, ws, opts.now).map((s) => s.song);
  if (stalled.length) out.push({ kind: "stalled", count: stalled.length, songs: stalled });
  return out;
}

/** A countdown's digits: at least three, so the display keeps its width. */
export function countdownDigits(days: number): string[] {
  return String(Math.max(0, Math.floor(days))).padStart(3, "0").split("");
}
