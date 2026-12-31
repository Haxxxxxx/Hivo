// The menu's destinations. A destination can hold several screens (Releases
// is the list and the dates), which show as tabs at the top of the page.
// Pure: the menu and the tab bar both read this.
import type { View } from "../store/useAppStore";

export type SectionId = "home" | "songs" | "releases" | "launch" | "crew" | "inbox" | "digger" | "people" | "insights" | "cleanup" | "settings";

/** The screens of each destination; the first is where the menu entry goes. */
export const SECTION_VIEWS: Record<SectionId, View[]> = {
  home: ["dashboard"],
  songs: ["library", "song"],
  releases: ["albums", "calendar"],
  launch: ["launch"],
  crew: ["crewBoard", "crewReleases", "crewMembers", "crewSettings"],
  inbox: ["inbox"],
  digger: ["digger"],
  people: ["people"],
  insights: ["insights"],
  cleanup: ["leftovers", "duplicates"],
  settings: ["settings"],
};

/** The destination a screen belongs to. */
export function sectionOf(view: View): SectionId {
  for (const id of Object.keys(SECTION_VIEWS) as SectionId[]) {
    if (SECTION_VIEWS[id].includes(view)) return id;
  }
  return "home";
}

/** Screens that are never a tab: a page reached from inside a destination
 * (one song), or a view picked by a switch on the page (Releases by date). */
const DETAIL: View[] = ["song", "calendar"];

/** The crew's members and settings pages are the owner's. */
const OWNER_ONLY: View[] = ["crewMembers", "crewSettings"];

/** The tabs to show above a screen: its destination's screens, or none when
 * the destination has only one. */
export function tabsFor(view: View, crewOwner: boolean): View[] {
  const views = SECTION_VIEWS[sectionOf(view)].filter((v) => !DETAIL.includes(v) && (crewOwner || !OWNER_ONLY.includes(v) || v === view));
  return views.length > 1 ? views : [];
}
