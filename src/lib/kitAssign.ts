/** Who does each Launch Kit step: the song's owner can give a step to a
 * crewmate. Kept on the song (`LaunchKitMeta.assignees`: step id → the
 * member's user id) and shared with the crew on the song row
 * (`songs.kit_assignees`). A step the owner does has no entry. */
import type { KitAssignees } from "../types";
import { KIT_STEPS, type KitStepId } from "./kitSteps";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** What can be trusted out of a stored or received value: known steps
 * only, each with a user id. Anything else is dropped. */
export function cleanAssignees(raw: unknown): KitAssignees {
  const out: KitAssignees = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const step of KIT_STEPS) {
    const id = (raw as Record<string, unknown>)[step];
    if (typeof id === "string" && UUID.test(id)) out[step] = id.toLowerCase();
  }
  return out;
}

/** The value sent to the crew: null when nobody was given anything. */
export function assigneesPayload(raw: unknown): KitAssignees | null {
  const clean = cleanAssignees(raw);
  return Object.keys(clean).length ? clean : null;
}

export function sameAssignees(a: unknown, b: unknown): boolean {
  const x = cleanAssignees(a);
  const y = cleanAssignees(b);
  return KIT_STEPS.every((s) => x[s] === y[s]);
}

/** Gives `step` to `userId`, or back to the owner (null). Undefined when
 * nothing is left, so the workspace doesn't keep an empty object. */
export function withAssignee(raw: unknown, step: KitStepId, userId: string | null): KitAssignees | undefined {
  const next = cleanAssignees(raw);
  if (userId && UUID.test(userId)) next[step] = userId.toLowerCase();
  else delete next[step];
  return Object.keys(next).length ? next : undefined;
}

/** The steps given to someone who is in the crew right now, grouped by
 * person in step order. A former member's steps don't show; `skip` leaves
 * one person out (the owner, who does the rest anyway). */
export function givenSteps(raw: unknown, memberIds: ReadonlySet<string>, skip?: string | null): { userId: string; steps: KitStepId[] }[] {
  const clean = cleanAssignees(raw);
  const out: { userId: string; steps: KitStepId[] }[] = [];
  for (const step of KIT_STEPS) {
    const id = clean[step];
    if (!id || id === skip || !memberIds.has(id)) continue;
    const row = out.find((r) => r.userId === id);
    if (row) row.steps.push(step);
    else out.push({ userId: id, steps: [step] });
  }
  return out;
}
