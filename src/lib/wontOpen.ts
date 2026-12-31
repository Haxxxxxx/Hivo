import type { ProjectInfo, Workspace } from "../types";
import { missingPlugins, missingSamples } from "./songs";

// Cleanup → Won't open: the songs that will not open cleanly on this
// computer, each with the one reason that matters most.

export type WontOpenReason = "unreadable" | "plugins" | "samples";

export interface WontOpenRow {
  project: ProjectInfo;
  /** The worst thing wrong: a project that can't be read, then plugins
   * that aren't installed, then samples that aren't found. */
  reason: WontOpenReason;
  /** Names of the plugins not installed here (no duplicates). */
  plugins: string[];
  /** How many samples are missing. */
  samples: number;
}

const ORDER: Record<WontOpenReason, number> = { unreadable: 0, plugins: 1, samples: 2 };

/** Songs with a problem, worst first, then by name. Templates and archived
 * songs are left out, like everywhere a song list is shown. */
export function wontOpen(projects: ProjectInfo[], songs: Workspace["songs"]): WontOpenRow[] {
  const rows: WontOpenRow[] = [];
  for (const project of projects) {
    if (project.isTemplate || songs[project.path]?.archived) continue;
    const plugins = [...new Set(missingPlugins(project).map((p) => p.name))];
    const samples = missingSamples(project).length;
    const reason: WontOpenReason | null = project.readError ? "unreadable" : plugins.length ? "plugins" : samples ? "samples" : null;
    if (reason) rows.push({ project, reason, plugins, samples });
  }
  return rows.sort((a, b) => ORDER[a.reason] - ORDER[b.reason] || a.project.name.localeCompare(b.project.name));
}
