import { useAppStore } from "../../store/useAppStore";
import { usePipelineView } from "../../store/usePipelineView";
import { STALLED_DAYS } from "../../lib/crew";
import { canRenderInApp } from "../../lib/daws";
import { errorText } from "../../lib/errors";
import type { HomeTask } from "../../lib/home";
import type { ProjectInfo } from "../../types";
import { StatusDot, btnSm } from "../../ui";
import { dict, plural, tr } from "../../i18n";

// The rows of "Needs you" on Home and "What's blocking this release" on a
// release page: a figure, what it counts, and the one thing to do about it.

const T = dict(
  {
    kitsDetail: (started: number, rest: number) => `${started} in progress, ${rest} not started`,
    inSongs: (names: string, n: number) => `${names}, ${n} song${plural(n, "", "s")}`,
    andMore: (names: string, n: number) => `${names}, and ${n} more`,
    render: (n: number): string => (n === 1 ? "Render it" : n === 2 ? "Render both" : `Render all ${n}`),
    renderAgain: (n: number): string => (n === 1 ? "Render it again" : n === 2 ? "Render both again" : `Render all ${n} again`),
    renderSome: (k: number, n: number) => `Render ${k} of ${n}`,
    renderFlOnly: "Rendering from the app works with FL Studio projects.",
    renderStarted: "Rendering: see the panel at the bottom.",
    openKits: "Open kits",
    openInbox: "Open inbox",
    showSongs: "Show songs",
  },
  {
    kitsDetail: (started: number, rest: number) => `${started} en cours, ${rest} pas commencé${plural(rest, "", "s")}`,
    inSongs: (names: string, n: number) => `${names}, ${n} son${plural(n, "", "s")}`,
    andMore: (names: string, n: number) => `${names}, et ${n} de plus`,
    render: (n: number): string => (n === 1 ? "Faire le rendu" : n === 2 ? "Rendre les deux" : `Rendre les ${n}`),
    renderAgain: (n: number): string => (n === 1 ? "Refaire le rendu" : n === 2 ? "Refaire les deux" : `Refaire les ${n}`),
    renderSome: (k: number, n: number) => `Rendre ${k} sur ${n}`,
    renderFlOnly: "Le rendu depuis l'app marche avec les projets FL Studio.",
    renderStarted: "Rendu en cours : regarde le panneau en bas.",
    openKits: "Ouvrir les kits",
    openInbox: "Ouvrir la boîte",
    showSongs: "Voir les sons",
  },
);

/** What each row of "Needs you" says after its figure. */
const TASK = dict<Record<HomeTask["kind"], (n: number) => string>>(
  {
    "no-mixdown": (n: number) => plural(n, "track has no mixdown", "tracks have no mixdown"),
    "stale-mixdown": (n: number) => plural(n, "mixdown is older than its project", "mixdowns are older than their project"),
    kits: (n: number) => plural(n, "launch kit is not accepted", "launch kits are not accepted"),
    inbox: (n: number) => plural(n, "phone capture to file", "phone captures to file"),
    render: (n: number) => plural(n, "mixdown to render", "mixdowns to render"),
    plugins: (n: number) => plural(n, "plugin isn't installed here", "plugins aren't installed here"),
    samples: (n: number) => plural(n, "sample is missing", "samples are missing"),
    unreadable: (n: number) => plural(n, "project couldn't be read", "projects couldn't be read"),
    stalled: (n: number) => `${plural(n, "song", "songs")} not saved in ${Math.round(STALLED_DAYS / 7)} weeks`,
  },
  {
    "no-mixdown": (n: number) => plural(n, "morceau n'a pas de mixdown", "morceaux n'ont pas de mixdown"),
    "stale-mixdown": (n: number) => plural(n, "mixdown est plus vieux que son projet", "mixdowns sont plus vieux que leur projet"),
    kits: (n: number) => plural(n, "launch kit n'est pas accepté", "launch kits ne sont pas acceptés"),
    inbox: (n: number) => plural(n, "capture du téléphone à classer", "captures du téléphone à classer"),
    render: (n: number) => plural(n, "mixdown à rendre", "mixdowns à rendre"),
    plugins: (n: number) => plural(n, "plugin n'est pas installé ici", "plugins ne sont pas installés ici"),
    samples: (n: number) => plural(n, "sample est manquant", "samples sont manquants"),
    unreadable: (n: number) => plural(n, "projet est illisible", "projets sont illisibles"),
    stalled: (n: number) => `${plural(n, "son pas enregistré", "sons pas enregistrés")} depuis ${Math.round(STALLED_DAYS / 7)} semaines`,
  },
);

const NAMES_SHOWN = 4;

/** What a row says after its figure. */
export function taskText(task: HomeTask): string {
  return tr(TASK)[task.kind](task.count);
}

/** Open Songs as a table, with only the filter `set` puts on. */
export function showSongs(set: () => void) {
  const app = useAppStore.getState();
  app.resetLibraryFilters();
  set();
  usePipelineView.getState().setView("mine", "table");
  app.setView("library");
}

export function TaskRows({ tasks, onMessage, className = "" }: { tasks: HomeTask[]; onMessage: (m: { error: boolean; text: string } | null) => void; className?: string }) {
  const demoMode = useAppStore((s) => s.demoMode);
  const rendering = useAppStore((s) => s.rendering);
  const t = tr(T);
  const app = () => useAppStore.getState();

  const render = (list: ProjectInfo[]) => {
    onMessage(null);
    app()
      .startRender(list.filter(canRenderInApp).map((p) => p.path))
      .then(() => onMessage({ error: false, text: t.renderStarted }))
      .catch((e) => onMessage({ error: true, text: errorText(e) }));
  };
  const names = (list: ProjectInfo[]) => {
    const shown = list.slice(0, NAMES_SHOWN).map((p) => p.name).join(", ");
    return list.length > NAMES_SHOWN ? t.andMore(shown, list.length - NAMES_SHOWN) : shown;
  };

  return (
    <ul className={className}>
      {tasks.map((task) => {
        const renderable = task.songs.filter(canRenderInApp);
        const renderOff = demoMode || rendering || renderable.length === 0;
        // Only FL Studio projects render from the app: say how many will.
        const partly = renderable.length > 0 && renderable.length < task.songs.length;
        const detail =
          task.kind === "kits"
            ? t.kitsDetail(task.started ?? 0, task.count - (task.started ?? 0))
            : task.kind === "plugins"
              ? t.inSongs((task.names ?? []).slice(0, NAMES_SHOWN).join(", "), task.songs.length)
              : task.kind === "inbox"
                ? null
                : names(task.songs);
        const renderKey = (again: boolean) => (
          <button onClick={() => render(task.songs)} disabled={renderOff} title={renderable.length < task.songs.length ? t.renderFlOnly : undefined} className={btnSm}>
            {partly ? t.renderSome(renderable.length, task.songs.length) : again ? t.renderAgain(task.songs.length) : t.render(task.songs.length)}
          </button>
        );
        const action =
          task.kind === "no-mixdown" || task.kind === "render" ? (
            renderKey(false)
          ) : task.kind === "stale-mixdown" ? (
            renderKey(true)
          ) : task.kind === "kits" ? (
            <button onClick={() => app().openLaunchKit(task.songs.length === 1 ? task.songs[0].path : null)} className={btnSm}>
              {t.openKits}
            </button>
          ) : task.kind === "inbox" ? (
            <button onClick={() => app().setView("inbox")} className={btnSm}>
              {t.openInbox}
            </button>
          ) : (
            <button
              onClick={() =>
                task.kind === "plugins" && task.names?.length === 1
                  ? showSongs(() => app().setPluginFilter(task.names![0]))
                  : task.kind === "stalled"
                    ? showSongs(() => useAppStore.setState({ sortKey: "modified", sortDir: "asc" }))
                    : showSongs(() => app().setProblemsOnly(true))
              }
              className={btnSm}
            >
              {t.showSongs}
            </button>
          );
        return (
          <li key={task.kind} className="flex items-center gap-3.5 border-b border-rule px-4 py-3 last:border-b-0">
            <StatusDot color="var(--color-warn)" glow={false} />
            <span className="w-7 shrink-0 font-mono text-xl text-cream">{task.count}</span>
            <div className="min-w-0 flex-1">
              <div className="text-cream">{taskText(task)}</div>
              {detail && <div className="truncate text-[13px] leading-[18px] text-engrave">{detail}</div>}
            </div>
            {action}
          </li>
        );
      })}
    </ul>
  );
}
