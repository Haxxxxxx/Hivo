import { useMemo, useRef, useState } from "react";
import { Plus, Search } from "lucide-react";
import { getVersion } from "@tauri-apps/api/app";
import { isTauri } from "@tauri-apps/api/core";
import { type View, useAppStore } from "../store/useAppStore";
import { useDigger } from "../store/useDigger";
import { useInboxNewCount } from "../store/usePhoneInbox";
import { btn, engrave, StatusDot, Wordmark } from "../ui";
import { useCrewStore, useInCrew } from "../store/useCrewStore";
import { currentLang, dict, tr } from "../i18n";
import { FEEDBACK_EMAIL, feedbackMailto, osFromUserAgent } from "../lib/feedback";
import { hitCount, searchAll } from "../lib/globalSearch";
import { type SectionId, SECTION_VIEWS, sectionOf } from "../lib/sections";
import { supabase } from "../lib/supabase";
import { openExternal } from "../lib/tauri";

const T = dict(
  {
    main: "Main",
    more: "More",
    app: "App",
    home: "Home",
    songs: "Songs",
    releases: "Releases",
    crew: "Crew",
    inbox: "Inbox",
    people: "People",
    insights: "Insights",
    cleanup: "Cleanup",
    settings: "Settings",
    feedback: "Feedback",
    sampleData: "Sample data",
    newSong: "New song",
    digReady: "New dig results",
    search: "Search",
    searchLabel: "Search songs, releases and people",
    results: "Search results",
    nothing: (q: string) => `Nothing found for "${q}".`,
  },
  {
    main: "Principal",
    more: "Plus",
    app: "Appli",
    home: "Accueil",
    songs: "Sons",
    releases: "Sorties",
    crew: "Crew",
    inbox: "Réception",
    people: "Personnes",
    insights: "Chiffres",
    cleanup: "Nettoyage",
    settings: "Réglages",
    feedback: "Ton avis",
    sampleData: "Données d'exemple",
    newSong: "Nouveau son",
    digReady: "Nouveaux résultats de fouille",
    search: "Rechercher",
    searchLabel: "Rechercher des sons, des sorties et des personnes",
    results: "Résultats de la recherche",
    nothing: (q: string) => `Rien trouvé pour «\u202f${q}\u202f».`,
  },
);

/** The menu: where you are in caps, the rest of the app under it. */
export function Sidebar() {
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  const openAlbum = useAppStore((s) => s.openAlbum);
  const openPerson = useAppStore((s) => s.openPerson);
  const songCount = useAppStore((s) => s.projects.filter((p) => !p.isTemplate).length);
  const releaseCount = useAppStore((s) => s.workspace.albums.length);
  const demoMode = useAppStore((s) => s.demoMode);
  const openNewProject = useAppStore((s) => s.openNewProject);
  const openFeedback = useAppStore((s) => s.openFeedback);
  const inCrew = useInCrew();
  const crewEnabled = useCrewStore((s) => s.enabled);
  // A dig finished while another view was open: "needs you" on the entry.
  const digUnseen = useDigger((s) => s.unseen);
  const inboxNew = useInboxNewCount();
  const t = tr(T);
  const here = sectionOf(view);

  // The in-app form (FeedbackModal) when this build has a backend; else the
  // mail app with the version, OS and current view filled in
  // (src/lib/feedback.ts). Hidden when neither was set at build time.
  const feedbackAvailable = !!supabase || !!FEEDBACK_EMAIL;
  const sendFeedback = async () => {
    if (supabase) return openFeedback();
    if (!FEEDBACK_EMAIL) return;
    const version = isTauri() ? await getVersion().catch(() => "dev") : "dev";
    const url = feedbackMailto(FEEDBACK_EMAIL, { version, os: osFromUserAgent(navigator.userAgent), view, lang: currentLang() });
    await openExternal(url).catch(() => window.open(url, "_blank"));
  };

  const go = (id: SectionId) => {
    if (id === "releases") return openAlbum(null);
    if (id === "people") return openPerson(null);
    // No crew yet: the way in is in Settings.
    if (id === "crew" && !inCrew) return setView("settings", "crew");
    setView(SECTION_VIEWS[id][0]);
  };

  // Nothing is hidden or gated: guardrail 5 keeps the Launch Kit in the main
  // menu for everyone, solo or crew. Crew shows when there is a crew, or a
  // crew server to join one on (never on sample data: nothing is shared).
  const main: { id: SectionId; label: string; count?: number }[] = [
    { id: "home", label: t.home },
    { id: "songs", label: t.songs, count: songCount },
    { id: "releases", label: t.releases, count: releaseCount },
    { id: "launch", label: "Launch Kit" },
    ...(inCrew || (crewEnabled && !demoMode) ? [{ id: "crew" as const, label: t.crew }] : []),
  ];
  const more: { id: SectionId; label: string; count?: number; dot?: boolean }[] = [
    { id: "inbox", label: t.inbox, count: inboxNew },
    { id: "digger", label: "Digger", dot: digUnseen },
    { id: "people", label: t.people },
    { id: "insights", label: t.insights },
    { id: "cleanup", label: t.cleanup },
  ];

  const quiet = (on: boolean) =>
    `flex min-h-9 w-full items-center gap-2 text-left text-sm ${on ? "font-medium text-cream" : "text-body hover:text-cream"}`;

  return (
    // The one scrolling region: on a short window the menu is taller than the
    // window. `overflow-x-hidden` is not redundant: `overflow-y: auto` with
    // the other axis visible promotes overflow-x to auto too.
    <aside className="flex w-[220px] shrink-0 flex-col gap-6 overflow-y-auto overflow-x-hidden pb-5 pl-8 pr-4 pt-8">
      <div className="flex flex-col items-start gap-3">
        <Wordmark size={28} />
        {demoMode && (
          <span className="inline-flex items-center gap-2 rounded-[3px] border border-rule-strong px-2.5 py-1 text-[13px] text-cream">
            <StatusDot color="var(--color-warn)" size={7} />
            {t.sampleData}
          </span>
        )}
      </div>

      <GlobalSearch />

      <nav aria-label={t.main} className="flex flex-col items-start">
        {main.map((item) => {
          const on = here === item.id;
          return (
            <button
              key={item.id}
              onClick={() => go(item.id)}
              aria-current={on ? "page" : undefined}
              className={`flex h-10 items-baseline gap-2.5 text-left font-display text-[30px] font-semibold uppercase leading-10 transition-colors ${
                on ? "text-cream" : "text-engrave hover:text-cream"
              }`}
            >
              {item.label}
              {typeof item.count === "number" && item.count > 0 && (
                <span className="font-sans text-[13px] font-normal normal-case leading-none tabular-nums text-engrave">{item.count}</span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="flex">
        <button onClick={() => openNewProject()} className={btn}>
          <Plus size={15} /> {t.newSong}
        </button>
      </div>

      <div className="min-h-3 flex-1" />

      <nav aria-label={t.more} className="flex flex-col">
        {more.map((item) => {
          const on = here === item.id;
          return (
            <button key={item.id} onClick={() => go(item.id)} aria-current={on ? "page" : undefined} className={quiet(on)}>
              {item.label}
              {item.dot && <StatusDot color="var(--color-hot)" size={6} label={t.digReady} />}
              {typeof item.count === "number" && item.count > 0 && <span className="font-mono text-xs tabular-nums text-engrave">{item.count}</span>}
            </button>
          );
        })}
      </nav>

      <nav aria-label={t.app} className="-mt-3.5 flex flex-col border-t border-rule pt-2.5">
        <button onClick={() => go("settings")} aria-current={here === "settings" ? "page" : undefined} className={quiet(here === "settings")}>
          {t.settings}
        </button>
        {feedbackAvailable && (
          <button onClick={() => void sendFeedback()} className={quiet(false)}>
            {t.feedback}
          </button>
        )}
      </nav>
    </aside>
  );
}

/** Songs, releases and people by name, from anywhere. The list opens under
 * the field while there is something typed; arrows move, Enter opens, Escape
 * empties the field. */
function GlobalSearch() {
  const projects = useAppStore((s) => s.projects);
  const workspace = useAppStore((s) => s.workspace);
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const [focused, setFocused] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  // The list is wider than the menu, which clips what leaves it: it is placed
  // on the window, from where the field is.
  const [spot, setSpot] = useState({ left: 0, top: 0 });
  const place = () => {
    const r = box.current?.getBoundingClientRect();
    if (r) setSpot({ left: r.left, top: r.bottom + 4 });
  };
  const t = tr(T);

  const hits = useMemo(() => searchAll(query, projects, workspace), [query, projects, workspace]);
  const rows = useMemo(
    () => [
      ...hits.songs.map((s) => ({ key: `s:${s.path}`, group: "songs" as const, label: s.name, open: () => openSong(s.path) })),
      ...hits.releases.map((a) => ({ key: `r:${a.id}`, group: "releases" as const, label: a.title, open: () => useAppStore.getState().openAlbum(a.id) })),
      ...hits.people.map((p) => ({ key: `p:${p.id}`, group: "people" as const, label: p.name, open: () => useAppStore.getState().openPerson(p.id) })),
    ],
    [hits],
  );
  const typed = query.trim().length > 0;
  const open = typed && focused;
  const active = Math.min(at, Math.max(0, rows.length - 1));

  const pick = (row: (typeof rows)[number]) => {
    row.open();
    setQuery("");
    setAt(0);
    (document.activeElement as HTMLElement | null)?.blur();
  };

  return (
    <div
      ref={box}
      onFocus={() => (place(), setFocused(true))}
      onBlur={(e) => {
        if (!box.current?.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      <label className="flex h-9 items-center gap-2 rounded border border-rule px-2.5 text-engrave focus-within:border-cream">
        <Search size={14} aria-hidden className="shrink-0" />
        <input
          type="search"
          role="combobox"
          aria-label={t.searchLabel}
          aria-expanded={open}
          aria-controls="global-search-results"
          aria-activedescendant={open && rows[active] ? `gs-${active}` : undefined}
          placeholder={t.search}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setAt(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") (e.preventDefault(), setAt(rows.length ? (active + 1) % rows.length : 0));
            else if (e.key === "ArrowUp") (e.preventDefault(), setAt(rows.length ? (active - 1 + rows.length) % rows.length : 0));
            else if (e.key === "Enter" && rows[active]) (e.preventDefault(), pick(rows[active]));
            else if (e.key === "Escape" && typed) (e.preventDefault(), setQuery(""));
          }}
          className="min-w-0 flex-1 bg-transparent text-sm text-cream placeholder:text-engrave focus:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
      </label>
      {open && (
        <div
          id="global-search-results"
          role="listbox"
          aria-label={t.results}
          style={spot}
          className="fixed z-30 max-h-[60vh] w-72 overflow-y-auto rounded border border-rule-strong bg-panel p-1 shadow-plate"
        >
          {hitCount(hits) === 0 ? (
            <div role="status" className="px-2.5 py-2 text-[13px] text-engrave">
              {t.nothing(query.trim())}
            </div>
          ) : (
            rows.map((row, i) => (
              <div key={row.key}>
                {(i === 0 || rows[i - 1].group !== row.group) && <div className={`px-2.5 pb-1 pt-2 ${engrave}`}>{t[row.group]}</div>}
                <button
                  id={`gs-${i}`}
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  tabIndex={-1}
                  onMouseEnter={() => setAt(i)}
                  onClick={() => pick(row)}
                  className={`flex min-h-9 w-full items-center rounded-[3px] px-2.5 text-left text-sm ${i === active ? "bg-raised text-cream" : "text-body"}`}
                >
                  <span className="truncate">{row.label}</span>
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

/** Opens a song's panel. Settings and the Launch Kit hide that panel, so from
 * there it opens over the songs. */
function openSong(path: string) {
  const s = useAppStore.getState();
  const hidden: View[] = ["settings", "launch"];
  if (hidden.includes(s.view)) s.setView("library");
  s.openDetail(path);
}
