import { Fragment } from "react";
import { ChevronRight } from "lucide-react";
import { useCollapsed, usePipelineView } from "../../store/usePipelineView";
import { columnColor, pipelineEmptyState } from "../../lib/pipeline";
import { StatusDot } from "../ui";
import { AddColumn, beforeKeyFor, CardColor, CardTitle, ColumnHeader, ConflictDot, CrewMovedMark, DropLine, MoveMenu, SourceError, startSongDrag, T_PIPELINE, usePipelineDrop } from "./shared";
import { useSource } from "./source";
import { columnTint } from "../../lib/pipeline";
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
  // An empty BOARD is a different thing and used to get this same screen,
  // which was wrong twice over: it told someone with ten songs to go link
  // a folder, and it hid the columns of the pipeline they had just made,
  // so a new pipeline looked like it had come up blank. Its columns have
  // to stay on screen — they are what you drop onto, and the proof the
  // board got the default set.
  const empty = pipelineEmptyState(source);
  if (empty === "library") {
    return (
      <>
        <SourceError />
        <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center text-sm text-engrave">
          <span>{scope === "crew" ? tr(T_PIPELINE).emptyCrew : tr(T_PIPELINE).emptyMine}</span>
          <AddColumn compact />
        </div>
      </>
    );
  }

  return (
    <>
      <SourceError />
      {empty === "board" && (
        <p className="px-6 pt-3 text-sm text-engrave">{tr(T_PIPELINE).emptyBoard}</p>
      )}
      <div className="flex flex-1 gap-3 overflow-x-auto p-4" onDragEnd={dnd.end}>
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
              // The colour also edges the column, so it reads down the whole
              // height rather than only at the top. Skipped while a card is
              // dragged over: the orange drop state has to win.
              style={
                active || !column.color
                  ? undefined
                  : { backgroundColor: columnTint(column.color, 0.07), borderColor: columnTint(column.color, 0.45) }
              }
              className={`flex flex-col rounded-lg border ${isCollapsed ? "w-11 shrink-0" : "min-w-[190px] flex-1 basis-0"} ${
                active ? "border-orange-400/50 bg-orange-500/[0.05]" : "border-rule bg-panel"
              }`}
            >
              {isCollapsed ? (
                <button
                  onClick={() => toggleCollapsed(scope, "board", column.id)}
                  aria-label={tr(T_PIPELINE).expand(column.name)}
                  aria-expanded={false}
                  className="flex flex-1 flex-col items-center gap-2 py-2.5 text-engrave hover:text-cream"
                >
                  <ChevronRight size={13} />
                  <StatusDot color={columnColor(column)} />
                  <span className="text-xs text-cream [writing-mode:vertical-rl]">{column.name}</span>
                  <span className="text-xs">{items.length}</span>
                </button>
              ) : (
                <>
                  <ColumnHeader column={column} count={items.length} view="board" collapsed={false} className="px-2.5 pb-2 pt-2.5" />
                  {/* overflow-x pinned: a column scrolls its cards up and
                      down, never sideways. Left to itself CSS turns the
                      other axis to auto alongside overflow-y. */}
                  <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto overflow-x-hidden px-2 pb-2">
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
                            // the left, the way a column's does. Skipped while
                            // selected: that state has to stay legible.
                            style={
                              item.color && !item.selected
                                ? {
                                    backgroundColor: columnTint(item.color, 0.12),
                                    borderColor: columnTint(item.color, 0.5),
                                    borderLeftWidth: 3,
                                    borderLeftColor: item.color,
                                  }
                                : undefined
                            }
                            className={`group/card cursor-grab rounded-md border px-3 py-2 active:cursor-grabbing ${
                              item.selected ? "border-orange-400/40 bg-raised" : "border-rule bg-raised hover:border-rule-strong"
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              <CardTitle item={item} className="text-sm" />
                              <ConflictDot on={item.conflict} />
                              <CrewMovedMark stage={item.crewMoved} />
                              <span className="ml-auto" />
                              <CardColor item={item} />
                              <MoveMenu item={item} />
                            </div>
                            {item.card}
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
        <AddColumn />
      </div>
    </>
  );
}
