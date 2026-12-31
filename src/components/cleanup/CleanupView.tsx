import { useCallback, useEffect, useMemo, useState } from "react";
import { type View, useAppStore } from "../../store/useAppStore";
import * as api from "../../lib/tauri";
import { errorText } from "../../lib/errors";
import { wontOpen, type WontOpenRow } from "../../lib/wontOpen";
import { DuplicatesPanel } from "../DuplicatesView";
import { LeftoversPanel } from "../LeftoversView";
import { PageHeader, StatusDot, Tabs, btnSm } from "../../ui";
import { CLEANUP_CARD, CleanupEmpty } from "./shared";
import { dict, tr } from "../../i18n";

const T = dict(
  {
    title: "Cleanup",
    sub: "Housekeeping for your library. Nothing here is urgent.",
    tabs: "Cleanup",
    issues: "Won't open",
    leftovers: "Leftovers",
    duplicates: "Duplicates",
    issuesHint: "Songs that will not open cleanly on this computer.",
    noIssues: "Nothing to fix",
    noIssuesBody: "Every song opens cleanly on this computer: its project reads, its plugins are installed and its samples are found.",
    unreadable: (why: string) => `The project could not be read: ${why}`,
    pluginOne: (name: string) => `${name} is not installed on this computer`,
    pluginMany: (n: number, names: string) => `${n} plugins are not installed on this computer: ${names}`,
    samples: (n: number) => (n === 1 ? "A sample is missing" : `${n} samples are missing`),
    andSamples: (n: number) => (n === 1 ? ", and a sample is missing" : `, and ${n} samples are missing`),
    showSong: "Open song",
    showSongTitle: (name: string) => `Open ${name}: its plugins and samples are listed there`,
  },
  {
    title: "Nettoyage",
    sub: "Le ménage de ta bibliothèque. Rien ici n'est urgent.",
    tabs: "Nettoyage",
    issues: "Ne s'ouvrent pas",
    leftovers: "Restes",
    duplicates: "Doublons",
    issuesHint: "Les sons qui ne s'ouvriront pas proprement sur cet ordi.",
    noIssues: "Rien à réparer",
    noIssuesBody: "Chaque son s'ouvre proprement sur cet ordi : son projet se lit, ses plugins sont installés et ses samples sont trouvés.",
    unreadable: (why: string) => `Le projet n'a pas pu être lu : ${why}`,
    pluginOne: (name: string) => `${name} n'est pas installé sur cet ordi`,
    pluginMany: (n: number, names: string) => `${n} plugins ne sont pas installés sur cet ordi : ${names}`,
    samples: (n: number) => (n === 1 ? "Un sample est introuvable" : `${n} samples sont introuvables`),
    andSamples: (n: number) => (n === 1 ? ", et un sample est introuvable" : `, et ${n} samples sont introuvables`),
    showSong: "Ouvrir le son",
    showSongTitle: (name: string) => `Ouvrir ${name} : ses plugins et ses samples y sont listés`,
  },
);

type CleanupTab = "issues" | "leftovers" | "duplicates";

/** Cleanup: songs that won't open here, folders whose song is gone, and
 * songs saved several times over. One page, a tab each. */
export function CleanupView() {
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  const projects = useAppStore((s) => s.projects);
  const songs = useAppStore((s) => s.workspace.songs);
  const listOrphanFolders = useAppStore((s) => s.listOrphanFolders);
  const [folders, setFolders] = useState<api.KeptFolder[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const t = tr(T);
  const tab: CleanupTab = view === "issues" || view === "duplicates" ? view : "leftovers";

  const issues = useMemo(() => wontOpen(projects, songs), [projects, songs]);
  // Leftovers are read here, not in their tab, so the tab can say how many.
  const load = useCallback(async () => {
    setBusy(true);
    try {
      setFolders(await listOrphanFolders());
      setError(null);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }, [listOrphanFolders]);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto pb-8 pl-6 pr-12 pt-8">
      <PageHeader title={t.title} sub={t.sub} />
      <Tabs<CleanupTab>
        label={t.tabs}
        value={tab}
        onChange={(id) => setView(id as View)}
        tabs={[
          { id: "issues", label: t.issues, count: issues.length },
          { id: "leftovers", label: t.leftovers, count: folders.length },
          { id: "duplicates", label: t.duplicates },
        ]}
      />
      <div className="flex max-w-[900px] shrink-0 flex-col gap-4">
        {tab === "issues" && <IssuesPanel rows={issues} />}
        {tab === "leftovers" && <LeftoversPanel rows={folders} setRows={setFolders} error={error} setError={setError} busy={busy} reload={() => void load()} />}
        {tab === "duplicates" && <DuplicatesPanel />}
      </div>
    </div>
  );
}

function IssuesPanel({ rows }: { rows: WontOpenRow[] }) {
  const openSongPage = useAppStore((s) => s.openSongPage);
  const t = tr(T);
  const reason = (r: WontOpenRow) => {
    if (r.reason === "unreadable") return t.unreadable(r.project.readError ?? "");
    if (r.reason === "samples") return t.samples(r.samples);
    const plugins = r.plugins.length === 1 ? t.pluginOne(r.plugins[0]) : t.pluginMany(r.plugins.length, r.plugins.join(", "));
    return r.samples ? plugins + t.andSamples(r.samples) : plugins;
  };
  return (
    <>
      <p className="text-sm text-body">{t.issuesHint}</p>
      {rows.length === 0 ? (
        <CleanupEmpty title={t.noIssues}>{t.noIssuesBody}</CleanupEmpty>
      ) : (
        <ul className={CLEANUP_CARD}>
          {rows.map((r) => (
            <li key={r.project.path} className="flex items-center gap-3.5 border-b border-rule px-4 py-3 last:border-b-0">
              <StatusDot color="var(--color-warn)" glow={false} />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold text-cream">{r.project.name}</div>
                <div className="truncate text-[13px] leading-[18px] text-engrave" title={reason(r)}>
                  {reason(r)}
                </div>
              </div>
              <button onClick={() => openSongPage(r.project.path)} title={t.showSongTitle(r.project.name)} className={btnSm}>
                {t.showSong}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
