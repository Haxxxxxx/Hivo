import { describe, expect, it } from "vitest";
import type { Album, ProjectInfo } from "../types";
import { buildKit } from "./launchKit";
import { canShareAnswer, releaseOwned, stepAfter, stepFields, STEP_FIELDS } from "./kitSteps";

const song = { path: "/p/One/One.flp", name: "One", folder: "/p/One", modifiedAtMs: 1, backups: [], renders: [], plugins: [], samples: [], trackNames: [] } as unknown as ProjectInfo;
const album = (over: Partial<Album> = {}): Album => ({ id: "a", title: "Night Shift", kind: "album", color: "#fff", releaseDate: null, notes: "", trackPaths: [song.path], createdAtMs: 0, ...over });
const kit = (edits = {}, albums: Album[] = []) => buildKit({ project: song, meta: { launchKit: { edits } }, people: [], albums, analysis: null, today: new Date(2026, 11, 4), captionLanguage: "en" });

describe("kit steps", () => {
  it("puts every form field on exactly one step", () => {
    const all = [...STEP_FIELDS.metadata, ...STEP_FIELDS.distribution];
    expect(new Set(all).size).toBe(all.length);
    expect(STEP_FIELDS.distribution[0]).toBe("releaseDate");
  });

  it("counts the fields that still need an answer, and stops once answered", () => {
    const before = stepFields(kit(), "metadata");
    expect(before.fields.map((f) => f.id)).toEqual(STEP_FIELDS.metadata);
    expect(before.missing).toBeGreaterThan(0);
    const names = before.fields.filter((f) => f.source === "missing").map((f) => f.id);
    const answered = stepFields(kit(Object.fromEntries(names.map((id) => [id, id === "explicit" ? "No" : "x"]))), "metadata");
    expect(answered.missing).toBeLessThan(before.missing);
  });

  it("knows which values belong to the release", () => {
    expect(releaseOwned("releaseTitle", undefined, {})).toBe(false);
    expect(releaseOwned("releaseTitle", album(), {})).toBe(true);
    expect(releaseOwned("releaseDate", album(), {})).toBe(false);
    expect(releaseOwned("releaseDate", album({ releaseDate: "2027-02-05" }), {})).toBe(true);
    expect(releaseOwned("label", album({ label: " " }), {})).toBe(false);
    expect(releaseOwned("label", album({ label: "Kadence" }), {})).toBe(true);
    // Typed in this kit: the kit's own from then on.
    expect(releaseOwned("label", album({ label: "Kadence" }), { label: "Mine" })).toBe(false);
    expect(releaseOwned("isrc", album(), {})).toBe(false);
  });

  it("only offers to copy answers that fit every track", () => {
    const fields = kit({ producers: "Milo", title: "One" });
    const get = (id: string) => fields.find((f) => f.id === id)!;
    expect(canShareAnswer(get("producers"))).toBe(true);
    expect(canShareAnswer(get("title"))).toBe(false);
    expect(canShareAnswer({ ...get("producers"), value: " " })).toBe(false);
  });

  it("walks the steps in order", () => {
    expect(stepAfter("metadata")).toBe("distribution");
    expect(stepAfter("export")).toBeNull();
    expect(stepAfter("metadata", -1)).toBeNull();
    expect(stepAfter("captions", -1)).toBe("cover");
  });
});
