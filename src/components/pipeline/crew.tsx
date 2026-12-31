import { useEffect, useMemo, useState } from "react";
import { givenSteps } from "../../lib/kitAssign";
import { T_ASSIGN, stepInSentence } from "../launchkit/assign";
import { CheckCircle2, Disc3 } from "lucide-react";
import { useCrewStore } from "../../store/useCrewStore";
import { useAppStore } from "../../store/useAppStore";
import { usePipelineView } from "../../store/usePipelineView";
import { crewEdits, crewPipeline, groupCrewSongs } from "../../lib/crewBoard";
import { crewCreditsText, crewMixdown, nameOf, pathsByShareId, sortCrewReleases } from "../../lib/crewSync";
import { localDay, songsOfMember } from "../../lib/crewStats";
import { crewStalledWeeks, releaseOfSongs } from "../../lib/crew";
import { CoverTile } from "../releases/shared";
import { StatusDot } from "../../ui";
import { formatRelative } from "../../lib/format";
import type { CrewSongRow, PipelineConfig } from "../../types";
import { T_PIPELINE } from "./shared";
import { type PipelineItem, type PipelineSource } from "./source";
import { dict, plural, tr } from "../../i18n";
import { errorText } from "../../lib/errors";

// The crew's pipeline: every song the crew shares, in the crew's columns
// (crew_columns on the server, the same on the website). The owner edits
// the columns; anyone moves cards.

const newUuid = () => crypto.randomUUID();

const T = dict(
  {
    saved: (when: string) => `Saved ${when}`,
    noSave: (weeks: number) => `No save for ${weeks} week${plural(weeks, "", "s")}`,
  },
  {
    saved: (when: string) => `Enregistré ${when}`,
    noSave: (weeks: number) => `Pas d'enregistrement depuis ${weeks} semaine${plural(weeks, "", "s")}`,
  },
);

function matches(s: CrewSongRow, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = [s.title, s.musical_key ?? "", ...s.tags.map((t) => `#${t}`)].join(" ").toLowerCase();
  return q.split(/\s+/).every((w) => hay.includes(w));
}

export function useCrewSource(): PipelineSource {
  const songs = useCrewStore((s) => s.songs);
  const columns = useCrewStore((s) => s.columns);
  const releases = useCrewStore((s) => s.releases);
  const members = useCrewStore((s) => s.members);
  const knownNames = useCrewStore((s) => s.knownNames);
  const userId = useCrewStore((s) => s.userId);
  const owner = useCrewStore((s) => s.crews.find((c) => c.id === s.activeCrewId)?.role === "owner");
  const saveCrewColumns = useCrewStore((s) => s.saveCrewColumns);
  const moveCrewCard = useCrewStore((s) => s.moveCrewCard);
  const workspace = useAppStore((s) => s.workspace);
  const openDetail = useAppStore((s) => s.openDetail);
  const query = usePipelineView((s) => s.query.crew);
  const member = usePipelineView((s) => s.crewMember);
  const setCrewMember = usePipelineView((s) => s.setCrewMember);
  const [error, setError] = useState<string | null>(null);
  const activeCrewId = useCrewStore((s) => s.activeCrewId);
  // A refused move in one crew isn't news in another.
  useEffect(() => setError(null), [activeCrewId]);

  return useMemo(() => {
    const { cfg } = crewPipeline(columns);
    // Current members first, else the last name seen here (a former member).
    const name = (id: string | null | undefined) => nameOf(id, members, knownNames);
    const localPath = pathsByShareId(workspace);
    const fail = (e: unknown) => setError(errorText(e));
    const save = (next: PipelineConfig) => {
      setError(null);
      saveCrewColumns(next).catch(fail);
    };
    const t = tr(T_PIPELINE);
    const c = tr(T);
    const a = tr(T_ASSIGN);
    const memberIds = new Set(members.map((m) => m.user_id));
    const onRelease = releaseOfSongs(sortCrewReleases(releases, localDay(Date.now())));
    const item = (s: CrewSongRow): PipelineItem => {
      const mine = s.owner_id === userId;
      const path = mine ? localPath.get(s.id) : undefined;
      const who = mine ? t.you : (name(s.owner_id) ?? t.crewmate);
      const mix = crewMixdown(s);
      const credits = crewCreditsText(s.credits);
      const weeks = crewStalledWeeks(s);
      const rel = onRelease.get(s.id);
      const given = givenSteps(s.kit_assignees, memberIds, s.owner_id);
      return {
        key: s.id,
        title: s.title,
        savedMs: s.last_saved_at ? Date.parse(s.last_saved_at) : 0,
        bpm: s.bpm,
        musicalKey: s.musical_key ?? "",
        tags: s.tags,
        mark: rel ? <CoverTile album={{ title: rel.title, color: rel.color ?? "var(--color-engrave)" }} size={20} /> : undefined,
        card: (
          <>
            <div className="text-[12.5px] leading-[18px] text-body">
              {[who, s.bpm != null ? `${Math.round(s.bpm)} BPM` : "", s.musical_key ?? ""].filter(Boolean).join(", ")}
            </div>
            <div className="flex min-h-[18px] items-center gap-2 pr-5 text-[12.5px] leading-[18px] text-engrave">
              {weeks !== null ? (
                <span className="flex items-center gap-1.5 text-body">
                  <StatusDot color="var(--color-warn)" size={7} glow={false} />
                  {c.noSave(weeks)}
                </span>
              ) : (
                s.last_saved_at && <span>{c.saved(formatRelative(Date.parse(s.last_saved_at)))}</span>
              )}
              {s.release_date && <span>{t.out(s.release_date)}</span>}
              <span className="ml-auto flex items-center gap-1">
                {mix !== "none" && (
                  <Disc3
                    size={11}
                    className={mix === "stale" ? "text-warn" : undefined}
                    aria-label={mix === "fresh" ? t.mixdownFresh : mix === "stale" ? t.mixdownStale : t.hasMixdown}
                  >
                    <title>{mix === "fresh" ? t.mixdownFresh : mix === "stale" ? t.mixdownStale : t.hasMixdown}</title>
                  </Disc3>
                )}
                {s.kit_accepted && (
                  <CheckCircle2 size={11} className="text-ok" aria-label={t.kitAccepted}>
                    <title>{t.kitAccepted}</title>
                  </CheckCircle2>
                )}
              </span>
            </div>
            {s.stage_updated_by && s.stage_updated_by !== s.owner_id && (
              <div className="text-[11.5px] text-engrave">{t.movedBy(s.stage_updated_by === userId ? t.youLower : (name(s.stage_updated_by) ?? t.aCrewmate))}</div>
            )}
            {given.map((g) => (
              <div key={g.userId} className="pr-5 text-[11.5px] leading-[16px] text-body">
                {a.kitStep(g.steps.map(stepInSentence).join(", "), g.userId === userId ? t.youLower : (name(g.userId) ?? t.aCrewmate))}
              </div>
            ))}
            {credits && (
              <div className="truncate pr-5 text-[11.5px] text-engrave" title={credits}>
                {t.credits}: {credits}
              </div>
            )}
          </>
        ),
        extra: <span className={mine ? "text-cream" : ""}>{who}</span>,
        open: path ? () => openDetail(path) : undefined,
      };
    };
    // A member of another crew (after switching crews) scopes nothing.
    const scopedTo = member && members.some((m) => m.user_id === member) ? member : null;
    const mineOnly = songsOfMember(songs, scopedTo);
    const shown = mineOnly.filter((s) => matches(s, query));
    return {
      scope: "crew",
      query,
      total: songs.length,
      shown: shown.length,
      editable: owner,
      scoped: scopedTo ? { label: scopedTo === userId ? t.onlyYours : t.onlyOf(name(scopedTo) ?? t.crewmate), clear: () => setCrewMember(null) } : null,
      error,
      clearError: () => setError(null),
      groups: groupCrewSongs(shown, cfg).map((g) => ({ column: g.column, items: g.songs.map(item) })),
      canRemove: (id) => crewEdits.canRemove(cfg, id),
      rename: (id, name) => save(crewEdits.rename(cfg, id, name)),
      add: (name, stage) => save(crewEdits.add(cfg, name, stage, newUuid())),
      remove: (id) => save(crewEdits.remove(cfg, id)),
      moveColumn: (id, toIndex) => save(crewEdits.move(cfg, id, toIndex)),
      moveCard: (key, columnId, beforeKey) => {
        setError(null);
        moveCrewCard(key, columnId, beforeKey).catch(fail);
      },
    } satisfies PipelineSource;
  }, [songs, columns, releases, members, knownNames, userId, owner, workspace, query, member, setCrewMember, error, saveCrewColumns, moveCrewCard, openDetail]);
}
