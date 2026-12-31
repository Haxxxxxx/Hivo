import type { Album, KitFieldId } from "../types";
import { DISTRIBUTION_FIELDS, METADATA_FIELDS, type KitField } from "./launchKit";

// The Launch Kit as seven steps: which fields each one asks, which of them
// still need an answer, which belong to the release, and which answers make
// sense for every track of a release.

export const KIT_STEPS = ["metadata", "distribution", "snippets", "shorts", "cover", "captions", "export"] as const;
export type KitStepId = (typeof KIT_STEPS)[number];

/** The fields of the two form steps, in page order. */
export const STEP_FIELDS: Record<"metadata" | "distribution", KitFieldId[]> = {
  metadata: METADATA_FIELDS,
  distribution: ["releaseDate", ...DISTRIBUTION_FIELDS],
};

/** A field nobody answered yet (nothing detected, nothing typed). */
export function needsAnswer(field: KitField): boolean {
  return field.source === "missing" || field.check?.level === "missing";
}

/** A step's fields, with how many still need an answer. */
export function stepFields(fields: KitField[], step: "metadata" | "distribution"): { fields: KitField[]; missing: number } {
  const list = STEP_FIELDS[step].map((id) => fields.find((f) => f.id === id)).filter((f): f is KitField => !!f);
  return { fields: list, missing: list.filter(needsAnswer).length };
}

/** Set once on the release and read by every track's kit: shown as the
 * release's, edited there. A value typed in this kit makes it the kit's. */
export function releaseOwned(id: KitFieldId, release: Album | undefined, edits: Partial<Record<KitFieldId, string>> | undefined): boolean {
  if (!release || edits?.[id] !== undefined) return false;
  if (id === "releaseType" || id === "releaseTitle") return true;
  if (id === "releaseDate") return !!release.releaseDate;
  if (id === "label") return !!release.label?.trim();
  if (id === "copyright") return !!release.copyright?.trim();
  return false;
}

/** Answers that are usually the same on every track of a release, so one
 * can be copied to the others. Never the title, the tempo, the key, the
 * track number or the codes: those are each track's own. */
export const SHARED_ANSWERS: KitFieldId[] = ["artists", "producers", "genre", "explicit", "songwriters", "language"];

export function canShareAnswer(field: KitField): boolean {
  return SHARED_ANSWERS.includes(field.id) && field.value.trim() !== "";
}

/** The step after / before this one (null at either end). */
export function stepAfter(step: KitStepId, by: 1 | -1 = 1): KitStepId | null {
  return KIT_STEPS[KIT_STEPS.indexOf(step) + by] ?? null;
}
