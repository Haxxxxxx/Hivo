import { useMemo } from "react";
import { FolderOpen } from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import * as api from "../lib/tauri";
import { duplicateGroups } from "../lib/duplicates";
import { formatBpm } from "../lib/songs";
import { formatRelative } from "../lib/format";
import { sectionLabel } from "../ui";
import { CLEANUP_CARD, CleanupEmpty } from "./cleanup/shared";
import { dict, plural, tr } from "../i18n";

// Songs saved several times over the same material. EVIDENCE ONLY: this
// screen never says which version to keep and Hivo never deletes anything
// here. A version can differ in automation or mixer settings the .flp
// reader cannot see, so a confident "safe to delete" about someone's vocal
// take is a claim this cannot honestly make.

const T = dict(
  {
    hint: "Songs that share their distinctive samples: the same stems or vocal takes saved under more than one project. Hivo shows what they share and how they differ. Nothing is deleted here.",
    noneTitle: "No duplicates",
    none: "No songs share enough material to look like versions of each other.",
    shared: (n: number) => `${n} shared sample${plural(n, "", "s")}`,
    sameFile: "Same file, saved more than once",
    sameTempo: "Same tempo",
    tempoDiffers: "Tempo differs",
    samePlugins: "Same plugins",
    pluginsDiffer: "Plugins differ",
    saved: "Last saved",
    samples: (n: number) => `${n} sample${plural(n, "", "s")}`,
    only: (names: string) => `Only here: ${names}`,
    reveal: "Show in folder",
    sharedList: "Shared samples",
  },
  {
    hint: "Des sons qui partagent leurs samples distinctifs : les mêmes stems ou prises de voix enregistrés sous plusieurs projets. Hivo montre ce qu'ils partagent et ce qui diffère. Rien n'est supprimé ici.",
    noneTitle: "Pas de doublons",
    none: "Aucun son ne partage assez de matière pour ressembler à une autre version.",
    shared: (n: number) => `${n} sample${plural(n, "", "s")} en commun`,
    sameFile: "Le même fichier, enregistré plusieurs fois",
    sameTempo: "Même tempo",
    tempoDiffers: "Tempo différent",
    samePlugins: "Mêmes plugins",
    pluginsDiffer: "Plugins différents",
    saved: "Dernière sauvegarde",
    samples: (n: number) => `${n} sample${plural(n, "", "s")}`,
    only: (names: string) => `Seulement ici : ${names}`,
    reveal: "Afficher dans le dossier",
    sharedList: "Samples en commun",
  },
);

/** The Duplicates tab of Cleanup. */
export function DuplicatesPanel() {
  const projects = useAppStore((s) => s.projects);
  const openDetail = useAppStore((s) => s.openDetail);
  const t = tr(T);

  const groups = useMemo(() => duplicateGroups(projects), [projects]);

  return (
    <>
      <p className="max-w-[640px] text-sm text-body">{t.hint}</p>
      {groups.length === 0 ? (
        <CleanupEmpty title={t.noneTitle}>{t.none}</CleanupEmpty>
      ) : (
        groups.map((g) => (
          <section key={g.id} className={CLEANUP_CARD}>
            <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-b border-rule-strong px-4 py-2.5 text-[13px]">
              <span className="font-semibold text-cream">{g.sameFile ? t.sameFile : t.shared(g.sharedSamples.length)}</span>
              <span className={g.sameTempo ? "text-engrave" : "text-warn"}>{g.sameTempo ? t.sameTempo : t.tempoDiffers}</span>
              <span className={g.samePlugins ? "text-engrave" : "text-warn"}>{g.samePlugins ? t.samePlugins : t.pluginsDiffer}</span>
            </div>
            <ul>
              {g.members.map((m) => (
                <li key={m.path} className="flex flex-wrap items-center gap-x-3.5 gap-y-1 border-b border-rule px-4 py-2.5 text-sm last:border-b-0">
                  <button onClick={() => openDetail(m.path)} className="min-w-[160px] flex-1 truncate rounded text-left font-semibold text-cream hover:underline focus-visible:outline-2 focus-visible:outline-cream">
                    {m.name}
                  </button>
                  <span className="text-[13px] text-engrave">
                    {t.saved} {formatRelative(m.savedMs)}
                  </span>
                  <span className="font-mono text-xs text-body">{formatBpm(m.tempoBpm)} BPM</span>
                  <span className="text-[13px] text-engrave">{t.samples(m.sampleCount)}</span>
                  {m.pluginsNotInAll.length > 0 && <span className="text-[13px] text-warn">{t.only(m.pluginsNotInAll.join(", "))}</span>}
                  <button
                    onClick={() => void api.revealInFileManager(m.path).catch(() => {})}
                    aria-label={t.reveal}
                    title={t.reveal}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded text-engrave hover:text-cream focus-visible:outline-2 focus-visible:outline-cream"
                  >
                    <FolderOpen size={14} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            {g.sharedSamples.length > 0 && (
              <details className="border-t border-rule px-4 py-2.5">
                <summary className={`${sectionLabel} cursor-pointer`}>{t.sharedList}</summary>
                <div className="mt-1.5 font-mono text-[11px] leading-5 text-engrave">{g.sharedSamples.join("  ·  ")}</div>
              </details>
            )}
          </section>
        ))
      )}
    </>
  );
}
