import { describe, expect, it } from "vitest";
import type { Album, ProjectInfo, Workspace } from "../types";
import { needsYou } from "./attention";
import { kitCell } from "./kitState";
import { NO_FILTERS, applySongFilters, filtersActive, meterLit, stageCounts, tagCounts } from "./songFilters";

const NOW = Date.UTC(2026, 11, 4);
const song = (name: string, over: Partial<ProjectInfo> = {}) =>
  ({
    path: `/p/${name}/${name}.flp`,
    name,
    folder: `/p/${name}`,
    modifiedAtMs: NOW,
    backups: [],
    renders: [{ path: `/p/${name}/${name}.wav`, sizeBytes: 1, modifiedAtMs: NOW + 1000 }],
    plugins: [],
    samples: [],
    ...over,
  }) as unknown as ProjectInfo;
const album = (id: string, trackPaths: string[]): Album => ({ id, title: id, kind: "album", color: "#fff", releaseDate: null, notes: "", trackPaths, createdAtMs: 0 });
const ws = (songs: Workspace["songs"], albums: Album[] = []): Workspace => ({ version: 2, songs, albums, people: [] });

const a = song("Alpha");
const b = song("Bravo", { plugins: [{ name: "Serum", vendor: null, installed: true }] as ProjectInfo["plugins"] });
const c = song("Charlie", { renders: [] });
const d = song("Delta", { readError: "bad header" } as Partial<ProjectInfo>);
const all = [a, b, c, d];
const space = ws(
  {
    [a.path]: { status: "creation", tags: ["dark", "808"], notes: "Hook needs a rewrite" },
    [b.path]: { status: "prep", tags: ["dark"], key: "F#m" },
    [c.path]: { status: "release" },
  },
  [album("night", [a.path, c.path])],
);
const names = (list: ProjectInfo[]) => list.map((p) => p.name);
const run = (f: Partial<typeof NO_FILTERS>, favorites: string[] = [], skip?: keyof typeof NO_FILTERS) => names(applySongFilters(all, space, { ...NO_FILTERS, ...f }, favorites, skip));

describe("song filters", () => {
  it("lets everything through when nothing is set", () => {
    expect(run({})).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
    expect(filtersActive(NO_FILTERS)).toBe(false);
    expect(filtersActive({ ...NO_FILTERS, search: "  " })).toBe(false);
    expect(filtersActive({ ...NO_FILTERS, release: "night" })).toBe(true);
  });

  it("searches names, notes, tags, an exact key and plugin names", () => {
    expect(run({ search: "brav" })).toEqual(["Bravo"]);
    expect(run({ search: "rewrite" })).toEqual(["Alpha"]);
    expect(run({ search: "808" })).toEqual(["Alpha"]);
    expect(run({ search: "f#m" })).toEqual(["Bravo"]);
    expect(run({ search: "serum" })).toEqual(["Bravo"]);
  });

  it("filters by stage, with unsorted as its own stage", () => {
    expect(run({ stage: "prep" })).toEqual(["Bravo"]);
    expect(run({ stage: "unsorted" })).toEqual(["Delta"]);
  });

  it("filters by tag, release and favorites, together", () => {
    expect(run({ tag: "dark" })).toEqual(["Alpha", "Bravo"]);
    expect(run({ release: "night" })).toEqual(["Alpha", "Charlie"]);
    expect(run({ tag: "dark", release: "night" })).toEqual(["Alpha"]);
    expect(run({ favoritesOnly: true }, [b.path])).toEqual(["Bravo"]);
  });

  it("ignores a release that no longer exists", () => {
    expect(run({ release: "gone" })).toEqual(["Alpha", "Bravo", "Charlie", "Delta"]);
  });

  it("keeps to the folder and the plugin asked for", () => {
    expect(run({ folder: "/p/Alpha" })).toEqual(["Alpha"]);
    expect(run({ plugin: "Serum" })).toEqual(["Bravo"]);
  });

  it("shows under Needs you exactly the songs Home lists", () => {
    // Charlie is finished with no mixdown, Delta couldn't be read.
    expect(run({ needsYou: true })).toEqual(["Charlie", "Delta"]);
    expect(all.filter((p) => needsYou(p, space.songs[p.path]?.status)).map((p) => p.name)).toEqual(["Charlie", "Delta"]);
  });

  it("can leave one filter out, for the stage meters", () => {
    expect(run({ stage: "prep", tag: "dark" }, [], "stage")).toEqual(["Alpha", "Bravo"]);
  });
});

describe("counts", () => {
  it("counts songs per stage", () => {
    const counts = stageCounts(all, space);
    expect(counts.get("creation")).toBe(1);
    expect(counts.get("unsorted")).toBe(1);
    expect(counts.get("promotion")).toBeUndefined();
  });

  it("lists tags, the most used first", () => {
    expect(tagCounts(all, space)).toEqual([
      ["dark", 2],
      ["808", 1],
    ]);
  });

  it("lights one segment per song until a stage overflows the meter", () => {
    expect(meterLit(0, 9)).toBe(0);
    expect(meterLit(3, 9)).toBe(3);
    expect(meterLit(9, 9)).toBe(9);
    expect(meterLit(1, 40)).toBe(1);
    expect(meterLit(20, 40)).toBe(5);
    expect(meterLit(40, 40)).toBe(10);
  });
});

describe("launch kit cell", () => {
  it("is empty before Prep unless a kit was started", () => {
    expect(kitCell(a, { status: "creation" }, [])).toBeNull();
    expect(kitCell(a, { status: "creation", launchKit: { edits: { title: "A" } } }, [])).toBe("needsYou");
  });

  it("says not started, needs you, ready, exported", () => {
    expect(kitCell(b, { status: "prep" }, [])).toBe("notStarted");
    expect(kitCell(b, { status: "prep", launchKit: {} }, [])).toBe("notStarted");
    expect(kitCell(b, { status: "prep", launchKit: { edits: { title: "B" } } }, [])).toBe("needsYou");
    expect(kitCell(b, { status: "prep", launchKit: { acceptedAtMs: 1 } }, [])).toBe("ready");
    expect(kitCell(b, { status: "prep", launchKit: { acceptedAtMs: 1, exported: { atMs: 2, fingerprint: "x", folder: "B" } } }, [])).toBe("exported");
  });
});
