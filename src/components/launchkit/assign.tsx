import { useMemo } from "react";
import { useAppStore } from "../../store/useAppStore";
import { useCrewStore, useInCrew } from "../../store/useCrewStore";
import { nameOf, sharedHere } from "../../lib/crewSync";
import { givenSteps, withAssignee } from "../../lib/kitAssign";
import type { KitStepId } from "../../lib/kitSteps";
import type { SongMeta } from "../../types";
import { dict, tr } from "../../i18n";

/** "Who does this step": strings shared by the kit page, the kit hub and
 * the crew board. Step names are lower case: they sit inside a sentence. */
export const T_ASSIGN = dict(
  {
    who: "Who does this step",
    you: "You",
    seesIt: (name: string): string => `${name} sees it on the crew board.`,
    notShared: (name: string): string => `${name} won't see it until this song is shared with the crew.`,
    givenTo: (names: string): string => `Given to ${names}`,
    kitStep: (steps: string, who: string): string => `Kit, ${steps}: ${who}`,
    stepMetadata: "metadata",
    stepDistribution: "distribution",
    stepSnippets: "snippets",
    stepShorts: "shorts",
    stepCover: "cover art",
    stepCaptions: "captions",
    stepExport: "export",
  },
  {
    who: "Qui fait cette étape",
    you: "Toi",
    seesIt: (name: string) => `${name} le voit sur le tableau du crew.`,
    notShared: (name: string) => `${name} ne le verra pas tant que ce son n'est pas partagé avec le crew.`,
    givenTo: (names: string) => `Confié à ${names}`,
    kitStep: (steps: string, who: string) => `Kit, ${steps} : ${who}`,
    stepMetadata: "métadonnées",
    stepDistribution: "distribution",
    stepSnippets: "extraits",
    stepShorts: "shorts",
    stepCover: "cover",
    stepCaptions: "textes",
    stepExport: "export",
  },
);

/** The step's name inside a sentence ("cover art"). */
export function stepInSentence(step: KitStepId): string {
  const t = tr(T_ASSIGN);
  const names: Record<KitStepId, string> = {
    metadata: t.stepMetadata,
    distribution: t.stepDistribution,
    snippets: t.stepSnippets,
    shorts: t.stepShorts,
    cover: t.stepCover,
    captions: t.stepCaptions,
    export: t.stepExport,
  };
  return names[step];
}

/** The crewmates a kit step can be given to (everyone but me), and how to
 * name them. Empty outside a crew. */
export function useCrewmates() {
  const inCrew = useInCrew();
  const members = useCrewStore((s) => s.members);
  const knownNames = useCrewStore((s) => s.knownNames);
  const userId = useCrewStore((s) => s.userId);
  const crewId = useCrewStore((s) => s.activeCrewId);
  return useMemo(() => {
    const others = inCrew ? members.filter((m) => m.user_id !== userId) : [];
    return {
      others,
      ids: new Set(others.map((m) => m.user_id)),
      name: (id: string) => nameOf(id, members, knownNames) ?? "",
      scope: inCrew && userId && crewId ? { crewId, userId } : null,
    };
  }, [inCrew, members, knownNames, userId, crewId]);
}

/** "Given to Milo" for one step, or for the whole kit when `step` is left
 * out. Null when nobody in the crew was given it. */
export function useGivenTo(): (meta: SongMeta | undefined, step?: KitStepId) => string | null {
  const mates = useCrewmates();
  return (meta, step) => {
    const given = givenSteps(meta?.launchKit?.assignees, mates.ids).filter((g) => !step || g.steps.includes(step));
    return given.length ? tr(T_ASSIGN).givenTo(given.map((g) => mates.name(g.userId)).join(", ")) : null;
  };
}

/** The picker under the kit's steps. Hidden outside a crew, or alone in it. */
export function StepAssign({ path, meta, step }: { path: string; meta: SongMeta; step: KitStepId }) {
  const t = tr(T_ASSIGN);
  const patchKit = useAppStore((s) => s.patchKit);
  const mates = useCrewmates();
  if (!mates.others.length) return null;
  const given = givenSteps(meta.launchKit?.assignees, mates.ids).find((g) => g.steps.includes(step))?.userId ?? null;
  const give = (userId: string | null) => patchKit(path, { assignees: withAssignee(meta.launchKit?.assignees, step, userId) });
  const key = (on: boolean) =>
    `flex min-h-9 items-center rounded-[3px] px-3 text-[13px] font-semibold leading-5 ${on ? "bg-cream text-chassis" : "text-body hover:bg-raised hover:text-cream"}`;
  return (
    <div className="flex flex-col gap-2 border-t border-rule px-2.5 pt-3">
      <div className="text-[13px] leading-[18px] text-engrave">{t.who}</div>
      <div role="group" aria-label={t.who} className="flex flex-wrap gap-0.5 self-start rounded bg-well p-0.5 shadow-well">
        {mates.others.map((m) => (
          <button key={m.user_id} type="button" aria-pressed={given === m.user_id} onClick={() => give(m.user_id)} className={key(given === m.user_id)}>
            {m.display_name}
          </button>
        ))}
        <button type="button" aria-pressed={!given} onClick={() => give(null)} className={key(!given)}>
          {t.you}
        </button>
      </div>
      {given && (
        <p className="text-[13px] leading-[18px] text-engrave">
          {mates.scope && sharedHere(meta, mates.scope) ? t.seesIt(mates.name(given)) : t.notShared(mates.name(given))}
        </p>
      )}
    </div>
  );
}
