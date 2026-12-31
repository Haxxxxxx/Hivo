import { describe, expect, it } from "vitest";
import type { ProjectInfo } from "../types";
import { wontOpen } from "./wontOpen";

const song = (name: string, over: Partial<ProjectInfo> = {}): ProjectInfo =>
  ({ path: `/p/${name}/${name}.flp`, name, folder: `/p/${name}`, modifiedAtMs: 1, backups: [], renders: [], plugins: [], samples: [], trackNames: [], ...over }) as unknown as ProjectInfo;
const plugin = (name: string, installed: boolean | null) => ({ name, vendor: null, installed });
const sample = (status: string) => ({ path: "/s/kick.wav", status });

describe("songs that won't open", () => {
  it("lists only songs with a problem, the worst reason first, then by name", () => {
    const rows = wontOpen(
      [
        song("Fine", { plugins: [plugin("Synth", true), plugin("Native", null)], samples: [sample("ok"), sample("relocated")] as never }),
        song("Zed", { samples: [sample("missing"), sample("missing")] as never }),
        song("Beta", { plugins: [plugin("Tuner", false), plugin("Tuner", false), plugin("Verb", false)], samples: [sample("missing")] as never }),
        song("Alpha", { plugins: [plugin("Tuner", false)] }),
        song("Broken", { readError: "bad header", plugins: [plugin("Tuner", false)] }),
      ],
      {},
    );
    expect(rows.map((r) => [r.project.name, r.reason])).toEqual([
      ["Broken", "unreadable"],
      ["Alpha", "plugins"],
      ["Beta", "plugins"],
      ["Zed", "samples"],
    ]);
    expect(rows[2].plugins).toEqual(["Tuner", "Verb"]);
    expect(rows[2].samples).toBe(1);
    expect(rows[3].samples).toBe(2);
  });

  it("leaves out templates and archived songs", () => {
    const tpl = song("Tpl", { isTemplate: true, readError: "x" });
    const old = song("Old", { readError: "x" });
    expect(wontOpen([tpl, old], { [old.path]: { archived: true } })).toEqual([]);
  });
});
