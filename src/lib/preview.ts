import { create } from "zustand";
import { audioSrc } from "./tauri";

// Hearing a song's newest mixdown without opening the DAW: one at a time,
// from a row's play button, with the bar at the bottom of Songs showing
// where it is. One media element for the whole app, never one per row.

interface PreviewState {
  /** The file loaded in the player (playing or paused), or none. */
  path: string | null;
  /** The song it belongs to, for the bar. */
  label: string;
  paused: boolean;
  timeSec: number;
  /** 0 until the file says how long it is. */
  durationSec: number;
  /** Play this file; the one playing pauses, the paused one resumes. */
  toggle: (path: string, label: string) => void;
  /** Jump to a point, 0 to 1. */
  seek: (fraction: number) => void;
  stop: () => void;
}

let audio: HTMLAudioElement | null = null;

export const usePreview = create<PreviewState>((set, get) => {
  const idle = { path: null, label: "", paused: false, timeSec: 0, durationSec: 0 };
  const drop = () => {
    if (!audio) return;
    audio.onended = audio.onerror = audio.ontimeupdate = audio.ondurationchange = null;
    audio.pause();
    audio = null;
  };
  return {
    ...idle,
    toggle: (path, label) => {
      if (get().path === path && audio) {
        if (audio.paused) void audio.play().then(() => set({ paused: false })).catch(() => get().stop());
        else (audio.pause(), set({ paused: true }));
        return;
      }
      drop();
      const el = new Audio(audioSrc(path));
      audio = el;
      el.onended = () => get().stop();
      // A moved or unreadable file just stops: the row already says when a
      // mixdown is missing, and a dialog over a list would be worse.
      el.onerror = () => get().stop();
      el.ontimeupdate = () => set({ timeSec: el.currentTime });
      el.ondurationchange = () => set({ durationSec: Number.isFinite(el.duration) ? el.duration : 0 });
      set({ ...idle, path, label });
      void el.play().catch(() => audio === el && get().stop());
    },
    seek: (fraction) => {
      if (!audio || !get().durationSec) return;
      audio.currentTime = Math.max(0, Math.min(1, fraction)) * get().durationSec;
      set({ timeSec: audio.currentTime });
    },
    stop: () => {
      drop();
      set(idle);
    },
  };
});

/** "0:42" from seconds. */
export function clock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
