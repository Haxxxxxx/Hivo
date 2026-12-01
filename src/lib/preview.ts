import { useEffect, useRef, useState } from "react";
import { audioSrc } from "./tauri";

/** Plays a song's newest mixdown without opening the DAW, one at a time.
 *
 * Every app in this category leads with this — "waste time opening projects
 * just to hear them" is a competitor's own headline — and Hivo had it only
 * inside the drawer, a click deep, as a raw `<audio controls>`.
 *
 * Deliberately smaller than the Digger's `LocalPlayer`: a list row has no
 * space for a seek bar or a duration, and wiring one per row would mean a
 * media element per song. This keeps exactly one element alive. */
export function usePreview() {
  const el = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);

  // A view can be left while a mixdown plays; nothing else stops it.
  useEffect(
    () => () => {
      el.current?.pause();
      el.current = null;
    },
    [],
  );

  function stop() {
    el.current?.pause();
    el.current = null;
    setPlaying(null);
  }

  function toggle(path: string) {
    if (playing === path) return stop();
    el.current?.pause();
    const audio = new Audio(audioSrc(path));
    audio.onended = () => setPlaying(null);
    // A moved or unreadable file just stops: the row already flags a missing
    // mixdown, and a dialog over a list of songs would be worse than silence.
    audio.onerror = () => setPlaying(null);
    el.current = audio;
    void audio
      .play()
      .then(() => setPlaying(path))
      .catch(() => setPlaying(null));
  }

  return { playing, toggle, stop };
}
