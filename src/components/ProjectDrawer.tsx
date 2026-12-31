import { useState } from "react";
import { ChevronRight, Star, X } from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import { formatBytes, formatDateTime } from "../lib/format";
import { openInFlStudio, revealInFileManager } from "../lib/tauri";
import { albumsOf, backupsBytes, lastSaveMs } from "../lib/songs";
import { dawOf, isSketch } from "../lib/daws";
import { kitCell } from "../lib/kitState";
import { errorReason } from "../lib/errors";
import { ColumnSelect, NotFoundNote } from "./songs/SongPage";
import { CrewMoveNote, StageConflictBanner } from "./CrewPanel";
import { DawBadge, KitText, MixdownText, ResizeHandle, btn, btnPrimary, useResizablePanel } from "../ui";
import { dict, tr } from "../i18n";

const T = dict(
  {
    saved: (when: string) => `Saved ${when}`,
    openIn: (daw: string) => `Open in ${daw}`,
    showFolder: "Show in folder",
    fullPage: "Open full page",
    couldntOpen: (err: string) => `Couldn't open it: ${err}`,
    stage: "Stage",
    key: "Key",
    release: "Release",
    tags: "Tags",
    mixdown: "Mixdown",
    launchKit: "Launch Kit",
    backups: "Backups",
    credits: "Credits",
    sentTo: "Sent to",
    none: "None",
    notes: "Notes",
    noNotes: "No notes yet.",
    hint: "Change the stage here. Everything else is edited on the full page.",
    favorite: "Favorite",
    close: "Close the song panel",
    panel: (name: string) => `${name}: summary`,
  },
  {
    saved: (when: string) => `Enregistré ${when}`,
    openIn: (daw: string) => `Ouvrir dans ${daw}`,
    showFolder: "Afficher dans le dossier",
    fullPage: "Ouvrir la page complète",
    couldntOpen: (err: string) => `Impossible de l'ouvrir : ${err}`,
    stage: "Étape",
    key: "Tonalité",
    release: "Sortie",
    tags: "Tags",
    mixdown: "Mixdown",
    launchKit: "Launch Kit",
    backups: "Sauvegardes",
    credits: "Crédits",
    sentTo: "Envoyé à",
    none: "Aucun",
    notes: "Notes",
    noNotes: "Pas encore de notes.",
    hint: "Change l'étape ici. Tout le reste se modifie sur la page complète.",
    favorite: "Favori",
    close: "Fermer le panneau du son",
    panel: (name: string) => `${name} : résumé`,
  },
);

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-rule py-2 text-[13px] last:border-b-0">
      <dt className="shrink-0 text-engrave">{label}</dt>
      <dd className="min-w-0 break-words text-right text-cream">{children}</dd>
    </div>
  );
}

/** The song panel beside a list: what the song is, at a glance. Only the
 * stage changes here; everything else is edited on the song's full page
 * (songs/SongPage). */
export function ProjectDrawer() {
  const panel = useResizablePanel("drawer", 380);
  const detailPath = useAppStore((s) => s.detailPath);
  const project = useAppStore((s) => s.projects.find((p) => p.path === s.detailPath));
  const workspace = useAppStore((s) => s.workspace);
  const favorites = useAppStore((s) => s.settings.favorites);
  const demoMode = useAppStore((s) => s.demoMode);
  const openDetail = useAppStore((s) => s.openDetail);
  const openSongPage = useAppStore((s) => s.openSongPage);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);
  const [error, setError] = useState<string | null>(null);
  const t = tr(T);

  if (!detailPath) return null;
  const name = project?.name ?? detailPath.split(/[/\\]/).filter(Boolean).pop() ?? detailPath;
  const meta = project ? (workspace.songs[project.path] ?? {}) : {};
  const daw = project ? dawOf(project) : null;
  const sketch = project ? isSketch(project) : false;
  const albums = project ? albumsOf(workspace, project.path) : [];
  const kit = project ? kitCell(project, meta, workspace.albums) : null;
  const byId = new Map(workspace.people.map((p) => [p.id, p.name]));
  const names = (ids: string[]) => [...new Set(ids.map((id) => byId.get(id)).filter((n): n is string => !!n))].join(", ");
  const credits = names((meta.credits ?? []).map((c) => c.personId));
  const sentTo = names((meta.pitches ?? []).map((p) => p.personId));
  const favorite = !!project && favorites.includes(project.path);
  const icon = "flex h-9 w-9 shrink-0 items-center justify-center rounded text-engrave hover:bg-raised hover:text-cream focus-visible:outline-2 focus-visible:outline-cream";

  return (
    <aside
      ref={panel.ref as React.RefObject<HTMLElement>}
      style={{ width: panel.width }}
      aria-label={t.panel(name)}
      className="relative my-4 mr-4 flex shrink-0 flex-col overflow-hidden rounded border border-rule-strong bg-panel shadow-plate"
    >
      <ResizeHandle width={panel.width} onPointerDown={panel.startDrag} onNudge={panel.nudge} onReset={panel.reset} />
      <div className="flex flex-1 flex-col gap-[18px] overflow-y-auto p-6">
        <div className="flex items-start gap-1">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <h2 className="break-words font-display text-[28px] font-semibold uppercase leading-[30px] tracking-[0.01em] text-cream">{name}</h2>
            {project && daw && (
              <div className="flex flex-wrap items-center gap-2 text-[13px] text-engrave">
                <DawBadge short={daw.short} label={daw.label} />
                <span title={project.path}>{t.saved(formatDateTime(lastSaveMs(project)))}</span>
              </div>
            )}
          </div>
          {project && (
            <button onClick={() => toggleFavorite(project.path)} aria-label={t.favorite} aria-pressed={favorite} title={t.favorite} className={`${icon} ${favorite ? "!text-cream" : ""}`}>
              <Star size={16} fill={favorite ? "currentColor" : "none"} />
            </button>
          )}
          <button onClick={() => openDetail(null)} aria-label={t.close} title={t.close} className={icon}>
            <X size={16} />
          </button>
        </div>

        {!project || !daw ? (
          <NotFoundNote path={detailPath} />
        ) : (
          <>
            <div className="flex flex-wrap gap-2">
              {sketch ? (
                <button onClick={() => revealInFileManager(project.path)} disabled={demoMode} className={btnPrimary}>
                  {t.showFolder}
                </button>
              ) : (
                <button onClick={() => openInFlStudio(project.path).catch((e) => setError(t.couldntOpen(errorReason(e))))} disabled={demoMode} className={btnPrimary}>
                  {t.openIn(daw.short === "FL" ? "FL" : daw.label)}
                </button>
              )}
              <button onClick={() => openSongPage(project.path)} className={btn}>
                {t.fullPage} <ChevronRight size={15} aria-hidden />
              </button>
            </div>
            {error && (
              <div role="alert" className="rounded border border-missing/40 bg-missing/10 px-3 py-2 text-[13px] text-red-300">
                {error}
              </div>
            )}

            <div className="flex flex-col gap-2 empty:hidden [&>*]:!mt-0">
              <StageConflictBanner path={project.path} />
              <CrewMoveNote path={project.path} />
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="text-[13px] font-semibold text-cream">{t.stage}</span>
              <ColumnSelect path={project.path} />
            </div>

            <dl>
              <Row label={t.key}>{meta.key ?? "–"}</Row>
              <Row label={t.release}>{albums.length ? albums.map((a) => a.title).join(", ") : t.none}</Row>
              <Row label={t.tags}>{meta.tags?.length ? meta.tags.map((tag) => `#${tag}`).join(" ") : t.none}</Row>
              <Row label={t.mixdown}>
                <MixdownText project={project} />
              </Row>
              {kit && (
                <Row label={t.launchKit}>
                  <KitText state={kit} />
                </Row>
              )}
              {!sketch && <Row label={t.backups}>{project.backups.length ? `${project.backups.length}, ${formatBytes(backupsBytes(project))}` : t.none}</Row>}
              <Row label={t.credits}>{credits || t.none}</Row>
              <Row label={t.sentTo}>{sentTo || t.none}</Row>
            </dl>

            <div className="flex flex-col gap-1.5">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-engrave">{t.notes}</span>
              <p className={`line-clamp-[8] whitespace-pre-wrap text-sm ${meta.notes?.trim() ? "text-body" : "text-engrave"}`}>{meta.notes?.trim() || t.noNotes}</p>
            </div>

            <p className="text-[13px] leading-[18px] text-engrave">{t.hint}</p>
          </>
        )}
      </div>
    </aside>
  );
}
