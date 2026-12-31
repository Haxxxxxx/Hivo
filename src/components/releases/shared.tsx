import type { Album, AlbumKind } from "../../types";
import type { HomeRelease } from "../../lib/home";
import { releaseInitials } from "../../lib/releases";
import { dict, locale, plural, tr } from "../../i18n";

// Pieces the Releases list, the Dates view and a release page share.

export const T_RELEASE = dict(
  {
    album: "Album",
    ep: "EP",
    single: "Single",
    mixtape: "Mixtape",
    tracks: (n: number) => `${n} track${plural(n, "", "s")}`,
    outOn: (date: string, when: string) => `Out ${date}, ${when}.`,
    outSince: (date: string) => `Out since ${date}.`,
    noDate: "No date yet.",
    inDays: (n: number) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`),
    finishedOf: (done: number, n: number) => `${done} of ${n} finished.`,
    tracksFinished: "Tracks finished",
    kitsAccepted: "Launch kits accepted",
  },
  {
    album: "Album",
    ep: "EP",
    single: "Single",
    mixtape: "Mixtape",
    tracks: (n: number) => `${n} morceau${plural(n, "", "x")}`,
    outOn: (date: string, when: string) => `Sort ${date}, ${when}.`,
    outSince: (date: string) => `Sortie depuis ${date}.`,
    noDate: "Pas encore de date.",
    inDays: (n: number) => (n === 0 ? "aujourd'hui" : n === 1 ? "demain" : `dans ${n} jours`),
    finishedOf: (done: number, n: number) => `${done} sur ${n} fini${plural(done, "", "s")}.`,
    tracksFinished: "Morceaux finis",
    kitsAccepted: "Launch kits acceptés",
  },
);

export const KIND_IDS: AlbumKind[] = ["album", "ep", "single", "mixtape"];

export function kindLabel(kind: AlbumKind): string {
  return tr(T_RELEASE)[kind];
}

/** "Friday, February 5" (the year added when it isn't this one). */
export function longDate(ms: number, withYear = new Date(ms).getFullYear() !== new Date().getFullYear()): string {
  return new Date(ms).toLocaleDateString(locale(), { weekday: "long", month: "long", day: "numeric", ...(withYear ? { year: "numeric" } : {}) });
}

/** "Album, 9 tracks. Out Friday, February 5, in 60 days." */
export function releaseLine(r: HomeRelease): string {
  const t = tr(T_RELEASE);
  const head = `${kindLabel(r.album.kind)}, ${t.tracks(r.album.trackPaths.length)}.`;
  if (r.dateMs === null || r.daysAway === null) return `${head} ${t.noDate}`;
  return `${head} ${r.daysAway < 0 ? t.outSince(longDate(r.dateMs)) : t.outOn(longDate(r.dateMs), t.inDays(r.daysAway))}`;
}

/** The release's colour with its initials: stands in for a cover. */
export function CoverTile({ album, size = 56 }: { album: Pick<Album, "title" | "color">; size?: number }) {
  return (
    <span
      aria-hidden
      className="flex shrink-0 items-center justify-center rounded-[3px] font-display font-semibold uppercase text-chassis"
      style={{ width: size, height: size, background: album.color, fontSize: Math.round(size * 0.4), lineHeight: 1 }}
    >
      {releaseInitials(album.title)}
    </span>
  );
}

/** "Tracks finished 3 / 9" over a thin cream bar. */
export function Progress({ label, value, total }: { label: string; value: number; total: number }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3 text-[13px] text-body">
        <span className="truncate">{label}</span>
        <span className="shrink-0 font-mono text-xs text-cream">
          {value} / {total}
        </span>
      </div>
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={value} className="h-[3px] rounded-full bg-raised">
        <div className="h-full rounded-full bg-cream" style={{ width: total ? `${Math.round((value / total) * 100)}%` : 0 }} />
      </div>
    </div>
  );
}

/** A date as a small tile: weekday, day, month. */
export function DateTile({ ms, className = "" }: { ms: number | null; className?: string }) {
  const d = ms === null ? null : new Date(ms);
  return (
    <span className={`flex h-[72px] w-12 shrink-0 flex-col items-center justify-center gap-1 ${className}`}>
      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-engrave">{d ? d.toLocaleDateString(locale(), { weekday: "short" }) : " "}</span>
      <span className="font-display text-[26px] font-semibold leading-none text-cream">{d ? d.getDate() : "–"}</span>
      <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-engrave">{d ? d.toLocaleDateString(locale(), { month: "short" }) : " "}</span>
    </span>
  );
}
