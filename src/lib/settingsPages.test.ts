import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SECTION_PAGE, SETTINGS_PAGES, settingsPageOf } from "./settingsPages";

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("settings pages", () => {
  it("knows the page of every deep link the app uses", () => {
    const ids = new Set<string>();
    for (const file of sources(join(__dirname, ".."))) {
      for (const m of readFileSync(file, "utf8").matchAll(/setView\("settings",\s*"([^"]+)"\)/g)) ids.add(m[1]);
    }
    expect(ids.size).toBeGreaterThan(5);
    for (const id of ids) expect(SECTION_PAGE[id], `settings section "${id}"`).toBeDefined();
  });

  it("lands where the blocks are", () => {
    expect(settingsPageOf("ai")).toBe("integrations");
    expect(settingsPageOf("ffmpeg")).toBe("integrations");
    expect(settingsPageOf("samples")).toBe("folders");
    expect(settingsPageOf("phone-sync")).toBe("phone");
    expect(settingsPageOf("crew")).toBe("crew");
    expect(settingsPageOf("export")).toBe("export");
  });

  it("opens the first page for no section or an unknown one", () => {
    expect(settingsPageOf(null)).toBe("general");
    expect(settingsPageOf("nope")).toBe("general");
    expect(new Set(Object.values(SECTION_PAGE))).toEqual(new Set(SETTINGS_PAGES));
  });
});
