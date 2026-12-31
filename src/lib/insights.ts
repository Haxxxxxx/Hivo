import type { ProjectInfo } from "../types";
import { backupsBytes, hasProblems, rendersBytes } from "./songs";

// Figures of the Insights page that are plain sums over the songs. About
// this computer and these files only: no release stats, ever.

export interface OpenHealth {
  songs: number;
  /** Songs with a plugin not installed, a missing sample or an unreadable project. */
  affected: number;
  /** Whole percent that open cleanly, rounded down: 100 only when all do. */
  percent: number;
  samplesMissing: number;
  songsMissingSamples: number;
  /** Samples that moved but were found (in the song's folder or a library). */
  samplesMoved: number;
}

export function openHealth(songs: ProjectInfo[]): OpenHealth {
  let samplesMissing = 0;
  let songsMissingSamples = 0;
  let samplesMoved = 0;
  for (const p of songs) {
    let missing = 0;
    for (const s of p.samples) {
      if (s.status === "missing") missing++;
      if (s.status === "relocated") samplesMoved++;
    }
    samplesMissing += missing;
    if (missing) songsMissingSamples++;
  }
  const affected = songs.filter(hasProblems).length;
  return { songs: songs.length, affected, percent: songs.length ? Math.floor(((songs.length - affected) / songs.length) * 100) : 100, samplesMissing, songsMissingSamples, samplesMoved };
}

export type StoragePart = "recordings" | "mixdowns" | "backups" | "projects";

/** Disk space by kind of file, biggest first. */
export function storageParts(songs: ProjectInfo[]): { parts: { id: StoragePart; bytes: number }[]; total: number } {
  const sum = (f: (p: ProjectInfo) => number) => songs.reduce((t, p) => t + f(p), 0);
  const parts: { id: StoragePart; bytes: number }[] = [
    { id: "recordings", bytes: sum((p) => p.recordingsBytes) },
    { id: "mixdowns", bytes: sum(rendersBytes) },
    { id: "backups", bytes: sum(backupsBytes) },
    { id: "projects", bytes: sum((p) => p.sizeBytes) },
  ];
  parts.sort((a, b) => b.bytes - a.bytes);
  return { parts, total: parts.reduce((t, x) => t + x.bytes, 0) };
}

/** The songs whose backups take the most room (more than 5 backups each). */
export function mostBackups(songs: ProjectInfo[], limit = 3): ProjectInfo[] {
  return [...songs]
    .sort((a, b) => backupsBytes(b) - backupsBytes(a))
    .slice(0, limit)
    .filter((p) => p.backups.length > 5);
}
