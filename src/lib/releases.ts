import type { Album, CaptionLang, RunPostId } from "../types";
import { CAPTION_HEADINGS } from "./launchKit";

// A release's run sheet: what to post and when. Hivo never posts: it lines
// up the caption and the files, the person posts and ticks it off.

export const RUN_POSTS: RunPostId[] = ["announce", "teaser", "releaseDay", "followUp"];

/** Days from the release date, when the user hasn't picked a date. These
 * are suggestions only (two weeks ahead, the Monday-ish before, the day,
 * a week after); every one can be moved. */
export const RUN_OFFSETS: Record<RunPostId, number> = { announce: -14, teaser: -4, releaseDay: 0, followUp: 7 };

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** A yyyy-mm-dd date moved by whole days; null if it isn't a real date. */
export function addDays(iso: string, days: number): string | null {
  const m = ISO.exec(iso);
  if (!m) return null;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (d.getUTCMonth() !== +m[2] - 1) return null;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export interface RunPost {
  id: RunPostId;
  /** yyyy-mm-dd; null while the release has no date and none was picked. */
  date: string | null;
  /** The date was picked by hand (not the suggestion). */
  picked: boolean;
  postedAtMs: number | null;
}

/** The four posts of a release, each with its date and its tick. */
export function runSheet(album: Pick<Album, "releaseDate" | "runSheet">): RunPost[] {
  return RUN_POSTS.map((id) => {
    const own = album.runSheet?.dates?.[id];
    const picked = !!own && ISO.test(own);
    return {
      id,
      date: picked ? own! : album.releaseDate ? addDays(album.releaseDate, RUN_OFFSETS[id]) : null,
      picked,
      postedAtMs: album.runSheet?.posted?.[id] ?? null,
    };
  });
}

/** The captions text cut into its three posts (the headings are the kit's,
 * in either caption language). A post the text doesn't hold is "". */
export function captionSections(text: string): Record<"announce" | "teaser" | "releaseDay", string> {
  const out = { announce: "", teaser: "", releaseDay: "" };
  const lines = text.split(/\r?\n/);
  const starts: { at: number; id: keyof typeof out }[] = [];
  lines.forEach((line, at) => {
    for (const lang of Object.keys(CAPTION_HEADINGS) as CaptionLang[]) {
      for (const id of Object.keys(out) as (keyof typeof out)[]) {
        if (line.trim() === CAPTION_HEADINGS[lang][id] && !starts.some((s) => s.id === id)) starts.push({ at, id });
      }
    }
  });
  starts.sort((a, b) => a.at - b.at);
  starts.forEach((s, i) => {
    out[s.id] = lines.slice(s.at + 1, starts[i + 1]?.at ?? lines.length).join("\n").trim();
  });
  return out;
}

/** "NS" for "Night Shift": what a release's cover tile shows. */
export function releaseInitials(title: string): string {
  return title
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => [...w][0]?.toUpperCase() ?? "")
    .join("");
}
