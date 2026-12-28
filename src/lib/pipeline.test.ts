import { describe, expect, it } from "vitest";
import type { ProjectInfo, SongMeta, SongStatus, Workspace } from "../types";
import { activeBoard, addBoard, addColumn, boardOfSong, canRemoveColumn, cardMoves, COLUMN_COLORS, columnColor, columnOf, columnTint, crewMovedAway, DEFAULT_BOARD_ID, defaultPipeline, dropTakesSong, filterSongs, groupSongs, moveCard, moveCardFromBoard, moveColumn, moveSongToBoard, pipelineEmptyState, recolorColumn, recolorSong, removeBoard, removeColumn, renameBoard, renameColumn, resolveBoards, resolvePipeline, setActiveBoard, sortBy, stageColor } from "./pipeline";
import { lastSaveMs } from "./songs";

const NOW = Date.UTC(2026, 9, 14);
const song = (name: string, daysAgo = 1, bpm: number | null = null) =>
  ({ path: `/p/${name}.flp`, name, modifiedAtMs: NOW - daysAgo * 864e5, backups: [], tempoBpm: bpm }) as unknown as ProjectInfo;
const ws = (songs: Workspace["songs"] = {}, pipeline?: Workspace["pipeline"]): Workspace => ({ version: 2, songs, albums: [], people: [], pipeline });
const names = (w: Workspace, list: ProjectInfo[]) => groupSongs(list, w).map((g) => [g.column.name, g.songs.map((s) => s.name)]);

const A = song("A", 1);
const B = song("B", 2);
const C = song("C", 3);
const all = [A, B, C];

describe("pipeline model", () => {
  it("defaults to one column per stage, songs most recently saved first", () => {
    const w = ws({ "/p/A.flp": { status: "creation" }, "/p/B.flp": { status: "creation" } });
    expect(names(w, all)).toEqual([
      ["Unsorted", ["C"]],
      ["Creation", ["A", "B"]],
      ["Production", []],
      ["Prep", []],
      ["Release", []],
      ["Promotion", []],
    ]);
  });

  it("repairs a broken config: every stage keeps a column, bad entries dropped", () => {
    const cfg = resolvePipeline(
      ws({}, {
        columns: [
          { id: "x", name: "  Mixing   room ", stage: "production" },
          { id: "x", name: "dup", stage: "prep" },
          { id: "y", name: "Bad", stage: "nope" as never },
        ],
        order: { x: ["/p/A.flp", 3 as never], gone: ["/p/B.flp"] },
      }),
    );
    expect(cfg.columns.map((c) => [c.name, c.stage])).toEqual([
      ["Unsorted", null],
      ["Creation", "creation"],
      ["Mixing room", "production"],
      ["Prep", "prep"],
      ["Release", "release"],
      ["Promotion", "promotion"],
    ]);
    expect(cfg.order).toEqual({ x: ["/p/A.flp"] });
  });

  it("a rename shows in every view (one model)", () => {
    const w = renameColumn(ws({ "/p/A.flp": { status: "production" } }), "production", "Studio");
    const groups = groupSongs(all, w);
    expect(groups[2].column.name).toBe("Studio");
    expect(groups.flatMap((g) => g.songs.map((song) => ({ song, column: g.column }))).find((r) => r.song.name === "A")!.column.name).toBe("Studio");
    expect(renameColumn(w, "production", "   ")).toBe(w);
  });

  it("adds a column after its stage's last column; moving a card into it sets that stage", () => {
    let w = addColumn(ws(), "Mixing", "production", "mix");
    expect(resolvePipeline(w).columns.map((c) => c.id)).toEqual(["unsorted", "creation", "production", "mix", "prep", "release", "promotion"]);
    w = moveCard(w, all, "/p/A.flp", "mix", null, NOW);
    expect(w.songs["/p/A.flp"]).toMatchObject({ status: "production", column: "mix", stagePending: true, stageUpdatedAtMs: NOW });
    expect(columnOf(w.songs["/p/A.flp"], resolvePipeline(w)).name).toBe("Mixing");
  });

  it("reordering within a stage never marks a stage change for the crew", () => {
    let w = addColumn(ws({ "/p/A.flp": { status: "production", stageBaseAt: "v1" } }), "Mixing", "production", "mix");
    w = moveCard(w, all, "/p/A.flp", "mix", null, NOW);
    expect(w.songs["/p/A.flp"]).toEqual({ status: "production", stageBaseAt: "v1", column: "mix" });
  });

  it("hand-sorted card order is kept per column", () => {
    let w = ws({ "/p/A.flp": { status: "creation" }, "/p/B.flp": { status: "creation" }, "/p/C.flp": { status: "creation" } });
    expect(names(w, all)[1]).toEqual(["Creation", ["A", "B", "C"]]);
    w = moveCard(w, all, "/p/C.flp", "creation", "/p/A.flp");
    expect(names(w, all)[1]).toEqual(["Creation", ["C", "A", "B"]]);
    w = moveCard(w, all, "/p/C.flp", "creation", null);
    expect(names(w, all)[1]).toEqual(["Creation", ["A", "B", "C"]]);
    // A new song (not hand-sorted yet) goes after the sorted ones.
    const D = song("D", 0);
    w = { ...w, songs: { ...w.songs, "/p/D.flp": { status: "creation" } } };
    expect(names(w, [...all, D])[1]).toEqual(["Creation", ["A", "B", "C", "D"]]);
  });

  it("a drop that changes nothing leaves the workspace alone (no column pinned, no hand-sort)", () => {
    const w = ws({ "/p/A.flp": { status: "creation" }, "/p/B.flp": { status: "creation" } });
    expect(names(w, all)[1]).toEqual(["Creation", ["A", "B"]]);
    // On itself, before its own follower, or at the end when it's already last.
    expect(moveCard(w, all, "/p/A.flp", "creation", "/p/A.flp")).toBe(w);
    expect(moveCard(w, all, "/p/A.flp", "creation", "/p/B.flp")).toBe(w);
    expect(moveCard(w, all, "/p/B.flp", "creation", null)).toBe(w);
    // A real move still lands.
    expect(names(moveCard(w, all, "/p/B.flp", "creation", "/p/A.flp"), all)[1]).toEqual(["Creation", ["B", "A"]]);
    // Same spot in another column of the same stage is a move (the pin changes).
    const two = addColumn(w, "Mixing", "creation", "mix");
    expect(moveCard(two, all, "/p/A.flp", "mix", null)).not.toBe(two);
  });

  it("a stage changed elsewhere (drawer, crewmate) moves the song to that stage's first column", () => {
    let w = addColumn(ws(), "Mixing", "production", "mix");
    w = moveCard(w, all, "/p/A.flp", "mix", null, NOW);
    w = { ...w, songs: { ...w.songs, "/p/A.flp": { ...w.songs["/p/A.flp"], status: "prep" } } };
    expect(columnOf(w.songs["/p/A.flp"], resolvePipeline(w)).id).toBe("prep");
  });

  it("removing a column: songs keep their stage and move to the stage's other column; the last column of a stage stays", () => {
    let w = addColumn(ws(), "Mixing", "production", "mix");
    w = moveCard(w, all, "/p/A.flp", "mix", null, NOW);
    const cfg = resolvePipeline(w);
    expect(canRemoveColumn(cfg, "mix")).toBe(true);
    expect(canRemoveColumn(cfg, "creation")).toBe(false);
    expect(removeColumn(w, "creation")).toBe(w);
    const after = removeColumn(w, "mix");
    expect(after.songs["/p/A.flp"]).toMatchObject({ status: "production", column: "production" });
    expect(names(after, all)[2]).toEqual(["Production", ["A"]]);
    expect(resolvePipeline(after).order.mix).toBeUndefined();
  });

  it("hand-sorted lists only keep songs still in that column", () => {
    let w = ws({ "/p/A.flp": { status: "creation" }, "/p/B.flp": { status: "creation" } });
    w = moveCard(w, all, "/p/B.flp", "creation", "/p/A.flp");
    expect(resolvePipeline(w).order.creation).toEqual(["/p/B.flp", "/p/A.flp"]);
    // B moves to Prep elsewhere (drawer, crewmate); the next board edit drops it from Creation's list.
    w = { ...w, songs: { ...w.songs, "/p/B.flp": { status: "prep" } } };
    w = moveCard(w, all, "/p/C.flp", "prep", null);
    expect(resolvePipeline(w).order.creation).toEqual(["/p/A.flp"]);
    // A song no longer on the board (archived, deleted) is dropped too.
    w = moveCard(w, [B, C], "/p/C.flp", "prep", "/p/B.flp");
    expect(resolvePipeline(w).order.creation).toBeUndefined();
  });

  it("columns can be reordered", () => {
    const w = moveColumn(ws(), "promotion", 0);
    expect(resolvePipeline(w).columns[0].id).toBe("promotion");
    expect(moveColumn(w, "nope", 1)).toBe(w);
  });

  it("one filter and one sort for every view; a view's sort never touches the board", () => {
    const w = ws({ "/p/A.flp": { status: "creation", tags: ["dark"] }, "/p/B.flp": { status: "prep", key: "Am" } });
    expect(filterSongs(all, w, "#dark").map((s) => s.name)).toEqual(["A"]);
    expect(filterSongs(all, w, "am").map((s) => s.name)).toEqual(["B"]);
    let i = 0;
    const rows = groupSongs(all, w).flatMap((g) => g.songs.map((song) => ({ song, boardIndex: i++ })));
    const fields = (r: (typeof rows)[number]) => ({ name: r.song.name, saved: lastSaveMs(r.song), bpm: r.song.tempoBpm, key: w.songs[r.song.path]?.key ?? "", boardIndex: r.boardIndex });
    expect(rows.map((r) => r.song.name)).toEqual(["C", "A", "B"]);
    expect(sortBy(rows, fields, "name", -1).map((r) => r.song.name)).toEqual(["C", "B", "A"]);
    expect(sortBy(rows, fields, "saved", -1).map((r) => r.song.name)).toEqual(["A", "B", "C"]);
    expect(groupSongs(all, w).map((g) => g.songs.map((s) => s.name)).flat()).toEqual(["C", "A", "B"]);
  });

  it("default ids match the stages, so an untouched workspace needs no stored config", () => {
    expect(defaultPipeline().columns.map((c) => c.id)).toEqual(["unsorted", "creation", "production", "prep", "release", "promotion"]);
  });

  it("default column names follow the language; renamed ones stay", async () => {
    const { applyLang } = await import("../i18n");
    const w = ws({}, { columns: [{ id: "a", name: "Création", stage: "creation" }, { id: "b", name: "Studio", stage: "production" }], order: {} });
    applyLang("en");
    expect(resolvePipeline(w).columns.find((c) => c.id === "a")!.name).toBe("Creation");
    expect(resolvePipeline(w).columns.find((c) => c.id === "b")!.name).toBe("Studio");
    applyLang("fr");
    expect(resolvePipeline(w).columns.find((c) => c.id === "a")!.name).toBe("Création");
    applyLang("en");
  });
});

describe("cardMoves", () => {
  const groups = [
    { column: { id: "a", name: "Ideas" }, items: [{ key: "1" }, { key: "2" }, { key: "3" }] },
    { column: { id: "b", name: "Mix" }, items: [{ key: "4" }] },
    { column: { id: "c", name: "Out" }, items: [] },
  ];

  it("offers up, down and every other column", () => {
    expect(cardMoves(groups, "2")).toEqual([
      { id: "up", kind: "up", columnId: "a", beforeKey: "1" },
      { id: "down", kind: "down", columnId: "a", beforeKey: null },
      { id: "column:b", kind: "column", columnId: "b", name: "Mix", beforeKey: null },
      { id: "column:c", kind: "column", columnId: "c", name: "Out", beforeKey: null },
    ]);
  });

  it("moves down before the card after the next one", () => {
    expect(cardMoves(groups, "1").find((m) => m.kind === "down")?.beforeKey).toBe("3");
  });

  it("has no up for the first card, no down for the last, neither for a lone card", () => {
    expect(cardMoves(groups, "1").some((m) => m.kind === "up")).toBe(false);
    expect(cardMoves(groups, "3").some((m) => m.kind === "down")).toBe(false);
    expect(cardMoves(groups, "4").map((m) => m.id)).toEqual(["column:a", "column:c"]);
  });

  it("offers only other columns while reordering is off", () => {
    expect(cardMoves(groups, "2", false).map((m) => m.id)).toEqual(["column:b", "column:c"]);
  });

  it("knows nothing about a card that isn't on the board", () => {
    expect(cardMoves(groups, "nope")).toEqual([]);
  });
});

describe("a crewmate's move does not refile your board", () => {
  const cfg = () => resolvePipeline(ws());
  const colFor = (stage: SongStatus | null) => cfg().columns.find((c) => c.stage === stage)!;

  it("keeps your column when the crew changed the stage", () => {
    const mine = colFor("production");
    // You filed it under a Production column; a crewmate moved it to Release.
    const meta = { status: "release", column: mine.id, stageMovedBy: "someone-else", shared: true } as SongMeta;
    expect(columnOf(meta, cfg()).id).toBe(mine.id);
  });

  it("says which stage the crew moved it to", () => {
    const mine = colFor("production");
    const meta = { status: "release", column: mine.id, stageMovedBy: "someone-else" } as SongMeta;
    expect(crewMovedAway(meta, mine)).toBe("release");
  });

  it("says nothing once your column matches again", () => {
    const col = colFor("release");
    const meta = { status: "release", column: col.id, stageMovedBy: "someone-else" } as SongMeta;
    expect(crewMovedAway(meta, col)).toBeNull();
  });

  it("still follows the stage when the move was yours", () => {
    // moveCard clears stageMovedBy, so your own move must refile normally.
    const mine = colFor("production");
    const meta = { status: "release", column: mine.id } as SongMeta;
    expect(columnOf(meta, cfg()).stage).toBe("release");
    expect(crewMovedAway(meta, mine)).toBeNull();
  });
});

describe("separate pipelines", () => {
  const w = (over: Partial<Workspace> = {}): Workspace => ({ ...ws(), ...over }) as Workspace;

  it("migrates a workspace from before pipelines existed", () => {
    // The single pipeline the user already arranged becomes board one —
    // losing their columns on upgrade would be unforgivable.
    const legacy = renameColumn(ws(), "production", "Studio");
    const { active, boards } = resolveBoards(legacy);
    expect(boards).toHaveLength(1);
    expect(boards[0].id).toBe(DEFAULT_BOARD_ID);
    expect(active).toBe(DEFAULT_BOARD_ID);
    expect(boards[0].config.columns.find((c) => c.stage === "production")!.name).toBe("Studio");
  });

  it("never returns an empty set, or an active id that isn't there", () => {
    const broken = w({ pipelines: { active: "ghost", boards: [] } });
    const { active, boards } = resolveBoards(broken);
    expect(boards.length).toBeGreaterThan(0);
    expect(boards.some((b) => b.id === active)).toBe(true);
  });

  it("adds, renames and switches", () => {
    let x = addBoard(ws(), "Beats", "beats");
    expect(resolveBoards(x).boards.map((b) => b.name)).toContain("Beats");
    x = renameBoard(x, "beats", "Instrus");
    expect(resolveBoards(x).boards.find((b) => b.id === "beats")!.name).toBe("Instrus");
    x = setActiveBoard(x, "beats");
    expect(activeBoard(x).id).toBe("beats");
  });

  it("edits columns on the ACTIVE pipeline only", () => {
    // The whole seam: every column mutator goes through resolvePipeline and
    // withPipeline, so it must land on the board being looked at.
    let x = addBoard(ws(), "Beats", "beats");
    x = setActiveBoard(x, "beats");
    x = renameColumn(x, "production", "Drums");
    const boards = resolveBoards(x).boards;
    expect(boards.find((b) => b.id === "beats")!.config.columns.find((c) => c.stage === "production")!.name).toBe("Drums");
    expect(boards.find((b) => b.id === DEFAULT_BOARD_ID)!.config.columns.find((c) => c.stage === "production")!.name).not.toBe("Drums");
  });

  it("puts songs from before pipelines on the first board", () => {
    const boards = resolveBoards(ws()).boards;
    expect(boardOfSong(undefined, boards)).toBe(boards[0].id);
    expect(boardOfSong({ pipeline: "ghost" } as SongMeta, boards)).toBe(boards[0].id);
  });

  it("moves a song to another pipeline and drops its column pin", () => {
    // Column ids belong to the board it left; keeping the pin would point
    // at a column that doesn't exist on the new board.
    let x = addBoard(w({ songs: { "/p/A.flp": { status: "production", column: "production" } } }), "Beats", "beats");
    x = moveSongToBoard(x, "/p/A.flp", "beats");
    expect(x.songs["/p/A.flp"].pipeline).toBe("beats");
    expect(x.songs["/p/A.flp"].column).toBeUndefined();
  });

  it("lands a moved song in the other board's column for its stage", () => {
    // What the move menu and the drawer picker promise: it leaves one
    // pipeline and is VISIBLE on the other, not merely retagged.
    let x = addBoard(w({ songs: { "/p/A.flp": { status: "production", column: "production" } } }), "Beats", "beats");
    x = moveSongToBoard(x, "/p/A.flp", "beats");
    x = setActiveBoard(x, "beats");
    const song = { path: "/p/A.flp", name: "A" } as unknown as ProjectInfo;
    const holding = groupSongs([song], x).filter((g) => g.songs.length > 0);
    expect(holding).toHaveLength(1);
    expect(holding[0].column.stage).toBe("production");
  });

  it("drops a song from another pipeline into the column it was dropped on", () => {
    // The spring-loaded tab opens the other pipeline mid-drag, so the card
    // still in hand belongs to the board just left. moveCard alone refuses
    // it — it only knows the songs it was given — and the drop did nothing.
    let x = addBoard(w({ songs: { "/p/A.flp": { status: "creation" } } }), "Beats", "beats");
    x = setActiveBoard(x, "beats");
    const song = { path: "/p/A.flp", name: "A" } as unknown as ProjectInfo;
    const prep = resolvePipeline(x).columns.find((c) => c.stage === "prep")!;

    // moveCard on its own: the song is not on this board, so nothing moves.
    expect(moveCard(x, [], "/p/A.flp", prep.id)).toBe(x);

    const after = moveCardFromBoard(x, [song], "/p/A.flp", prep.id);
    expect(after.songs["/p/A.flp"].pipeline).toBe("beats");
    expect(columnOf(after.songs["/p/A.flp"], resolvePipeline(after)).id).toBe(prep.id);
  });

  it("gives a card its own colour, from the same palette as the columns", () => {
    const x = recolorSong(w({ songs: { "/p/A.flp": { status: "creation" } } }), "/p/A.flp", COLUMN_COLORS[2]);
    expect(x.songs["/p/A.flp"].color).toBe(COLUMN_COLORS[2]);
    // Cleared, not set to a blank: an absent colour is the uncoloured card.
    expect(recolorSong(x, "/p/A.flp", null).songs["/p/A.flp"].color).toBeUndefined();
  });

  it("leaves the workspace untouched on a colour that changes nothing", () => {
    // Same identity back, so a stray click never rewrites workspace.json.
    const base = w({ songs: { "/p/A.flp": { status: "creation" } } });
    expect(recolorSong(base, "/p/A.flp", null)).toBe(base);
    expect(recolorSong(base, "/p/missing.flp", COLUMN_COLORS[0])).toBe(base);
    expect(recolorSong(base, "/p/A.flp", "#ff0000")).toBe(base);
    const once = recolorSong(base, "/p/A.flp", COLUMN_COLORS[1]);
    expect(recolorSong(once, "/p/A.flp", COLUMN_COLORS[1])).toBe(once);
  });

  it("keeps a card's colour and its column apart", () => {
    // A column says where the song is; the colour is the user's own note.
    // Moving it between pipelines must not wash that off.
    let x = addBoard(w({ songs: { "/p/A.flp": { status: "creation" } } }), "Beats", "beats");
    x = recolorSong(x, "/p/A.flp", COLUMN_COLORS[3]);
    x = moveSongToBoard(x, "/p/A.flp", "beats");
    expect(x.songs["/p/A.flp"].color).toBe(COLUMN_COLORS[3]);
    expect(x.songs["/p/A.flp"].pipeline).toBe("beats");
  });

  it("takes a drop from the pipeline the card was dragged from", () => {
    // The reported bug: spring-loaded tab opens the other pipeline, you
    // drop, and the song snaps back. The guard asked only whether the key
    // was on THIS board — and after the switch it is not.
    expect(dropTakesSong("/p/A.flp", [], ["/p/A.flp", "/p/B.flp"])).toBe(true);
  });

  it("still refuses dropped text that is not a song", () => {
    expect(dropTakesSong("https://example.com", ["/p/A.flp"], ["/p/A.flp"])).toBe(false);
    expect(dropTakesSong("", ["/p/A.flp"], ["/p/A.flp"])).toBe(false);
  });

  it("keeps the old rule where there is nothing else to come from", () => {
    // The crew board passes no song list: its songs really are only the
    // ones on it, so a key from anywhere else is not a song it can take.
    expect(dropTakesSong("/p/A.flp", ["/p/A.flp"])).toBe(true);
    expect(dropTakesSong("/p/Z.flp", ["/p/A.flp"])).toBe(false);
  });

  it("keeps the last pipeline, and rehomes songs when one goes", () => {
    let x = addBoard(w({ songs: { "/p/A.flp": { status: "production" } } }), "Beats", "beats");
    x = moveSongToBoard(x, "/p/A.flp", "beats");
    x = removeBoard(x, "beats");
    // The song came back rather than vanishing with its board.
    expect(resolveBoards(x).boards).toHaveLength(1);
    expect(x.songs["/p/A.flp"].pipeline).toBe(DEFAULT_BOARD_ID);
    // And the one remaining board cannot be removed.
    expect(removeBoard(x, DEFAULT_BOARD_ID)).toBe(x);
  });

  it("still writes the legacy field, so an older build opens fine", () => {
    const x = renameColumn(addBoard(ws(), "Beats", "beats"), "production", "Studio");
    expect(x.pipeline?.columns.find((c) => c.stage === "production")!.name).toBe("Studio");
  });
});

describe("a new pipeline's columns", () => {
  it("starts with the default column per stage", () => {
    let x = addBoard(ws(), "Prods", "prods");
    x = setActiveBoard(x, "prods");
    const cfg = resolvePipeline(x);
    expect(cfg.columns.map((c) => c.stage)).toEqual(defaultPipeline().columns.map((c) => c.stage));
    expect(cfg.columns.map((c) => c.name)).toEqual(defaultPipeline().columns.map((c) => c.name));
  });

  it("switches to the pipeline it just created", () => {
    // Being left on the old board reads as nothing having happened.
    const x = addBoard(ws(), "Prods", "prods");
    expect(activeBoard(x).id).toBe("prods");
  });

  it("does not inherit another pipeline's renamed columns", () => {
    let x = renameColumn(ws(), "production", "Studio");
    x = addBoard(x, "Prods", "prods");
    x = setActiveBoard(x, "prods");
    expect(resolvePipeline(x).columns.map((c) => c.name)).not.toContain("Studio");
  });
});

describe("column colours", () => {
  const ws = (): Workspace => ({ songs: {}, albums: [], people: [] }) as unknown as Workspace;

  it("falls back to the stage ramp until a colour is set", () => {
    const cfg = resolvePipeline(ws());
    const first = cfg.columns[0];
    expect(columnColor(first)).toBe(stageColor(first.stage));
    expect(columnColor({ ...first, color: COLUMN_COLORS[0] })).toBe(COLUMN_COLORS[0]);
  });

  it("stores and clears a colour", () => {
    const base = ws();
    const id = resolvePipeline(base).columns[0].id;
    const painted = recolorColumn(base, id, COLUMN_COLORS[2]);
    expect(resolvePipeline(painted).columns[0].color).toBe(COLUMN_COLORS[2]);
    const cleared = recolorColumn(painted, id, null);
    expect(resolvePipeline(cleared).columns[0].color).toBeUndefined();
  });

  it("refuses a colour that is not on the palette", () => {
    // An arbitrary hex on a dark panel is one bad pick from unreadable, and
    // a stage colour would let a column impersonate a lifecycle stage.
    const base = ws();
    const id = resolvePipeline(base).columns[0].id;
    expect(recolorColumn(base, id, "#ff0000")).toBe(base);
    expect(recolorColumn(base, id, stageColor("prep"))).toBe(base);
  });

  it("changes nothing when there is nothing to change", () => {
    const base = ws();
    const id = resolvePipeline(base).columns[0].id;
    expect(recolorColumn(base, id, null)).toBe(base);
    expect(recolorColumn(base, "nope", COLUMN_COLORS[0])).toBe(base);
  });
});

describe("columnTint", () => {
  it("washes a palette colour at the given strength", () => {
    // #E8732A -> 232, 115, 42
    expect(columnTint(COLUMN_COLORS[0], 0.18)).toBe("rgba(232, 115, 42, 0.18)");
  });

  it("is transparent for a column with no colour of its own", () => {
    // An uncustomised column keeps the plain panel it has today.
    expect(columnTint(undefined, 0.18)).toBe("transparent");
  });

  it("is transparent for anything off the palette", () => {
    // Same guard as recolorColumn: no arbitrary hex reaches the UI.
    expect(columnTint("#ff0000", 0.18)).toBe("transparent");
    expect(columnTint(stageColor("prep"), 0.18)).toBe("transparent");
  });
});

describe("pipelineEmptyState", () => {
  it("sends an empty board to its own screen, not the library's", () => {
    // The reported bug: ten songs in the library, all on the other
    // pipeline, and this one said "link a folder" with no columns at all.
    expect(pipelineEmptyState({ total: 0, libraryTotal: 10, query: "" })).toBe("board");
  });

  it("keeps the library screen when there is genuinely nothing anywhere", () => {
    expect(pipelineEmptyState({ total: 0, libraryTotal: 0, query: "" })).toBe("library");
  });

  it("says nothing when the pipeline has songs", () => {
    expect(pipelineEmptyState({ total: 3, libraryTotal: 10, query: "" })).toBe(null);
  });

  it("leaves a search with no hits to the views", () => {
    // Not an empty pipeline — an empty result. Replacing it with
    // "move songs here" would be a lie about why the board looks bare.
    expect(pipelineEmptyState({ total: 4, libraryTotal: 10, query: "zzz" })).toBe(null);
    expect(pipelineEmptyState({ total: 0, libraryTotal: 10, query: "  " })).toBe("board");
  });

  it("treats a source without a library count as the whole library", () => {
    // The crew board: its songs ARE everything it knows about.
    expect(pipelineEmptyState({ total: 0, query: "" })).toBe("library");
  });
});
