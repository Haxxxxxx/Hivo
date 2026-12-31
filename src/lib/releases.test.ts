import { describe, expect, it } from "vitest";
import type { Album, ProjectInfo } from "../types";
import { buildKit } from "./launchKit";
import { addDays, captionSections, releaseInitials, runSheet } from "./releases";

const album = (over: Partial<Album> = {}): Album => ({ id: "a", title: "Night Shift", kind: "album", color: "#fff", releaseDate: "2027-02-05", notes: "", trackPaths: [], createdAtMs: 0, ...over });
const song = { path: "/p/One/One.flp", name: "One", folder: "/p/One", modifiedAtMs: 1, backups: [], renders: [], plugins: [], samples: [], trackNames: [] } as unknown as ProjectInfo;
const kit = (albums: Album[], edits = {}) => Object.fromEntries(buildKit({ project: song, meta: { launchKit: { edits } }, people: [], albums, analysis: null, today: new Date(2026, 11, 4), captionLanguage: "en" }).map((f) => [f.id, f]));

describe("releases", () => {
  it("moves a date by days, across months and years", () => {
    expect(addDays("2027-02-05", -14)).toBe("2027-01-22");
    expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
    expect(addDays("2027-02-30", 1)).toBeNull();
    expect(addDays("soon", 1)).toBeNull();
  });

  it("suggests the run sheet's dates from the release date", () => {
    expect(runSheet(album()).map((p) => [p.id, p.date, p.picked])).toEqual([
      ["announce", "2027-01-22", false],
      ["teaser", "2027-02-01", false],
      ["releaseDay", "2027-02-05", false],
      ["followUp", "2027-02-12", false],
    ]);
  });

  it("keeps a picked date and a tick, and has no date to suggest without a release date", () => {
    const sheet = runSheet(album({ releaseDate: null, runSheet: { dates: { teaser: "2027-03-01", announce: "nope" }, posted: { teaser: 5 } } }));
    expect(sheet.map((p) => p.date)).toEqual([null, "2027-03-01", null, null]);
    expect(sheet[1]).toMatchObject({ picked: true, postedAtMs: 5 });
    expect(sheet[0].picked).toBe(false);
  });

  it("cuts the kit's captions into its three posts, in either language", () => {
    const en = captionSections(kit([]).captions.value);
    expect(en.announce).toContain('"One"');
    expect(en.teaser).toContain("not ready");
    expect(en.releaseDay).toContain("out now");
    expect(en.announce).not.toContain("TEASER");
    const fr = captionSections("ANNONCE\nA\n\nJOUR DE SORTIE\nC\nc2");
    expect(fr).toEqual({ announce: "A", teaser: "", releaseDay: "C\nc2" });
    expect(captionSections("just a line")).toEqual({ announce: "", teaser: "", releaseDay: "" });
  });

  it("gives every kit the release's label and ℗ line, unless the kit has its own", () => {
    const on = [album({ trackPaths: [song.path], label: "Kadence", copyright: "℗ 2027 Kadence Records" })];
    expect(kit(on).label.value).toBe("Kadence");
    expect(kit(on).copyright.value).toBe("℗ 2027 Kadence Records");
    expect(kit(on, { label: "Mine" }).label.value).toBe("Mine");
    // A label alone still derives the line, with the release's year.
    expect(kit([album({ trackPaths: [song.path], label: "Kadence" })]).copyright.value).toBe("℗ 2027 Kadence");
    expect(kit([album({ trackPaths: [], label: "Kadence" })]).label.value).not.toBe("Kadence");
  });

  it("makes cover initials", () => {
    expect(releaseInitials("Night Shift")).toBe("NS");
    expect(releaseInitials("  summer tapes vol 2 ")).toBe("ST");
    expect(releaseInitials("")).toBe("");
  });
});
