import { describe, expect, it } from "vitest";
import type { Album, ProjectInfo, Workspace } from "../types";
import { canWait, countdownDigits, homeReleases, latestSong, librarySummary, releaseBlockers } from "./home";

const TODAY = new Date(2026, 11, 4, 15);
const NOW = TODAY.getTime();
const DAY = 24 * 60 * 60 * 1000;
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
const album = (id: string, trackPaths: string[], releaseDate: string | null, createdAtMs = 0): Album => ({ id, title: id, kind: "album", color: "#fff", releaseDate, notes: "", trackPaths, createdAtMs });
const ws = (songs: Workspace["songs"], albums: Album[] = []): Workspace => ({ version: 2, songs, albums, people: [] });

const fresh = song("Fresh");
const bare = song("Bare", { renders: [] });
const stale = song("Stale", { renders: [{ path: "/p/Stale/Stale.wav", sizeBytes: 1, modifiedAtMs: NOW - DAY }] as ProjectInfo["renders"] });
const old = song("Old", { modifiedAtMs: NOW - 40 * DAY, renders: [] });
const broken = song("Broken", {
  readError: "bad header",
  plugins: [{ name: "Tuner", vendor: null, installed: false }] as ProjectInfo["plugins"],
  samples: [
    { path: "a.wav", status: "missing" },
    { path: "b.wav", status: "missing" },
  ] as ProjectInfo["samples"],
});
const all = [fresh, bare, stale, old, broken];

describe("home", () => {
  it("lists the releases still to come: dated soonest first, then undated, never past ones", () => {
    const space = ws({}, [album("undated", [], null, 2), album("later", [], "2027-03-01"), album("out", [], "2026-11-01"), album("soon", [], "2026-12-14"), album("today", [], "2026-12-04"), album("older-undated", [], null, 1)]);
    expect(homeReleases(all, space, TODAY, 10).map((r) => r.album.id)).toEqual(["today", "soon", "later", "older-undated", "undated"]);
    expect(homeReleases(all, space, TODAY).map((r) => r.album.id)).toEqual(["today", "soon", "later"]);
    expect(homeReleases(all, space, TODAY)[1].daysAway).toBe(10);
  });

  it("counts a release's finished tracks and skips tracks that are gone", () => {
    const space = ws({ [fresh.path]: { status: "prep" }, [bare.path]: { status: "creation" } }, [album("night", [fresh.path, bare.path, "/gone.flp"], "2026-12-24")]);
    const [night] = homeReleases(all, space, TODAY);
    expect(night.tracks.map((t) => t.name)).toEqual(["Fresh", "Bare"]);
    expect(night.finished).toBe(1);
    expect(night.kitsAccepted).toBe(0);
  });

  it("says what blocks a release", () => {
    const space = ws({ [stale.path]: { launchKit: {} } } as Workspace["songs"], [album("night", [fresh.path, bare.path, stale.path], "2026-12-24")]);
    const [night] = homeReleases(all, space, TODAY);
    const tasks = releaseBlockers(night, space);
    expect(tasks.map((t) => [t.kind, t.count])).toEqual([
      ["no-mixdown", 1],
      ["stale-mixdown", 1],
      ["kits", 3],
    ]);
    expect(tasks[2].started).toBe(1);
  });

  it("puts the rest in what can wait, without repeating a blocking song", () => {
    const space = ws({ [bare.path]: { status: "prep" }, [stale.path]: { status: "creation" } });
    const kinds = (blocking?: Set<string>) => Object.fromEntries(canWait(all, space, { blocking, inboxNew: 2, now: NOW }).map((t) => [t.kind, t.count]));
    expect(kinds()).toEqual({ inbox: 2, render: 2, plugins: 1, samples: 2, unreadable: 1, stalled: 1 });
    expect(kinds(new Set([bare.path])).render).toBe(1);
    expect(canWait([fresh], space, { now: NOW })).toEqual([]);
  });

  it("finds the latest song and sums the library up", () => {
    expect(latestSong([old, fresh])?.name).toBe("Fresh");
    expect(latestSong([])).toBeNull();
    const space = ws({ [fresh.path]: { status: "prep" }, [bare.path]: { status: "creation" } });
    expect(librarySummary(all, space)).toEqual({ total: 5, inProgress: 1, finished: 1, unsorted: 3, cleanPercent: 80 });
    expect(librarySummary([], space).cleanPercent).toBeNull();
  });

  it("keeps the countdown three digits wide", () => {
    expect(countdownDigits(60)).toEqual(["0", "6", "0"]);
    expect(countdownDigits(0)).toEqual(["0", "0", "0"]);
    expect(countdownDigits(1234)).toEqual(["1", "2", "3", "4"]);
  });
});
