import { DetectedFolders } from "./DetectedFolders";
import { useMemo, useState } from "react";
import { FolderSearch } from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import { dict, tr } from "../i18n";
import type { ProjectInfo } from "../types";
import { btn, btnPrimary } from "./ui";
import { errorText } from "../lib/errors";

// What the Songs page (songs/SongsView) and other screens share about the
// library: which songs count as visible, and the first-run screen.

const T = dict(
  {
    noFolder: "No project folder linked yet",
    foundFolders: "Found these DAW folders on this computer. Link the ones you use:",
    pointAt:
      "Point Hivo at the folder where your projects live: FL Studio, Ableton Live, REAPER, Studio One, Pro Tools, Cubase or Bitwig. You can link several.",
    anotherFolder: "Another folder…",
    linkFolder: "Link a project folder",
    loadSample: "Load sample data",
  },
  {
    noFolder: "Aucun dossier de projets lié pour l'instant",
    foundFolders: "On a trouvé ces dossiers de DAW sur cet ordi. Lie ceux que tu utilises :",
    pointAt:
      "Indique à Hivo le dossier où vivent tes projets : FL Studio, Ableton Live, REAPER, Studio One, Pro Tools, Cubase ou Bitwig. Tu peux en lier plusieurs.",
    anotherFolder: "Un autre dossier…",
    linkFolder: "Lier un dossier de projets",
    loadSample: "Charger les données d'exemple",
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

/** First run: no folder linked. Proposes every DAW folder found. */
export function EmptyLibrary() {
  const detected = useAppStore((s) => s.detectedFolders);
  const suggested = (detected?.length ?? 0) > 0;
  const addWatchedFolder = useAppStore((s) => s.addWatchedFolder);
  const loadDemoData = useAppStore((s) => s.loadDemoData);
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<void>) => () => {
    setError(null);
    fn().catch((e) => setError(errorText(e)));
  };

  const t = tr(T);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-raised text-engrave">
        <FolderSearch size={28} />
      </div>
      <div className="text-base font-medium text-cream">{t.noFolder}</div>
      {suggested ? (
        <div className="w-full max-w-xl text-sm text-engrave">
          {t.foundFolders}
          <div className="mt-3">
            <DetectedFolders compact />
          </div>
        </div>
      ) : (
        <div className="max-w-sm text-sm text-engrave">
          {t.pointAt}
        </div>
      )}
      <div className="mt-2 flex gap-2">
        <button onClick={run(addWatchedFolder)} className={suggested ? btn : btnPrimary}>
          {suggested ? t.anotherFolder : t.linkFolder}
        </button>
        <button onClick={loadDemoData} className={btn}>
          {t.loadSample}
        </button>
      </div>
      {error && <div className="max-w-md text-xs text-red-300">{error}</div>}
    </div>
  );
}
