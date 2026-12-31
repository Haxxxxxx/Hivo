import { describe, expect, it } from "vitest";
import type { Album, Person, ProjectInfo, Workspace } from "../types";
import { hitCount, searchAll } from "./globalSearch";
import { crewTabs, sectionOf, tabsFor } from "./sections";

const song = (name: string, over: Partial<ProjectInfo> = {}) => ({ path: `/p/${name}.flp`, name, isTemplate: false, ...over }) as unknown as ProjectInfo;
const album = (title: string) => ({ id: title, title, trackPaths: [] }) as unknown as Album;
const person = (name: string, aliases: string[] = []) => ({ id: name, name, aliases }) as unknown as Person;
const ws = (over: Partial<Workspace> = {}): Workspace => ({ version: 2, songs: {}, albums: [], people: [], ...over });

describe("search from the menu", () => {
  const songs = [song("Night Run"), song("Run It Back"), song("Late Night"), song("Template", { isTemplate: true }), song("Night Old")];
  const w = ws({
    songs: { "/p/Night Old.flp": { archived: true }, "/p/Run It Back.flp": { tags: ["club"], shareTitle: "Encore" } },
    albums: [album("Night Shift"), album("Summer Tapes")],
    people: [person("Ana", ["Nightowl"]), person("Ben")],
  });

  it("finds songs, releases and people by name, whatever the case", () => {
    const hits = searchAll("NIGHT", songs, w);
    expect(hits.songs.map((s) => s.name)).toEqual(["Night Run", "Late Night"]);
    expect(hits.releases.map((a) => a.title)).toEqual(["Night Shift"]);
    expect(hits.people.map((p) => p.name)).toEqual(["Ana"]);
    expect(hitCount(hits)).toBe(4);
  });

  it("puts names that start with the query first", () => {
    expect(searchAll("run", songs, w).songs.map((s) => s.name)).toEqual(["Run It Back", "Night Run"]);
  });

  it("matches every word in any order, a tag and the shared title", () => {
    expect(searchAll("run night", songs, w).songs.map((s) => s.name)).toEqual(["Night Run"]);
    expect(searchAll("#club", songs, w).songs.map((s) => s.name)).toEqual(["Run It Back"]);
    expect(searchAll("encore", songs, w).songs.map((s) => s.name)).toEqual(["Run It Back"]);
  });

  it("leaves out templates and archived songs, and finds nothing for a blank query", () => {
    expect(searchAll("template", songs, w).songs).toEqual([]);
    expect(searchAll("old", songs, w).songs).toEqual([]);
    expect(hitCount(searchAll("   ", songs, w))).toBe(0);
  });

  it("lists at most the limit of each kind", () => {
    const many = Array.from({ length: 10 }, (_, i) => song(`Take ${i}`));
    expect(searchAll("take", many, ws(), 6).songs).toHaveLength(6);
  });
});

describe("the menu's destinations", () => {
  it("knows which destination a screen belongs to", () => {
    expect(sectionOf("song")).toBe("songs");
    expect(sectionOf("calendar")).toBe("releases");
    expect(sectionOf("duplicates")).toBe("cleanup");
    expect(sectionOf("issues")).toBe("cleanup");
    expect(sectionOf("crewMembers")).toBe("crew");
    expect(sectionOf("dashboard")).toBe("home");
  });

  it("shows tabs only where a destination has several screens", () => {
    expect(tabsFor("library")).toEqual([]);
    expect(tabsFor("song")).toEqual([]);
    expect(tabsFor("albums")).toEqual([]);
    expect(tabsFor("calendar")).toEqual([]);
    expect(tabsFor("leftovers")).toEqual([]);
    expect(tabsFor("issues")).toEqual([]);
    expect(tabsFor("digger")).toEqual([]);
    // The crew pages draw their tabs under their own header.
    expect(tabsFor("crewBoard")).toEqual([]);
    expect(tabsFor("crewSettings")).toEqual([]);
  });

  it("keeps the crew's members and settings pages for the owner", () => {
    expect(crewTabs("crewBoard", true)).toEqual(["crewBoard", "crewReleases", "crewMembers", "crewSettings"]);
    expect(crewTabs("crewBoard", false)).toEqual(["crewBoard", "crewReleases"]);
    // A member who lands on one still sees where they are.
    expect(crewTabs("crewMembers", false)).toEqual(["crewBoard", "crewReleases", "crewMembers"]);
  });
});
