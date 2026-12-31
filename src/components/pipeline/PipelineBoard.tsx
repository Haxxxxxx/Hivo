import { Fragment } from "react";
import { ChevronRight } from "lucide-react";
import { useCollapsed, usePipelineView } from "../../store/usePipelineView";
import { columnColor, columnTint, pipelineEmptyState } from "../../lib/pipeline";
import { DawBadge, StatusDot } from "../../ui";
import { AddColumn, beforeKeyFor, CardColor, CardTitle, ColumnHeader, ConflictDot, CrewMovedMark, DropLine, MoveMenu, SourceError, startSongDrag, T_PIPELINE, usePipelineDrop } from "./shared";
import { useSource } from "./source";
import { tr } from "../../i18n";

/** Kanban: one column per pipeline column. Drag cards between and within
 * columns; where columns are editable, drag a header to reorder them. */
export function PipelineBoard() {
  const source = useSource();
  const { groups, query, scope } = source;
  const collapsed = useCollapsed(scope, "board");
  const toggleCollapsed = usePipelineView((s) => s.toggleCollapsed);
  const dnd = usePipelineDrop();

  // Nothing in the LIBRARY: one line instead of six empty columns, with
  // columns still editable (AddColumn renders nothing where they aren't).
  //
  // An empty BOARD is a different thing: its columns have to stay on screen.
  // They are what you drop onto, and the proof a new pipeline got the
  // default set.
  const empty = pipelineEmptyState(source);
  if (empty === "library") {
    return (
      <>
        <SourceError />
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center text-sm text-engrave">
          <span>{scope === "crew" ? tr(T_PIPELINE).emptyCrew : tr(T_PIPELINE).emptyMine}</span>
          {scope !== "crew" && <AddColumn compact />}
        </div>
      </>
    );
  }

  return (
    <>
      <SourceError />
      {empty === "board" && <p className="pb-3 text-sm text-engrave">{tr(T_PIPELINE).emptyBoard}</p>}
      <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto pb-4" onDragEnd={dnd.end}>
        {groups.map(({ column, items }, colIndex) => {
          const isCollapsed = collapsed.includes(column.id);
          const active = dnd.spot?.columnId === column.id || dnd.columnOver === column.id;
          return (
            <section
              key={column.id}
              aria-label={column.name}
              onDragOver={(e) => dnd.over(e, column.id, null)}
              onDragLeave={dnd.leave}
              onDrop={(e) => dnd.drop(e, column.id, colIndex)}
              // A column's own colour washes it down its whole height.
              // Skipped while a card is dragged over: the drop state wins.
              style={active || !column.color ? undefined : { backgroundColor: columnTint(column.color, 0.07) }}
              className={`flex flex-col gap-2 rounded ${isCollapsed ? "w-11 shrink-0" : "min-w-[150px] flex-1 basis-0"} ${active ? "bg-raised" : ""}`}
            >
              {isCollapsed ? (
                <button
                  onClick={() => toggleCollapsed(scope, "board", column.id)}
                  aria-label={tr(T_PIPELINE).expand(column.name)}
                  aria-expanded={false}
                  className="flex flex-1 flex-col items-center gap-2 rounded border border-rule bg-panel py-2.5 text-engrave hover:text-cream"
                >
                  <ChevronRight size={13} />
                  <StatusDot color={columnColor(column)} glow={false} />
                  <span className="text-xs text-cream [writing-mode:vertical-rl]">{column.name}</span>
                  <span className="font-mono text-xs">{items.length}</span>
                </button>
              ) : (
                <>
                  {/* The stage's colour is the line under its name: never
                      colour alone, the name sits on it. */}
                  <div className="border-b-2" style={{ borderColor: columnColor(column) }}>
                    <ColumnHeader column={column} count={items.length} view="board" collapsed={false} className="flex min-h-8 flex-col justify-center" />
                  </div>
                  {/* overflow-x pinned: a column scrolls its cards up and
                      down, never sideways. Left to itself CSS turns the
                      other axis to auto alongside overflow-y. */}
                  <div className="flex flex-1 flex-col gap-2 overflow-y-auto overflow-x-hidden pb-1">
                    {items.map((item, i) => (
                      <Fragment key={item.key}>
                        {dnd.spot?.columnId === column.id && dnd.spot.beforeKey === item.key && <DropLine />}
                        <div onDragOver={(e) => dnd.over(e, column.id, query ? null : beforeKeyFor(e, items, i))}>
                          {/* The card is a mouse target; the title button and the
                              move menu are its keyboard controls. */}
                          <div
                            draggable
                            onDragStart={(e) => startSongDrag(e, item.key)}
                            onClick={item.open}
                            // Its own colour washes the card and edges it on
                            // the left. Skipped while selected: that state
                            // has to stay legible.
                            style={
                              item.color && !item.selected
                                ? { backgroundColor: columnTint(item.color, 0.12), borderColor: columnTint(item.color, 0.5), borderLeftWidth: 3, borderLeftColor: item.color }
                                : undefined
                            }
                            className={`group/card relative flex cursor-grab flex-col gap-1 rounded border bg-panel p-3 shadow-plate active:cursor-grabbing ${
                              item.selected ? "border-cream" : "border-rule hover:border-rule-strong"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-1.5">
                              <span className="flex min-w-0 items-center gap-1.5">
                                <CardTitle item={item} className="!whitespace-normal break-words text-sm" />
                                <ConflictDot on={item.conflict} />
                                <CrewMovedMark stage={item.crewMoved} />
                              </span>
                              {item.badge && <DawBadge short={item.badge.short} label={item.badge.label} />}
                              {item.mark}
                            </div>
                            {item.card}
                            {/* The card's colour and "move to": in the corner, off the title's line. */}
                            <span className="absolute bottom-2 right-2 flex items-center gap-0.5">
                              <CardColor item={item} />
                              <MoveMenu item={item} />
                            </span>
                          </div>
                        </div>
                      </Fragment>
                    ))}
                    {dnd.spot?.columnId === column.id && dnd.spot.beforeKey === null && items.length > 0 && <DropLine />}
                  </div>
                </>
              )}
            </section>
          );
        })}
        {/* The crew page has it in the strip above the board. */}
        {scope !== "crew" && <AddColumn />}
      </div>
    </>
  );
}
