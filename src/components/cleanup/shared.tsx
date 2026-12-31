// Pieces the three Cleanup tabs share.

export const CLEANUP_CARD = "rounded border border-rule bg-panel shadow-plate";
export const CLEANUP_H2 = "font-display text-[22px] font-semibold uppercase leading-[26px] tracking-[0.01em] text-cream";

/** A tab with nothing in it: a short card that says so. */
export function CleanupEmpty({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className={`${CLEANUP_CARD} flex max-w-[560px] flex-col items-start gap-2 p-7`}>
      <h2 className={CLEANUP_H2}>{title}</h2>
      <p className="text-sm text-body">{children}</p>
    </div>
  );
}
