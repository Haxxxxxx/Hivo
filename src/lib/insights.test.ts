import { describe, expect, it } from "vitest";
import type { ProjectInfo } from "../types";
import { mostBackups, openHealth, storageParts } from "./insights";

const song = (name: string, over: Partial<ProjectInfo> = {}): ProjectInfo =>
  ({ path: `/p/${name}.flp`, name, folder: "/p", modifiedAtMs: 1, sizeBytes: 10, recordingsBytes: 0, backups: [], renders: [], plugins: [], samples: [], trackNames: [], ...over }) as unknown as ProjectInfo;
const sample = (status: string) => ({ path: "x.wav", status }) as unknown as ProjectInfo["samples"][number];
const backups = (n: number, sizeBytes: number) => Array.from({ length: n }, (_, i) => ({ path: `b${i}`, modifiedAtMs: i, sizeBytes })) as unknown as ProjectInfo["backups"];

describe("insights", () => {
  it("says how many songs open cleanly, never 100% while one doesn't", () => {
    expect(openHealth([])).toMatchObject({ songs: 0, affected: 0, percent: 100 });
    const many = Array.from({ length: 199 }, (_, i) => song(`s${i}`));
    const bad = song("bad", { samples: [sample("missing"), sample("missing"), sample("relocated")] });
    const h = openHealth([...many, bad]);
    expect(h).toMatchObject({ songs: 200, affected: 1, percent: 99, samplesMissing: 2, songsMissingSamples: 1, samplesMoved: 1 });
  });

  it("counts a plugin that isn't installed, and not a moved sample, as a problem", () => {
    const plugin = song("p", { plugins: [{ name: "Synth", installed: false }] as unknown as ProjectInfo["plugins"] });
    const moved = song("m", { samples: [sample("relocated")] });
    expect(openHealth([plugin, moved])).toMatchObject({ affected: 1, percent: 50, samplesMoved: 1 });
  });

  it("sums storage by kind, biggest first", () => {
    const s = storageParts([song("a", { sizeBytes: 5, recordingsBytes: 100, backups: backups(2, 10) }), song("b", { sizeBytes: 5 })]);
    expect(s.total).toBe(130);
    expect(s.parts.map((x) => [x.id, x.bytes])).toEqual([["recordings", 100], ["backups", 20], ["projects", 10], ["mixdowns", 0]]);
  });

  it("lists the songs with the heaviest backups, only past 5 backups", () => {
    const list = mostBackups([song("few", { backups: backups(3, 999) }), song("many", { backups: backups(8, 10) }), song("more", { backups: backups(6, 20) })]);
    expect(list.map((p) => p.name)).toEqual(["more", "many"]);
  });
});
