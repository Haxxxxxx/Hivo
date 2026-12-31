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
  cleanup: ["leftovers", "issues", "duplicates"],
  settings: ["settings"],
};

/** The destination a screen belongs to. */
export function sectionOf(view: View): SectionId {
  for (const id of Object.keys(SECTION_VIEWS) as SectionId[]) {
    if (SECTION_VIEWS[id].includes(view)) return id;
  }
  return "home";
}

/** Screens that are never a tab above the page: a page reached from inside
 * a destination (one song), or a view picked by a switch or tabs on the page
 * itself (Releases by date, the three Cleanup tabs, the four crew pages). */
const DETAIL: View[] = ["song", "calendar", "leftovers", "issues", "duplicates", "crewBoard", "crewReleases", "crewMembers", "crewSettings"];

/** The crew's members and settings pages are the owner's. */
const OWNER_ONLY: View[] = ["crewMembers", "crewSettings"];

/** The tabs to show above a screen: its destination's screens, or none when
 * the destination has only one or draws its own. */
export function tabsFor(view: View): View[] {
  const views = SECTION_VIEWS[sectionOf(view)].filter((v) => !DETAIL.includes(v));
  return views.length > 1 ? views : [];
}

/** The crew pages' own tabs (under the page header): Members and Crew
 * settings only for the owner, plus the one a member is standing on. */
export function crewTabs(view: View, crewOwner: boolean): View[] {
  return SECTION_VIEWS.crew.filter((v) => crewOwner || !OWNER_ONLY.includes(v) || v === view);
}
