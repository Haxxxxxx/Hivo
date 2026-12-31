import { beatProducer, beatSongName } from "../../lib/beatSong";
import { useAppStore } from "../../store/useAppStore";
import { useDigger } from "../../store/useDigger";
import type { BeatFile } from "../../types";

/** "Start a song from this beat": the New song modal, prefilled. Once the
 * song exists, the beat's note and phone memos move to it and a producer
 * credit is offered (src/store/beatToSong.ts). The beat file is never touched. */
export function startSongFromBeat(beat: BeatFile) {
  const app = useAppStore.getState();
  const producer = beatProducer(beat, useDigger.getState().leads, app.workspace.leadBeats, app.workspace.people);
  app.openNewProject({ status: "creation", name: beatSongName(beat.name), fromBeat: { path: beat.path, name: beat.name, producer } });
}
