import { Fragment } from "react";
import { useCollapsed } from "../../store/usePipelineView";
import { formatDate } from "../../lib/format";
import { formatBpm } from "../../lib/songs";
import { DawBadge, engrave } from "../../ui";
import { AddColumn, beforeKeyFor, CardColor, CardTitle, ColumnHeader, ConflictDot, CrewMovedMark, DropLine, MoveMenu, SourceError, startSongDrag, T_PIPELINE, usePipelineDrop } from "./shared";
import { columnTint } from "../../lib/pipeline";
import { useSource } from "./source";
import { tr } from "../../i18n";

// Song 32 · Last saved 13 · BPM 8 · Key 9 · Tags 26 · Mixdown 12 (V2SongsList).
const ROW = "grid grid-cols-[32fr_13fr_8fr_9fr_26fr_12fr] items-center gap-x-3 px-2.5";

/** The pipeline as sections, one per column, one row per song. Same model
 * and drag rules as the board: drag rows to reorder or move them, drag a
 * section header to reorder columns. */
export function PipelineList() {
  const source = useSource();
  const { groups, query, scope } = source;
  const collapsed = useCollapsed(scope, "list");
  const dnd = usePipelineDrop();
  const t = tr(T_PIPELINE);

  return (
    <div className="min-h-0 flex-1 overflow-y-auto pb-6" onDragEnd={dnd.end}>
      <SourceError />
      <div className="flex min-w-[760px] flex-col gap-5">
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
              className={`flex flex-col gap-1 rounded ${active ? "outline outline-1 outline-offset-4 outline-cream" : ""}`}
            >
              <ColumnHeader column={column} count={items.length} view="list" collapsed={isCollapsed} className="flex min-h-10 flex-col justify-center rounded bg-panel px-2.5 py-1.5" />
              {!isCollapsed && (
                <div className="flex flex-col">
                  {/* Visual headers only: each row's cells carry their own label for screen readers. */}
                  <div className={`${ROW} ${engrave} border-b border-rule-strong py-2.5`} aria-hidden>
                    <span>{t.song}</span>
                    <span>{t.saved}</span>
                    <span className="text-right">{t.bpm}</span>
                    <span>{t.key}</span>
                    <span>{t.tags}</span>
                    <span>{scope === "crew" ? t.who : t.mixdown}</span>
                  </div>
                  {items.length === 0 && <div className="px-2.5 py-2.5 text-[13px] text-engrave">{query ? t.noMatch : t.emptyColumn}</div>}
                  {items.map((item, i) => (
                    <Fragment key={item.key}>
                      {dnd.spot?.columnId === column.id && dnd.spot.beforeKey === item.key && <DropLine />}
                      <div
                        draggable
                        onDragStart={(e) => startSongDrag(e, item.key)}
                        onDragOver={(e) => dnd.over(e, column.id, query ? null : beforeKeyFor(e, items, i))}
                        onClick={item.open}
                        // A row is thin, so the colour reads as a left edge
                        // and a faint wash rather than the board's panel.
                        style={
                          item.color && !item.selected
                            ? { backgroundColor: columnTint(item.color, 0.1), boxShadow: `inset 3px 0 0 ${item.color}` }
                            : undefined
                        }
                        className={`${ROW} group/card min-h-[41px] cursor-grab border-b border-rule py-2 text-sm last:border-b-0 active:cursor-grabbing ${
                          item.selected ? "bg-raised" : "hover:bg-row-hover"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <CardTitle item={item} />
                          {item.badge && <DawBadge short={item.badge.short} label={item.badge.label} />}
                          <ConflictDot on={item.conflict} />
                          <CrewMovedMark stage={item.crewMoved} />
                          <CardColor item={item} />
                          <MoveMenu item={item} />
                        </span>
                        <span className="truncate text-[13px] text-body">
                          <span className="sr-only">{t.saved}: </span>
                          {item.savedMs ? formatDate(item.savedMs) : "—"}
                        </span>
                        <span className="text-right font-mono text-xs tabular-nums text-body">
                          <span className="sr-only">{t.bpm}: </span>
                          {formatBpm(item.bpm)}
                        </span>
                        <span className="font-mono text-xs text-body">
                          <span className="sr-only">{t.key}: </span>
                          {item.musicalKey || "—"}
                        </span>
                        <span className="truncate text-[13px] leading-[18px] text-engrave">
                          {item.tags.length > 0 && <span className="sr-only">{t.tags}: </span>}
                          {item.tags.map((tag) => `#${tag}`).join(" ")}
                        </span>
                        <span className="flex truncate text-[13px] text-body">{item.extra}</span>
                      </div>
                    </Fragment>
                  ))}
                  {dnd.spot?.columnId === column.id && dnd.spot.beforeKey === null && items.length > 0 && <DropLine />}
                </div>
              )}
            </section>
          );
        })}
        {scope !== "crew" && <AddColumn compact />}
      </div>
    </div>
  );
}
