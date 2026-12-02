import { useEffect, useState } from "react";
import { ArrowRight, X } from "lucide-react";
import { compareBackup } from "../lib/tauri";
import { errorText } from "../lib/errors";
import { formatBpm } from "../lib/songs";
import { engrave } from "../ui";
import { dict, tr } from "../i18n";
import type { BackupDiff } from "../types";

// Restoring a backup used to be a leap: the list shows a date and a size, so
// the only way to find the version you wanted was to restore one and open it.
// This says what moved first.
//
// It reports only what the project readers can see. Automation, mixer
// settings and note data are invisible to them, so "nothing changed" is said
// as what it is — nothing the reader can see — and never as "these are the
// same", which about someone's session would be a claim this cannot make.

const T = dict(
  {
    title: "What changed",
    loading: "Reading both versions…",
    same: "Nothing the reader can see.",
    unreadable: "Hivo doesn't read inside this DAW's projects, so there is nothing to compare. The versions are still listed, and restoring still works.",
    sameNote: "Automation, mixer settings and the notes themselves aren't read from the project, so this doesn't mean the two are identical.",
    tempo: "Tempo",
    timeSig: "Time signature",
    plugins: "Plugins",
    samples: "Samples",
    tracks: "Mixer tracks",
    gone: "Gone since",
    added: "Added since",
    close: "Close",
    unknown: "—",
  },
  {
    title: "Ce qui a changé",
    loading: "Lecture des deux versions…",
    same: "Rien que le lecteur puisse voir.",
    unreadable: "Hivo ne lit pas l'intérieur des projets de ce DAW, il n'y a donc rien à comparer. Les versions restent listées, et la restauration fonctionne toujours.",
    sameNote: "L'automation, les réglages du mixer et les notes elles-mêmes ne sont pas lus dans le projet : ça ne veut donc pas dire que les deux sont identiques.",
    tempo: "Tempo",
    timeSig: "Signature rythmique",
    plugins: "Plugins",
    samples: "Samples",
    tracks: "Pistes du mixer",
    gone: "Disparu depuis",
    added: "Ajouté depuis",
    close: "Fermer",
    unknown: "—",
  },
);

/** A value that moved: before → after. Nothing is rendered when it didn't. */
function Moved({ label, before, after }: { label: string; before: string | null; after: string | null }) {
  const t = tr(T);
  if (before === after) return null;
  return (
    <div className="flex items-center gap-2">
      <span className={`w-28 shrink-0 ${engrave}`}>{label}</span>
      <span className="text-body">{before ?? t.unknown}</span>
      <ArrowRight size={11} className="text-engrave" />
      <span className="text-cream">{after ?? t.unknown}</span>
    </div>
  );
}

/** Names that came or went. */
function Names({ label, gone, added }: { label: string; gone: string[]; added: string[] }) {
  const t = tr(T);
  if (!gone.length && !added.length) return null;
  return (
    <div className="flex items-start gap-2">
      <span className={`w-28 shrink-0 pt-0.5 ${engrave}`}>{label}</span>
      <div className="flex min-w-0 flex-col gap-0.5">
        {gone.length > 0 && (
          <div className="text-missing">
            <span className={engrave}>{t.gone}</span> {gone.join(", ")}
          </div>
        )}
        {added.length > 0 && (
          <div className="text-ok">
            <span className={engrave}>{t.added}</span> {added.join(", ")}
          </div>
        )}
      </div>
    </div>
  );
}

export function BackupCompare({ backupPath, projectPath, onClose }: { backupPath: string; projectPath: string; onClose: () => void }) {
  const t = tr(T);
  const [state, setState] = useState<{ status: "loading" } | { status: "ok"; diff: BackupDiff } | { status: "error"; message: string }>({
    status: "loading",
  });

  useEffect(() => {
    let alive = true;
    setState({ status: "loading" });
    compareBackup(backupPath, projectPath)
      .then((diff) => alive && setState({ status: "ok", diff }))
      .catch((e) => alive && setState({ status: "error", message: errorText(e) }));
    return () => {
      alive = false;
    };
  }, [backupPath, projectPath]);

  return (
    <div className="mt-1 rounded border border-rule bg-raised p-3 text-xs">
      <div className="mb-2 flex items-center gap-2">
        <span className={engrave}>{t.title}</span>
        <button onClick={onClose} aria-label={t.close} title={t.close} className="ml-auto text-engrave hover:text-cream">
          <X size={12} />
        </button>
      </div>
      {state.status === "loading" && <div className="text-engrave">{t.loading}</div>}
      {state.status === "error" && <div className="text-missing">{state.message}</div>}
      {state.status === "ok" && !state.diff.readable && <div className="text-engrave">{t.unreadable}</div>}
      {state.status === "ok" &&
        state.diff.readable &&
        (state.diff.same ? (
          <div className="flex flex-col gap-1">
            <div className="text-body">{t.same}</div>
            <div className="text-engrave">{t.sameNote}</div>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <Moved
              label={t.tempo}
              before={state.diff.tempoBefore === null ? null : formatBpm(state.diff.tempoBefore)}
              after={state.diff.tempoNow === null ? null : formatBpm(state.diff.tempoNow)}
            />
            <Moved label={t.timeSig} before={state.diff.timeSigBefore} after={state.diff.timeSigNow} />
            <Names label={t.plugins} gone={state.diff.pluginsGone} added={state.diff.pluginsAdded} />
            <Names label={t.samples} gone={state.diff.samplesGone} added={state.diff.samplesAdded} />
            <Names label={t.tracks} gone={state.diff.tracksGone} added={state.diff.tracksAdded} />
          </div>
        ))}
    </div>
  );
}
