import { useMemo } from "react";
import { useAppStore } from "../../store/useAppStore";
import { announceStage } from "../../store/stageMoves";
import { boardOfSong, canRemoveColumn, crewMovedAway, groupSongs, resolveBoards, resolvePipeline } from "../../lib/pipeline";
import { formatDate } from "../../lib/format";
import { kitCell } from "../../lib/kitState";
import { dawOf } from "../../lib/daws";
import { formatBpm, lastSaveMs } from "../../lib/songs";
import type { ProjectInfo, Workspace } from "../../types";
import { useVisibleSongs } from "../LibraryView";
import { KitText, MixdownText } from "../../ui";
import type { PipelineItem, PipelineSource } from "./source";

// Your pipeline: your songs and your columns (workspace.json).

/** A board card under its title: when it was saved and its tempo, the
 * mixdown, and from Prep on where its Launch Kit stands. */
function Card({ song, workspace }: { song: ProjectInfo; workspace: Workspace }) {
  const kit = kitCell(song, workspace.songs[song.path], workspace.albums);
  return (
    <>
      <span className="text-[13px] leading-[18px] text-engrave">
        {formatDate(lastSaveMs(song))}
        {song.tempoBpm ? `, ${formatBpm(song.tempoBpm)} BPM` : ""}
      </span>
      <MixdownText project={song} />
      {kit && <KitText state={kit} prefixed />}
    </>
  );
}

/** `filter`: the songs the Songs page's filters let through (search, tags,
 * release…), shared with the table. Left out, every song shows. */
export function useMineSource(filter?: { shown: ProjectInfo[]; active: boolean }): PipelineSource {
  const songs = useVisibleSongs();
  const workspace = useAppStore((s) => s.workspace);
  const detailPath = useAppStore((s) => s.detailPath);
  const openDetail = useAppStore((s) => s.openDetail);
  const openNewProject = useAppStore((s) => s.openNewProject);
  const rename = useAppStore((s) => s.renamePipelineColumn);
  const add = useAppStore((s) => s.addPipelineColumn);
  const remove = useAppStore((s) => s.removePipelineColumn);
  const recolor = useAppStore((s) => s.recolorPipelineColumn);
  const recolorCard = useAppStore((s) => s.recolorSong);
  const moveColumn = useAppStore((s) => s.movePipelineColumn);
  const moveCard = useAppStore((s) => s.movePipelineCard);
  const moveCardFromBoard = useAppStore((s) => s.movePipelineCardFromBoard);
  const setActiveBoardAction = useAppStore((s) => s.setActivePipelineBoard);
  const addBoardAction = useAppStore((s) => s.addPipelineBoard);
  const renameBoardAction = useAppStore((s) => s.renamePipelineBoard);
  const removeBoardAction = useAppStore((s) => s.removePipelineBoard);
  const moveSongToBoardAction = useAppStore((s) => s.moveSongToPipelineBoard);
  const shownSongs = filter?.shown;
  const filtered = filter?.active ?? false;

  return useMemo(() => {
    const cfg = resolvePipeline(workspace);
    // Each pipeline shows only its own songs. Anything from before
    // pipelines existed has no board and belongs to the first one, so it
    // stays visible instead of disappearing on upgrade.
    const { active, boards } = resolveBoards(workspace);
    const onThisBoard = songs.filter((s) => boardOfSong(workspace.songs[s.path], boards) === active);
    const item = (song: ProjectInfo): PipelineItem => {
      const meta = workspace.songs[song.path];
      const daw = dawOf(song);
      return {
        key: song.path,
        title: song.name,
        badge: { short: daw.short, label: daw.label },
        savedMs: lastSaveMs(song),
        bpm: song.tempoBpm,
        musicalKey: meta?.key ?? "",
        tags: meta?.tags ?? [],
        conflict: !!meta?.stageConflict,
        color: meta?.color,
        card: <Card song={song} workspace={workspace} />,
        extra: <MixdownText project={song} />,
        open: () => openDetail(detailPath === song.path ? null : song.path),
        selected: detailPath === song.path,
      };
    };
    const pass = shownSongs ? new Set(shownSongs.map((s) => s.path)) : null;
    const shown = pass ? onThisBoard.filter((s) => pass.has(s.path)) : onThisBoard;
    const groups = groupSongs(shown, workspace, cfg).map((g) => ({
      column: g.column,
      // crewMovedAway needs the column the card actually sits in, which the
      // item builder doesn't see.
      items: g.songs.map((s) => ({ ...item(s), crewMoved: crewMovedAway(workspace.songs[s.path], g.column) })),
    }));
    return {
      scope: "mine",
      // The views only ask whether something narrows the list: then a drop
      // changes the column and never the order, and columns can't be added.
      query: filtered ? "*" : "",
      total: onThisBoard.length,
      shown: shown.length,
      libraryTotal: songs.length,
      editable: true,
      groups,
      boards: {
        active,
        list: boards.map((b) => ({
          id: b.id,
          name: b.name,
          count: songs.filter((s) => boardOfSong(workspace.songs[s.path], boards) === b.id).length,
        })),
        setActive: setActiveBoardAction,
        add: addBoardAction,
        rename: renameBoardAction,
        remove: removeBoardAction,
      },
      moveToBoard: moveSongToBoardAction,
      knownSongs: songs.map((s) => s.path),
      recolorCard,
      canRemove: (id) => canRemoveColumn(cfg, id),
      rename,
      add,
      remove,
      recolor,
      moveColumn,
      // This pipeline's full song list, so hidden (filtered) songs keep
      // their order and a move never reorders another board.
      moveCard: (key, columnId, beforeKey) => {
        // A song already here moves within this pipeline. One still on the
        // pipeline you dragged it from (the tab sprang open mid-drag) joins
        // this one and lands where you dropped it. Its own row has to be in
        // the list, or the placement has nothing to order it in.
        if (!onThisBoard.some((s) => s.path === key)) {
          const song = songs.find((s) => s.path === key);
          if (song) moveCardFromBoard([...onThisBoard, song], key, columnId, beforeKey);
          return;
        }
        // Where it sits now, to offer the way back when its stage changes.
        const home = groups.find((g) => g.items.some((i) => i.key === key));
        const at = home ? home.items.findIndex((i) => i.key === key) : -1;
        const next = home?.items[at + 1]?.key ?? null;
        const to = cfg.columns.find((c) => c.id === columnId);
        moveCard(onThisBoard, key, columnId, beforeKey);
        if (home && to && (home.column.stage ?? null) !== (to.stage ?? null)) {
          announceStage([key], to.stage ?? undefined, () => useAppStore.getState().movePipelineCard(onThisBoard, key, home.column.id, next));
        }
      },
      newSong: () => openNewProject({ status: "creation" }),
    } satisfies PipelineSource;
  }, [songs, shownSongs, filtered, workspace, detailPath, openDetail, openNewProject, rename, add, remove, moveColumn, moveCard, setActiveBoardAction, addBoardAction, renameBoardAction, removeBoardAction, moveSongToBoardAction, moveCardFromBoard, recolor, recolorCard]);
}
