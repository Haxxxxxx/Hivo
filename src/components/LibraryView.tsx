import { DetectedFolders } from "./DetectedFolders";
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import { dict, tr } from "../i18n";
import type { ProjectInfo } from "../types";
import { btn, btnPrimary } from "./ui";
import { errorText } from "../lib/errors";

// What the Songs page (songs/SongsView) and other screens share about the
// library: which songs count as visible, and the first-run screen.

const T = dict(
  {
    title: "Link your projects folder",
    body: "Hivo scans the folders you link for FL Studio, Ableton Live, REAPER, Studio One, Pro Tools, Cubase and Bitwig projects, and reads them where they are. Nothing is moved or uploaded.",
    sample: "You are looking at sample data.",
    add: "Add project folder",
    find: "Find my DAW folders",
    finding: "Looking…",
    found: "Found on this computer. Link the ones you use:",
    noneFound: "No DAW folder found in the usual places. Add yours by hand.",
    loadSample: "Load sample data",
    keepSample: "Keep exploring the sample",
  },
  {
    title: "Lie ton dossier de projets",
    body: "Hivo scanne les dossiers que tu lies pour y trouver les projets FL Studio, Ableton Live, REAPER, Studio One, Pro Tools, Cubase et Bitwig, et les lit là où ils sont. Rien n'est déplacé ni envoyé.",
    sample: "Tu regardes des données d'exemple.",
    add: "Ajouter un dossier de projets",
    find: "Trouver mes dossiers de DAW",
    finding: "Recherche…",
    found: "Trouvés sur cet ordi. Lie ceux que tu utilises :",
    noneFound: "Aucun dossier de DAW trouvé aux endroits habituels. Ajoute le tien à la main.",
    loadSample: "Charger les données d'exemple",
    keepSample: "Continuer avec l'exemple",
  },
);

/** Songs shown in the library, board and stats. Templates and archived songs
 * only in the Songs table (`followArchivedToggle`), when their toggles are
 * on: never in the Dashboard, the stats, the pipeline or the kit picker. */
export function useVisibleSongs(followArchivedToggle = false): ProjectInfo[] {
  const projects = useAppStore((s) => s.projects);
  const songs = useAppStore((s) => s.workspace.songs);
  const showTemplates = useAppStore((s) => s.showTemplates) && followArchivedToggle;
  const showArchived = useAppStore((s) => s.showArchived) && followArchivedToggle;
  return useMemo(
    () =>
      projects.filter(
        (p) => (showTemplates || !p.isTemplate) && (showArchived ? songs[p.path]?.archived : !songs[p.path]?.archived),
      ),
    [projects, songs, showTemplates, showArchived],
  );
}

/** First run: no folder linked. One card: add a folder, let Hivo look for
 * the DAW folders on this computer, or look around with sample data. */
export function EmptyLibrary() {
  const detected = useAppStore((s) => s.detectedFolders);
  const demoMode = useAppStore((s) => s.demoMode);
  const addWatchedFolder = useAppStore((s) => s.addWatchedFolder);
  const detectFolders = useAppStore((s) => s.detectFolders);
  const loadDemoData = useAppStore((s) => s.loadDemoData);
  const setView = useAppStore((s) => s.setView);
  const [error, setError] = useState<string | null>(null);
  const [looking, setLooking] = useState(false);
  const [looked, setLooked] = useState(false);
  const t = tr(T);
  const found = (detected?.length ?? 0) > 0;

  const add = () => {
    setError(null);
    addWatchedFolder().catch((e) => setError(errorText(e)));
  };
  const find = () => {
    setError(null);
    setLooking(true);
    detectFolders()
      .catch((e) => setError(errorText(e)))
      .finally(() => {
        setLooking(false);
        setLooked(true);
      });
  };

  return (
    <div className="min-w-0 flex-1 overflow-y-auto pb-8 pl-6 pr-12 pt-8">
      <div className="flex max-w-[760px] flex-col items-start gap-5 rounded border border-rule bg-panel p-8 shadow-plate">
        <h1 className="font-display text-[52px] font-semibold uppercase leading-[54px] tracking-[0.01em] text-cream">{t.title}</h1>
        <p className="max-w-[560px] text-base leading-6 text-body">
          {demoMode && `${t.sample} `}
          {t.body}
        </p>
        <div className="flex flex-wrap gap-2">
          <button onClick={add} className={btnPrimary}>
            <Plus size={15} aria-hidden /> {t.add}
          </button>
          <button onClick={find} disabled={looking} className={btn}>
            {looking ? t.finding : t.find}
          </button>
          {demoMode ? (
            <button onClick={() => setView("dashboard")} className={btn}>
              {t.keepSample}
            </button>
          ) : (
            <button onClick={loadDemoData} className={btn}>
              {t.loadSample}
            </button>
          )}
        </div>
        {found ? (
          <div className="w-full border-t border-rule pt-4 text-sm text-body">
            {t.found}
            <div className="mt-3">
              <DetectedFolders compact />
            </div>
          </div>
        ) : (
          looked && !looking && <p className="text-[13px] text-engrave">{t.noneFound}</p>
        )}
        {error && (
          <div role="alert" className="text-[13px] text-red-300">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}
