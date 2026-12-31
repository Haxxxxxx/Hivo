// Settings is six pages. Other screens send the user to one block of one
// page (`setView` to "settings" with the block's id): this says which page holds it.

export const SETTINGS_PAGES = ["general", "folders", "integrations", "phone", "crew", "export"] as const;
export type SettingsPageId = (typeof SETTINGS_PAGES)[number];

/** Every anchored block, and the page it is on. */
export const SECTION_PAGE: Record<string, SettingsPageId> = {
  updates: "general",
  "sample-data": "general",
  folders: "folders",
  samples: "folders",
  plugins: "folders",
  beats: "folders",
  detect: "folders",
  ai: "integrations",
  ffmpeg: "integrations",
  cover: "integrations",
  youtube: "integrations",
  spotify: "integrations",
  digger: "integrations",
  "converter-link": "integrations",
  "phone-sync": "phone",
  crew: "crew",
  fl: "export",
  export: "export",
  "test-render": "export",
};

/** The page a deep link opens; an unknown id opens the first page. */
export function settingsPageOf(section: string | null | undefined): SettingsPageId {
  return (section && SECTION_PAGE[section]) || "general";
}
