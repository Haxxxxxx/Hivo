import { type View, useAppStore } from "../store/useAppStore";
import { useCrewStore, useInCrew } from "../store/useCrewStore";
import { StatusDot, Tabs } from "../ui";
import { LeaveCrewButton } from "./CrewPanel";
import { useIsCrewOwner } from "./CrewViews";
import { sectionOf, tabsFor } from "../lib/sections";
import { dict, tr } from "../i18n";

const T = dict(
  {
    library: "Library",
    pipeline: "Pipeline",
    albums: "All releases",
    calendar: "By date",
    leftovers: "Leftovers",
    duplicates: "Duplicates",
    crewBoard: "Songs",
    crewReleases: "Releases",
    crewMembers: "Members",
    crewSettings: "Settings",
    songs: "Songs",
    releases: "Releases",
    cleanup: "Cleanup",
    crew: "Crew",
    activeCrew: "Active crew",
    syncProblem: "Sync problem",
    synced: "Synced",
    notSynced: "Not synced yet",
  },
  {
    library: "Bibliothèque",
    pipeline: "Pipeline",
    albums: "Toutes les sorties",
    calendar: "Par date",
    leftovers: "Restes",
    duplicates: "Doublons",
    crewBoard: "Sons",
    crewReleases: "Sorties",
    crewMembers: "Membres",
    crewSettings: "Réglages",
    songs: "Sons",
    releases: "Sorties",
    cleanup: "Nettoyage",
    crew: "Crew",
    activeCrew: "Crew actif",
    syncProblem: "Problème de synchro",
    synced: "Synchronisé",
    notSynced: "Pas encore synchronisé",
  },
);

type TabView = "library" | "pipeline" | "albums" | "calendar" | "leftovers" | "duplicates" | "crewBoard" | "crewReleases" | "crewMembers" | "crewSettings";

/** The screens of the destination you are in, as tabs above the page. A
 * destination with one screen has none. The crew's tabs also carry which
 * crew this is, whether it is in sync, and the way out for a member. */
export function SectionTabs() {
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  const openAlbum = useAppStore((s) => s.openAlbum);
  const owner = useIsCrewOwner();
  const inCrew = useInCrew();
  const t = tr(T);
  const section = sectionOf(view);
  const views = tabsFor(view, owner) as TabView[];
  if (views.length === 0 || (section === "crew" && !inCrew)) return null;
  const label = section === "songs" ? t.songs : section === "releases" ? t.releases : section === "cleanup" ? t.cleanup : t.crew;
  const go = (id: View) => (id === "albums" ? openAlbum(null) : setView(id));

  return (
    <div className="flex shrink-0 flex-wrap items-end justify-between gap-x-6 gap-y-2 px-6 pt-5">
      <div className="min-w-0 flex-1">
        <Tabs label={label} value={view as TabView} onChange={go} tabs={views.map((id) => ({ id, label: t[id] }))} />
      </div>
      {section === "crew" && <CrewBadge owner={owner} />}
    </div>
  );
}

function CrewBadge({ owner }: { owner: boolean }) {
  const crews = useCrewStore((s) => s.crews);
  const activeCrewId = useCrewStore((s) => s.activeCrewId);
  const selectCrew = useCrewStore((s) => s.selectCrew);
  const sync = useCrewStore((s) => s.sync.kind);
  const t = tr(T);
  const active = crews.find((c) => c.id === activeCrewId);
  if (!active) return null;
  const light = sync === "error" ? "var(--color-missing)" : sync === "synced" ? "var(--color-ok)" : "var(--color-engrave)";
  const state = sync === "error" ? t.syncProblem : sync === "synced" ? t.synced : t.notSynced;
  return (
    <div className="flex min-h-10 items-center gap-3 text-[13px] text-body">
      {crews.length > 1 ? (
        <select
          value={active.id}
          onChange={(e) => void selectCrew(e.target.value)}
          aria-label={t.activeCrew}
          className="max-w-[200px] truncate rounded border border-rule-strong bg-well px-2 py-1.5 text-[13px] text-cream"
        >
          {crews.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      ) : (
        <span className="max-w-[200px] truncate font-medium text-cream">{active.name}</span>
      )}
      <span className="inline-flex items-center gap-1.5">
        <StatusDot color={light} size={7} />
        {state}
      </span>
      {!owner && <LeaveCrewButton className="text-engrave underline underline-offset-2 hover:text-cream" />}
    </div>
  );
}
