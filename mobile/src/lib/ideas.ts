// Ideas written on the phone (docs/PHONE-SYNC.md v1.1, /v1/ideas): titles,
// punchlines, concepts, optionally aimed at a prod, beat or song. They live
// on the phone until the desktop files them into a note. Pure state
// transitions; the store persists them and does the I/O.

import type { Kind } from "./sync";
import { clip } from "./text";

/** Paired with src-tauri/src/phone_inbox.rs. */
export const MAX_IDEAS_PER_PUSH = 200;
export const MAX_TITLE_CHARS = 200;
export const MAX_IDEA_CHARS = 20_000;

export type IdeaTarget = { kind: Kind; id: string; title: string };
export type DesktopStatus = "stored" | "filed" | "dismissed";

export type Idea = {
  id: string;
  title: string;
  text: string;
  target: IdeaTarget | null;
  createdAt: number;
  updatedAt: number;
  /** updatedAt of the copy the desktop has (null: never sent). */
  sentAt: number | null;
  /** Deleted on the phone; kept until the desktop knows. */
  deleted: boolean;
  /** What the desktop did with it; filed/dismissed ideas can't be edited. */
  status: DesktopStatus | null;
  filedTo: string | null;
  /** A prod added from a YouTube link (src/lib/prodLink.ts): the canonical
   * address, also kept as `text`. It goes through /v1/prods, not /v1/ideas,
   * and is never edited. Null for an idea. */
  link: string | null;
};

export const isEmptyIdea = (i: Pick<Idea, "title" | "text">): boolean => !i.title.trim() && !i.text.trim();
export const isLocked = (i: Idea): boolean => i.status === "filed" || i.status === "dismissed";

/** A random id the desktop accepts ([A-Za-z0-9_-], ≤ 64). */
export function newId(random: (n: number) => Uint8Array): string {
  return Array.from(random(12), (b) => "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ-_"[b & 63]).join("");
}

export function createIdea(id: string, now: number, init: Partial<Pick<Idea, "title" | "text" | "target" | "link">> = {}): Idea {
  return {
    id,
    title: clip(init.title ?? "", MAX_TITLE_CHARS),
    text: clip(init.text ?? "", MAX_IDEA_CHARS),
    target: init.target ?? null,
    createdAt: now,
    updatedAt: now,
    sentAt: null,
    deleted: false,
    status: null,
    filedTo: null,
    link: init.link ?? null,
  };
}

/** An edit; a locked idea (filed/dismissed on the desktop) doesn't change. */
export function editIdea(ideas: Idea[], id: string, patch: Partial<Pick<Idea, "title" | "text" | "target">>, now: number): Idea[] {
  return ideas.map((i) => {
    if (i.id !== id || isLocked(i) || i.link) return i;
    const next = {
      ...i,
      ...patch,
      title: clip(patch.title ?? i.title, MAX_TITLE_CHARS),
      text: clip(patch.text ?? i.text, MAX_IDEA_CHARS),
    };
    const same = next.title === i.title && next.text === i.text && next.target?.id === i.target?.id && next.target?.kind === i.target?.kind;
    return same ? i : { ...next, updatedAt: Math.max(now, i.updatedAt + 1) };
  });
}

/** Deleting: never sent or empty = gone now; else kept as deleted until the desktop knows. */
export function deleteIdea(ideas: Idea[], id: string, now: number): Idea[] {
  return ideas.flatMap((i) => {
    if (i.id !== id) return [i];
    if (i.sentAt === null) return [];
    return [{ ...i, deleted: true, updatedAt: Math.max(now, i.updatedAt + 1) }];
  });
}

/** What to push: changed since sent, not empty (unless it's a delete), at most MAX_IDEAS_PER_PUSH.
 * A prod link goes through /v1/prods (prodLink.ts); only its delete comes here. */
export function ideasToPush(ideas: Idea[]): Idea[] {
  return ideas
    .filter((i) => !isLocked(i) && (i.sentAt === null || i.updatedAt > i.sentAt) && (i.deleted || !isEmptyIdea(i)) && (!i.link || i.deleted))
    .slice(0, MAX_IDEAS_PER_PUSH);
}

export function ideaPayload(i: Idea) {
  return { id: i.id, title: i.title, text: i.text, target: i.target, createdAt: i.createdAt, updatedAt: i.updatedAt, deleted: i.deleted };
}

export type IdeaResult = { id: string; status: DesktopStatus | "deleted"; filedTo: string | null };

export function parseIdeaResults(body: unknown): IdeaResult[] | null {
  const list = (body as { results?: unknown } | null)?.results;
  if (!Array.isArray(list)) return null;
  const out: IdeaResult[] = [];
  for (const r of list as Record<string, unknown>[]) {
    if (!r || typeof r.id !== "string") continue;
    if (r.status !== "stored" && r.status !== "filed" && r.status !== "dismissed" && r.status !== "deleted") continue;
    out.push({ id: r.id, status: r.status, filedTo: typeof r.filedTo === "string" ? r.filedTo : null });
  }
  return out;
}

/** The desktop's answer: `sent` is what was pushed (an edit made meanwhile stays to push). */
export function applyIdeaResults(ideas: Idea[], sent: Idea[], results: IdeaResult[]): Idea[] {
  const byId = new Map(results.map((r) => [r.id, r]));
  return ideas.flatMap((i) => {
    const r = byId.get(i.id);
    const was = sent.find((s) => s.id === i.id);
    if (!r || !was) return [i];
    if (r.status === "deleted") return i.deleted || isEmptyIdea(i) ? [] : [{ ...i, sentAt: null }];
    return [{ ...i, sentAt: was.updatedAt, status: r.status, filedTo: r.filedTo }];
  });
}

/** Statuses from /v1/inbox (filed/dismissed later on the desktop). */
export function applyIdeaStatuses(ideas: Idea[], statuses: Map<string, { status: string; filedTo: string | null }>): Idea[] {
  return ideas.map((i) => {
    const s = statuses.get(i.id);
    if (!s || i.sentAt === null) return i;
    const status: DesktopStatus = s.status === "filed" ? "filed" : s.status === "dismissed" ? "dismissed" : "stored";
    return status === i.status && s.filedTo === i.filedTo ? i : { ...i, status, filedTo: s.filedTo };
  });
}

/** A new pairing: the other computer has none of them. */
export const resetSent = (ideas: Idea[]): Idea[] =>
  ideas.filter((i) => !i.deleted).map((i) => ({ ...i, sentAt: null, status: null, filedTo: null }));

/** Filed or dismissed ideas untouched for `keepMs`: the computer has them, the phone lets go. */
export const pruneIdeas = (ideas: Idea[], now: number, keepMs: number): Idea[] =>
  ideas.filter((i) => !(isLocked(i) && i.sentAt !== null && now - Math.max(i.updatedAt, i.sentAt) > keepMs));

/** Empty ideas never sent (left by an app killed on the idea screen): nothing
 * to keep. `except`: the one open on screen right now. */
export const dropEmptyIdeas = (ideas: Idea[], except?: string): Idea[] => ideas.filter((i) => i.id === except || i.deleted || i.sentAt !== null || !isEmptyIdea(i));

const finite = (v: unknown, fallback: number): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

/** One stored idea, checked field by field; null when it can't be used. Never throws. */
export function parseIdea(raw: unknown): Idea | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.id !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(r.id)) return null;
  const t = r.target as Partial<IdeaTarget> | null;
  const target = t && typeof t === "object" && (t.kind === "prod" || t.kind === "beat" || t.kind === "song") && typeof t.id === "string" && t.id ? { kind: t.kind, id: t.id, title: typeof t.title === "string" ? t.title : t.id } : null;
  const createdAt = finite(r.createdAt, 0);
  const status = r.status === "stored" || r.status === "filed" || r.status === "dismissed" ? r.status : null;
  return {
    id: r.id,
    title: typeof r.title === "string" ? clip(r.title, MAX_TITLE_CHARS) : "",
    text: typeof r.text === "string" ? clip(r.text, MAX_IDEA_CHARS) : "",
    target,
    createdAt,
    updatedAt: finite(r.updatedAt, createdAt),
    sentAt: typeof r.sentAt === "number" && Number.isFinite(r.sentAt) ? r.sentAt : null,
    deleted: r.deleted === true,
    status,
    filedTo: typeof r.filedTo === "string" ? r.filedTo : null,
    link: typeof r.link === "string" && /^https:\/\/www\.youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(r.link) ? r.link : null,
  };
}

