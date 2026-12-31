import { Pause, Play, X } from "lucide-react";
import { clock, usePreview } from "../../lib/preview";
import { btn, btnSm } from "../../ui";
import { dict, tr } from "../../i18n";

const T = dict(
  { player: "Player", pause: "Pause", play: "Play", latest: "Latest mixdown", close: "Close player", position: "Position in the mixdown" },
  { player: "Lecteur", pause: "Pause", play: "Lecture", latest: "Dernier mixdown", close: "Fermer le lecteur", position: "Position dans le mixdown" },
);

const SEGMENTS = 40;

/** What is playing, at the bottom of Songs: pause, the song, where it is
 * (a 40-segment meter, click or arrow keys to move) and the way to stop. */
export function NowPlaying() {
  const path = usePreview((s) => s.path);
  const label = usePreview((s) => s.label);
  const paused = usePreview((s) => s.paused);
  const timeSec = usePreview((s) => s.timeSec);
  const durationSec = usePreview((s) => s.durationSec);
  const toggle = usePreview((s) => s.toggle);
  const seek = usePreview((s) => s.seek);
  const stop = usePreview((s) => s.stop);
  const t = tr(T);
  if (!path) return null;
  const progress = durationSec ? Math.min(1, timeSec / durationSec) : 0;
  const lit = Math.round(progress * SEGMENTS);
  return (
    <section aria-label={t.player} className="flex shrink-0 items-center gap-4 rounded border border-rule-strong bg-panel px-3.5 py-2.5 shadow-plate">
      <button onClick={() => toggle(path, label)} aria-label={paused ? t.play : t.pause} className={`${btn} !w-10 !px-0`}>
        {paused ? <Play size={15} /> : <Pause size={15} />}
      </button>
      <div className="min-w-0 max-w-[220px]">
        <div className="truncate text-sm font-semibold text-cream">{label}</div>
        <div className="text-[13px] leading-[18px] text-engrave">{t.latest}</div>
      </div>
      <div
        role="slider"
        tabIndex={0}
        aria-label={t.position}
        aria-valuemin={0}
        aria-valuemax={Math.round(durationSec)}
        aria-valuenow={Math.round(timeSec)}
        aria-valuetext={`${clock(timeSec)} / ${clock(durationSec)}`}
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          seek((e.clientX - r.left) / r.width);
        }}
        onKeyDown={(e) => {
          if (!durationSec) return;
          if (e.key === "ArrowRight") (e.preventDefault(), seek((timeSec + 5) / durationSec));
          else if (e.key === "ArrowLeft") (e.preventDefault(), seek((timeSec - 5) / durationSec));
        }}
        className="flex min-w-[120px] flex-1 cursor-pointer gap-0.5 rounded-sm bg-well p-1 shadow-well focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream"
      >
        {Array.from({ length: SEGMENTS }, (_, i) => (
          <span key={i} className={`h-3 flex-1 rounded-[1px] ${i < lit ? "bg-cream" : "bg-row-hover"}`} />
        ))}
      </div>
      <span className="whitespace-nowrap font-mono text-xs tabular-nums text-body">
        {clock(timeSec)} / {durationSec ? clock(durationSec) : "–:––"}
      </span>
      <button onClick={stop} aria-label={t.close} className={`${btnSm} !w-9 !px-0`}>
        <X size={15} />
      </button>
    </section>
  );
}
