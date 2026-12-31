import { dict, plural, tr } from "../i18n";
import { statusInfo } from "../lib/songs";
import type { SongStatus } from "../types";
import { useAppStore } from "./useAppStore";
import { useToast } from "./useToast";

// A stage change says what it did and offers the way back (a toast with
// Undo, 6 seconds). Every place that changes a stage goes through here.

const T = dict(
  {
    one: (song: string, stage: string) => `${song} moved to ${stage}`,
    many: (n: number, stage: string) => `${n} song${plural(n, "", "s")} moved to ${stage}`,
  },
  {
    one: (song: string, stage: string) => `${song} passe en ${stage}`,
    many: (n: number, stage: string) => `${n} son${plural(n, "", "s")} passe${plural(n, "", "nt")} en ${stage}`,
  },
);

const nameOf = (path: string) => useAppStore.getState().projects.find((p) => p.path === path)?.name ?? path.split(/[/\\]/).pop() ?? path;

/** Says a stage changed, with the way to take it back. */
export function announceStage(paths: string[], status: SongStatus | undefined, undo: () => void) {
  if (paths.length === 0) return;
  const stage = statusInfo(status).label;
  useToast.getState().show(paths.length === 1 ? tr(T).one(nameOf(paths[0]), stage) : tr(T).many(paths.length, stage), undo);
}

/** Put songs in a stage. Songs already there are left alone; Undo puts each
 * one back in the stage and the column it came from. */
export function changeStage(paths: string[], status: SongStatus | undefined) {
  const { workspace, setStatus, updateSong } = useAppStore.getState();
  const before = paths
    .map((path) => ({ path, status: workspace.songs[path]?.status, column: workspace.songs[path]?.column }))
    .filter((b) => b.status !== status);
  if (before.length === 0) return;
  setStatus(before.map((b) => b.path), status);
  announceStage(before.map((b) => b.path), status, () => {
    for (const b of before) updateSong(b.path, { status: b.status, column: b.column });
  });
}
