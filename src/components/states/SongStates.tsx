import { ConfirmButton, StatusDot, btn, btnSm } from "../../ui";

// The Songs page's states: the scan under way, nothing matching the filters,
// and a linked folder that can't be read. Each says what is going on and
// what to do about it; the strings come from the page.

const CARD = "rounded border border-rule bg-panel shadow-plate";

/** Rows still to come: grey bars where the songs will be. */
function SkeletonRows({ rows = 6 }: { rows?: number }) {
  const widths = ["w-[136px]", "w-[104px]", "w-[158px]", "w-[120px]", "w-[142px]", "w-[98px]"];
  return (
    <div aria-hidden className="motion-safe:animate-pulse">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex h-[52px] items-center gap-3 border-b border-rule px-2.5">
          <span className="h-7 w-7 shrink-0 rounded-full bg-raised" />
          <span className={`h-2.5 rounded-sm bg-raised ${widths[i % widths.length]}`} />
          <span className="ml-auto h-2.5 w-16 rounded-sm bg-raised" />
          <span className="h-2.5 w-11 rounded-sm bg-raised" />
        </div>
      ))}
    </div>
  );
}

/** The scan is running. The app doesn't know how far along it is, so the bar
 * only says "working": it never shows a fraction. */
export function ScanningStrip({ label, hint, skeleton = false }: { label: string; hint: string; skeleton?: boolean }) {
  return (
    <>
      <div role="status" className={`${CARD} flex shrink-0 flex-col gap-2.5 px-4 py-3`}>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <span className="text-sm text-cream">{label}</span>
          <span className="text-[13px] text-engrave">{hint}</span>
        </div>
        <div aria-hidden className="flex gap-[3px] rounded-sm bg-well p-[3px] shadow-well motion-safe:animate-pulse">
          {Array.from({ length: 24 }, (_, i) => (
            <span key={i} className="h-2 flex-1 rounded-[1px] bg-engrave" />
          ))}
        </div>
      </div>
      {skeleton && <SkeletonRows />}
    </>
  );
}

/** The search and the filters hide every song. */
export function NoMatchCard({ title, body, clearLabel, onClear }: { title: string; body: string; clearLabel: string; onClear?: () => void }) {
  return (
    <div className={`${CARD} flex max-w-[560px] flex-col items-start gap-3 p-7`}>
      <h2 className="font-display text-[22px] font-semibold uppercase leading-[26px] tracking-[0.01em] text-cream">{title}</h2>
      <p className="text-sm text-body">{body}</p>
      {onClear && (
        <button onClick={onClear} className={btn}>
          {clearLabel}
        </button>
      )}
    </div>
  );
}

/** A linked folder that can't be listed: what happened to its songs, and the
 * three ways out. */
export function UnreachableStrip({
  title,
  folder,
  body,
  retry,
  repoint,
  unlink,
}: {
  title: string;
  folder: string;
  body: string;
  retry: { label: string; run: () => void; disabled: boolean };
  repoint: { label: string; title: string; run: () => void };
  unlink: { label: string; confirm: string; run: () => void };
}) {
  return (
    <div role="status" className="flex shrink-0 flex-wrap items-center gap-x-3.5 gap-y-2.5 rounded border border-missing/60 bg-panel px-4 py-3 shadow-plate">
      <StatusDot color="var(--color-missing)" glow={false} />
      <div className="min-w-[260px] flex-1">
        <div className="font-semibold text-cream">{title}</div>
        <div className="break-all font-mono text-xs text-body">{folder}</div>
        <div className="mt-0.5 text-[13px] leading-[18px] text-engrave">{body}</div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={retry.run} disabled={retry.disabled} className={btnSm}>
          {retry.label}
        </button>
        <button onClick={repoint.run} title={repoint.title} className={btnSm}>
          {repoint.label}
        </button>
        <ConfirmButton label={unlink.label} confirmLabel={unlink.confirm} onConfirm={unlink.run} className={btnSm} />
      </div>
    </div>
  );
}
