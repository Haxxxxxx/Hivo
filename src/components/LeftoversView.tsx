import { FolderOpen, RefreshCw } from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import * as api from "../lib/tauri";
import { errorText } from "../lib/errors";
import { ConfirmButton, btnDangerSm, btnSm } from "../ui";
import { CLEANUP_CARD, CleanupEmpty } from "./cleanup/shared";
import { dict, plural, tr } from "../i18n";

// Folders whose song is gone. Deleting a song leaves its folder standing
// whenever real files are still in it — the takes recorded into it, the
// mixdown bounced out of it — and says so at the time. But that prompt
// speaks once, to whoever happens to be looking. A folder orphaned before
// the prompt existed, or by a delete where it was dismissed, had no way
// back: Hivo stops seeing a folder as a song the moment its project file
// goes. This is where they are found again.

const T = dict(
  {
    hint: "Folders whose song is gone, still holding recordings or mixdowns. Hivo never deletes these with the song. It is your call, and they go to the Trash.",
    noneTitle: "Nothing left over",
    none: "Every folder in your linked folders still has its song.",
    refresh: "Look again",
    files: (n: number) => `${n} file${plural(n, "", "s")}`,
    remove: "Move to Trash",
    confirm: "Sure? Move it to the Trash",
    reveal: "Show files",
  },
  {
    hint: "Des dossiers dont le son a disparu, qui gardent encore des enregistrements ou des mixdowns. Hivo ne les supprime jamais avec le son. C'est toi qui décides, et ils vont à la corbeille.",
    noneTitle: "Rien qui traîne",
    none: "Chaque dossier de tes dossiers liés a encore son son.",
    refresh: "Regarder à nouveau",
    files: (n: number) => `${n} fichier${plural(n, "", "s")}`,
    remove: "Mettre à la corbeille",
    confirm: "Sûr ? Mettre à la corbeille",
    reveal: "Voir les fichiers",
  },
);

const folderName = (p: string) => p.split(/[\\/]/).filter(Boolean).pop() ?? p;

/** The Leftovers tab of Cleanup. The list is read by the page (it shows the
 * count on the tab); this shows it and moves a folder to the Trash. */
export function LeftoversPanel({
  rows,
  setRows,
  error,
  setError,
  busy,
  reload,
}: {
  rows: api.KeptFolder[];
  setRows: (update: (rows: api.KeptFolder[]) => api.KeptFolder[]) => void;
  error: string | null;
  setError: (error: string | null) => void;
  busy: boolean;
  reload: () => void;
}) {
  const deleteSongFolders = useAppStore((s) => s.deleteSongFolders);
  const t = tr(T);

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <p className="max-w-[640px] text-sm text-body">{t.hint}</p>
        <button onClick={reload} disabled={busy} className={btnSm} aria-label={t.refresh} title={t.refresh}>
          <RefreshCw size={14} aria-hidden className={busy ? "motion-safe:animate-spin" : ""} />
        </button>
      </div>
      {error && (
        <div role="alert" className="rounded border border-missing/40 bg-missing/10 px-3 py-2 text-[13px] text-red-300">
          {error}
        </div>
      )}
      {rows.length === 0 ? (
        !busy && !error && <CleanupEmpty title={t.noneTitle}>{t.none}</CleanupEmpty>
      ) : (
        <ul className={CLEANUP_CARD}>
          {rows.map((r) => (
            <li key={r.path} className="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-b border-rule px-4 py-3 last:border-b-0">
              <div className="min-w-[200px] flex-1" title={r.path}>
                <div className="truncate">
                  <span className="font-semibold text-cream">{folderName(r.path)}</span> <span className="text-[13px] text-engrave">{t.files(r.files)}</span>
                </div>
                {/* What KIND of thing is in there, so the choice is informed. */}
                <div className="truncate text-[13px] leading-[18px] text-engrave">{r.examples.join(", ")}</div>
              </div>
              <button onClick={() => void api.revealInFileManager(r.path).catch(() => {})} className={btnSm}>
                <FolderOpen size={14} aria-hidden /> {t.reveal}
              </button>
              <ConfirmButton
                label={t.remove}
                confirmLabel={t.confirm}
                onConfirm={async () => {
                  try {
                    await deleteSongFolders([r.path]);
                    setRows((v) => v.filter((x) => x.path !== r.path));
                    setError(null);
                  } catch (e) {
                    setError(errorText(e));
                  }
                }}
                className={btnDangerSm}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
