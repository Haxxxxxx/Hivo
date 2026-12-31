import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import { formatBytes } from "../../lib/format";
import { mostBackups, openHealth, storageParts } from "../../lib/insights";
import { BLOCK_VARIANTS } from "../../lib/dashboardLayout";
import { backupsBytes, isFinished } from "../../lib/songs";
import { ActivityCurve, ActivityHeatmap, usePluginStats, useStudioDays } from "../Dashboard";
import { T_LAYOUT, VariantSwitch, type TendencyBlockId } from "../DashboardEdit";
import { EmptyLibrary, useVisibleSongs } from "../LibraryView";
import { TendencyBlock, tendencyLooks } from "../TendencyBlocks";
import { showSongs } from "../home/TaskRows";
import { PageHeader, ViewSwitch, btnSm } from "../../ui";
import { dict, locale, plural, tr } from "../../i18n";

const T = dict(
  {
    title: "Insights",
    songs: "Songs",
    inProgress: "In progress",
    finished: "Finished",
    releases: "Releases",
    activity: "Studio activity",
    activitySub: "Saves, last 12 months",
    chart: "Chart",
    curve: "Curve",
    heatmap: "Heatmap",
    activeDays: "Active days",
    currentStreak: "Current streak",
    longestStreak: "Longest streak",
    days: (n: number) => `${n} day${plural(n, "", "s")}`,
    busiestDay: (n: number) => `Busiest day, ${n} save${plural(n, "", "s")}`,
    opens: "Will this computer open your songs?",
    opensOf: (n: number) => `of ${n} song${plural(n, "", "s")} open${plural(n, "s", "")} cleanly on this computer.`,
    showOthers: (n: number) => (n === 1 ? "Show the other one" : `Show the ${n} others`),
    pluginMissing: "Plugin not installed",
    pluginSongs: (name: string, n: number) => `${name}, ${n} song${plural(n, "", "s")}`,
    showPlugin: (name: string) => `Show the songs that use ${name}`,
    samplesMissing: "Samples missing",
    across: (n: number, songs: number) => `${n} across ${songs} song${plural(songs, "", "s")}`,
    samplesMoved: "Samples moved, found again",
    allOpen: "Nothing is missing.",
    storage: "Storage",
    recordings: "Recordings",
    mixdowns: "Mixdowns",
    backups: "Backups",
    projects: "Project files",
    mostBackups: "Most backups",
    backupLine: (n: number, size: string) => `${n} file${plural(n, "", "s")}, ${size}`,
    habits: "Your habits",
    habitsSub: "Tempo and key, working hours, your sound, collaborators, song shape, pace. About you only.",
    noSongs: "Nothing to count yet.",
  },
  {
    title: "Chiffres",
    songs: "Sons",
    inProgress: "En cours",
    finished: "Finis",
    releases: "Sorties",
    activity: "Activité studio",
    activitySub: "Sauvegardes, 12 derniers mois",
    chart: "Graphique",
    curve: "Courbe",
    heatmap: "Calendrier",
    activeDays: "Jours actifs",
    currentStreak: "Série en cours",
    longestStreak: "Plus longue série",
    days: (n: number) => `${n} jour${plural(n, "", "s")}`,
    busiestDay: (n: number) => `Jour le plus actif, ${n} sauvegarde${plural(n, "", "s")}`,
    opens: "Cet ordi ouvrira-t-il tes sons ?",
    opensOf: (n: number) => `des ${n} son${plural(n, "", "s")} s'ouvre${plural(n, "", "nt")} sans souci sur cet ordi.`,
    showOthers: (n: number) => (n === 1 ? "Voir l'autre" : `Voir les ${n} autres`),
    pluginMissing: "Plugin pas installé",
    pluginSongs: (name: string, n: number) => `${name}, ${n} son${plural(n, "", "s")}`,
    showPlugin: (name: string) => `Voir les sons qui utilisent ${name}`,
    samplesMissing: "Samples introuvables",
    across: (n: number, songs: number) => `${n} dans ${songs} son${plural(songs, "", "s")}`,
    samplesMoved: "Samples déplacés, retrouvés",
    allOpen: "Rien ne manque.",
    storage: "Stockage",
    recordings: "Enregistrements",
    mixdowns: "Mixdowns",
    backups: "Sauvegardes",
    projects: "Fichiers projet",
    mostBackups: "Le plus de sauvegardes",
    backupLine: (n: number, size: string) => `${n} fichier${plural(n, "", "s")}, ${size}`,
    habits: "Tes habitudes",
    habitsSub: "Tempo et tonalité, horaires, ton son, collaborateurs, forme des sons, rythme. Sur toi uniquement.",
    noSongs: "Rien à compter pour l'instant.",
  },
);

const CARD = "rounded border border-rule bg-panel shadow-plate";
const H2 = "flex flex-wrap items-baseline gap-x-3 font-display text-[22px] font-semibold uppercase leading-[26px] tracking-[0.01em] text-cream";
const SUB = "font-sans text-[13px] font-normal normal-case leading-[18px] tracking-normal text-engrave";
const ROW = "flex items-center justify-between gap-4 border-b border-rule py-2.5 text-[13px] last:border-b-0";
const HABITS: TendencyBlockId[] = ["tempoKey", "workingHours", "yourSound", "collaborators", "songShape", "pace"];

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className={`${CARD} px-4 py-3`}>
      <div className="text-[13px] text-engrave">{label}</div>
      <div className="font-display text-[28px] font-semibold leading-[32px] text-cream">{value}</div>
    </div>
  );
}

function Figure({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="min-w-0">
      <div className="truncate font-display text-[24px] font-semibold uppercase leading-[28px] text-cream">{value}</div>
      <div className="text-[13px] leading-[18px] text-engrave">{label}</div>
    </div>
  );
}

/** Figures about this computer's songs and your own habits. Fixed page: no
 * release stats (there is no honest source for them), nothing about anyone
 * else. */
export function InsightsView() {
  const songs = useVisibleSongs();
  const workspace = useAppStore((s) => s.workspace);
  const demoMode = useAppStore((s) => s.demoMode);
  const watchedFolders = useAppStore((s) => s.settings.watchedFolders);
  const openDetail = useAppStore((s) => s.openDetail);
  const [chart, setChart] = useState<"curve" | "heatmap">("curve");
  const [habits, setHabits] = useState(false);
  const [looks, setLooks] = useState<Partial<Record<TendencyBlockId, string>>>({});
  const studio = useStudioDays();
  const plugins = usePluginStats();
  const t = tr(T);
  const app = () => useAppStore.getState();

  const health = useMemo(() => openHealth(songs), [songs]);
  const storage = useMemo(() => storageParts(songs), [songs]);
  const hogs = useMemo(() => mostBackups(songs), [songs]);
  const inProgress = songs.filter((p) => {
    const s = workspace.songs[p.path]?.status;
    return s && !isFinished(s);
  }).length;
  const finished = songs.filter((p) => isFinished(workspace.songs[p.path]?.status)).length;
  const missingPlugins = plugins.filter((p) => p.missing);

  if (songs.length === 0 && !demoMode && watchedFolders.length === 0) return <EmptyLibrary />;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-6 overflow-y-auto pb-8 pl-6 pr-12 pt-8">
      <PageHeader title={t.title} />

      <div className="grid shrink-0 grid-cols-4 gap-3">
        <Tile label={t.songs} value={songs.length} />
        <Tile label={t.inProgress} value={inProgress} />
        <Tile label={t.finished} value={finished} />
        <Tile label={t.releases} value={workspace.albums.length} />
      </div>

      {songs.length === 0 ? (
        <p className="text-sm text-engrave">{t.noSongs}</p>
      ) : (
        <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_minmax(240px,300px)] items-start gap-6">
          <div className="flex min-w-0 flex-col gap-6">
            <section className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className={H2}>
                  {t.activity} <span className={SUB}>{t.activitySub}</span>
                </h2>
                <ViewSwitch<"curve" | "heatmap">
                  label={t.chart}
                  value={chart}
                  onChange={setChart}
                  options={[
                    { id: "curve", label: t.curve },
                    { id: "heatmap", label: t.heatmap },
                  ]}
                />
              </div>
              <div className={`${CARD} flex flex-col gap-4 p-5`}>
                <div className="grid grid-cols-4 gap-4 border-b border-rule pb-4">
                  <Figure value={studio.activeDays} label={t.activeDays} />
                  <Figure value={t.days(studio.streak)} label={t.currentStreak} />
                  <Figure value={t.days(studio.longest)} label={t.longestStreak} />
                  <Figure
                    value={studio.busiest.saves > 0 ? studio.busiest.date.toLocaleDateString(locale(), { month: "short", day: "numeric" }) : "–"}
                    label={t.busiestDay(studio.busiest.saves)}
                  />
                </div>
                {chart === "heatmap" ? <ActivityHeatmap bare /> : <ActivityCurve bare />}
              </div>
            </section>

            <section className="flex flex-col gap-2.5">
              <h2 className={H2}>{t.opens}</h2>
              <div className={`${CARD} px-5 py-2`}>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <span className="font-display text-[40px] font-semibold leading-[44px] text-cream">{health.percent}%</span>
                  <span className="min-w-[200px] flex-1 text-sm text-body">{t.opensOf(health.songs)}</span>
                  {health.affected > 0 && (
                    <button onClick={() => app().setView("issues")} className={btnSm}>
                      {t.showOthers(health.affected)} <ChevronRight size={15} aria-hidden />
                    </button>
                  )}
                </div>
                <dl className="border-t border-rule">
                  {missingPlugins.length > 0 && (
                    <div className={ROW}>
                      <dt className="shrink-0 text-engrave">{t.pluginMissing}</dt>
                      <dd className="flex min-w-0 flex-wrap justify-end gap-x-3 gap-y-1">
                        {missingPlugins.map((p) => (
                          <button
                            key={p.name}
                            onClick={() => showSongs(() => app().setPluginFilter(p.name))}
                            title={t.showPlugin(p.name)}
                            className="rounded text-cream hover:underline focus-visible:outline-2 focus-visible:outline-cream"
                          >
                            {t.pluginSongs(p.name, p.missingCount)}
                          </button>
                        ))}
                      </dd>
                    </div>
                  )}
                  {health.samplesMissing > 0 && (
                    <div className={ROW}>
                      <dt className="text-engrave">{t.samplesMissing}</dt>
                      <dd className="text-cream">{t.across(health.samplesMissing, health.songsMissingSamples)}</dd>
                    </div>
                  )}
                  {health.samplesMoved > 0 && (
                    <div className={ROW}>
                      <dt className="text-engrave">{t.samplesMoved}</dt>
                      <dd className="text-cream">{health.samplesMoved}</dd>
                    </div>
                  )}
                  {missingPlugins.length === 0 && health.samplesMissing === 0 && health.samplesMoved === 0 && <div className={`${ROW} text-ok`}>{t.allOpen}</div>}
                </dl>
              </div>
            </section>
          </div>

          <div className="flex min-w-0 flex-col gap-6">
            <section className="flex flex-col gap-2.5">
              <h2 className={H2}>
                {t.storage} <span className="font-mono text-xs font-normal tracking-normal text-engrave">{formatBytes(storage.total)}</span>
              </h2>
              <dl className={`${CARD} px-4 py-1`}>
                {storage.parts.map((part) => (
                  <div key={part.id} className={ROW}>
                    <dt className="text-engrave">{t[part.id]}</dt>
                    <dd className="font-mono text-xs text-cream">{formatBytes(part.bytes)}</dd>
                  </div>
                ))}
              </dl>
            </section>
            {hogs.length > 0 && (
              <section className="flex flex-col gap-2.5">
                <h2 className={H2}>{t.mostBackups}</h2>
                <ul className={`${CARD} px-4 py-1`}>
                  {hogs.map((p) => (
                    <li key={p.path} className={ROW}>
                      <button onClick={() => openDetail(p.path)} className="min-w-0 truncate rounded text-left text-body hover:text-cream hover:underline focus-visible:outline-2 focus-visible:outline-cream">
                        {p.name}
                      </button>
                      <span className="shrink-0 font-mono text-xs text-cream">{t.backupLine(p.backups.length, formatBytes(backupsBytes(p)))}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </div>
      )}

      {songs.length > 0 && (
        <section className="flex shrink-0 flex-col gap-4 border-t border-rule pt-5">
          <button onClick={() => setHabits(!habits)} aria-expanded={habits} className="flex items-center gap-3 rounded text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream">
            <ChevronDown size={16} aria-hidden className={`shrink-0 text-engrave ${habits ? "" : "-rotate-90"}`} />
            <span className={H2}>
              {t.habits} <span className={SUB}>{t.habitsSub}</span>
            </span>
          </button>
          {habits && (
            <div className="grid grid-cols-2 gap-4">
              {HABITS.map((id) => {
                const variant = looks[id] ?? BLOCK_VARIANTS[id][0];
                return (
                  <TendencyBlock
                    key={id}
                    id={id}
                    variant={variant}
                    control={<VariantSwitch label={tr(T_LAYOUT).look} options={tendencyLooks(id)} value={variant} onChange={(v) => setLooks({ ...looks, [id]: v })} />}
                  />
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
