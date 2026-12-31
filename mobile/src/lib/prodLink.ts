// A prod added from a YouTube link (docs/PHONE-SYNC.md, /v1/prods). The
// phone keeps only the link and a name: it never fetches anything about the
// video. A link waits as an idea-shaped row (`Idea.link`) until the
// computer answers; the computer writes it into Saved prods. Pure.
import { MAX_TITLE_CHARS, type DesktopStatus, type Idea } from "./ideas";
import { clip } from "./text";
import { SyncError } from "./client";
import { canonicalUrl, youtubeId } from "./youtube";

/** Paired with src-tauri/src/phone_inbox.rs. */
export const MAX_PRODS_PER_PUSH = 50;
export const MAX_PROD_URL_CHARS = 64;

/** A saved prod as the library lists it. */
export type SavedProd = { id: string; title: string; url: string | null };

export type LinkState =
  /** Nothing typed yet. */
  | { kind: "empty" }
  /** Not a YouTube video link. */
  | { kind: "bad" }
  /** Already a saved prod on the computer. */
  | { kind: "saved"; url: string; videoId: string; prod: SavedProd }
  /** Already added on this phone, not on the computer yet. */
  | { kind: "queued"; url: string; videoId: string }
  | { kind: "ok"; url: string; videoId: string };

/** The first YouTube video link in `text` (a share's text, a paste), as its
 * one canonical address. A link typed without `https://` still counts; the
 * address kept is always rebuilt from the video id. */
export function findLink(text: string | null | undefined): { url: string; videoId: string } | null {
  for (const raw of (text ?? "").split(/\s+/)) {
    const word = raw.replace(/^[<("'«]+|[>)"'».,;!]+$/g, "");
    if (!word) continue;
    const candidate = /^https?:\/\//i.test(word) ? word.replace(/^http:/i, "https:") : /^(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(word) ? `https://${word}` : null;
    const videoId = candidate ? youtubeId(candidate) : null;
    if (videoId) return { url: canonicalUrl(`https://www.youtube.com/watch?v=${videoId}`), videoId };
  }
  return null;
}

/** What the add-a-prod screen shows for what was shared, pasted or typed. */
export function linkState(text: string | null | undefined, prods: SavedProd[], ideas: Pick<Idea, "link" | "deleted" | "status">[]): LinkState {
  if (!(text ?? "").trim()) return { kind: "empty" };
  const found = findLink(text);
  if (!found || found.url.length > MAX_PROD_URL_CHARS) return { kind: "bad" };
  const prod = prods.find((p) => p.url && canonicalUrl(p.url) === found.url);
  if (prod) return { kind: "saved", ...found, prod };
  if (ideas.some((i) => i.link === found.url && !i.deleted && i.status !== "dismissed")) return { kind: "queued", ...found };
  return { kind: "ok", ...found };
}

/** A name out of what the sharing app sent as the subject: YouTube sends
 * `Watch "<title>" on YouTube`. Never a link; empty when there is none. */
export function titleFromSubject(subject: string | null | undefined): string {
  let t = (subject ?? "").replace(/\s+/g, " ").trim();
  const wrapped = /^(?:Watch|Regardez|Regarder)\s+["“«]\s*(.+?)\s*["”»]\s+(?:on|sur)\s+YouTube$/i.exec(t);
  if (wrapped) t = wrapped[1];
  if (!t || /https?:\/\//i.test(t) || findLink(t)) return "";
  return clip(t, MAX_TITLE_CHARS);
}

/** "youtube.com/watch?v=…": the link as shown. */
export const shownLink = (url: string): string => url.replace(/^https:\/\/www\./, "");

/** Links not on the computer yet, at most MAX_PRODS_PER_PUSH. */
export function linksToPush(ideas: Idea[]): Idea[] {
  return ideas.filter((i) => !!i.link && !i.deleted && i.sentAt === null && findLink(i.link)?.url === i.link).slice(0, MAX_PRODS_PER_PUSH);
}

export function linkPayload(i: Idea) {
  return { id: i.id, url: i.link, title: i.title, createdAt: i.createdAt };
}

export type LinkResult = { id: string; status: DesktopStatus; filedTo: string | null };

export function parseLinkResults(body: unknown): LinkResult[] | null {
  const list = (body as { results?: unknown } | null)?.results;
  if (!Array.isArray(list)) return null;
  const out: LinkResult[] = [];
  for (const r of list as Record<string, unknown>[]) {
    if (!r || typeof r.id !== "string") continue;
    if (r.status !== "stored" && r.status !== "filed" && r.status !== "dismissed") continue;
    out.push({ id: r.id, status: r.status, filedTo: typeof r.filedTo === "string" ? r.filedTo : null });
  }
  return out;
}

/** The computer's answer: a link it has is marked sent with what it did
 * ("filed": in Saved prods; "stored": waiting in its inbox). One it didn't
 * answer stays to send. */
export function applyLinkResults(ideas: Idea[], sent: Idea[], results: LinkResult[]): Idea[] {
  const byId = new Map(results.map((r) => [r.id, r]));
  return ideas.map((i) => {
    const r = byId.get(i.id);
    const was = sent.find((s) => s.id === i.id);
    return r && was && i.link ? { ...i, sentAt: was.updatedAt, status: r.status, filedTo: r.filedTo } : i;
  });
}

/**
 * Sends the waiting links. A computer whose Hivo is from before /v1/prods
 * answers 404, which the client reads as "outdated": nothing is marked sent,
 * so every link stays queued for the next sync, and `outdated` lets the
 * screen say "update Hivo on your computer". Any other failure is thrown,
 * like the rest of a sync.
 */
export async function pushLinks(call: (path: string, body: unknown) => Promise<unknown>, ideas: Idea[]): Promise<{ sent: Idea[]; results: LinkResult[]; outdated: boolean }> {
  const sent = linksToPush(ideas);
  if (sent.length === 0) return { sent, results: [], outdated: false };
  try {
    const results = parseLinkResults(await call("/v1/prods", { prods: sent.map(linkPayload) }));
    if (!results) throw new SyncError("outdated", "bad prods response");
    return { sent, results, outdated: false };
  } catch (e) {
    if (e instanceof SyncError && e.code === "outdated") return { sent: [], results: [], outdated: true };
    throw e;
  }
}
