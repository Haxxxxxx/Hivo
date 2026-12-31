import { useMemo, useState } from "react";
import { useAppStore } from "../../store/useAppStore";
import { useCrewStore } from "../../store/useCrewStore";
import { changeStage } from "../../store/stageMoves";
import { shareLimitNote } from "../../lib/crewSync";
import { resolveBoards } from "../../lib/pipeline";
import { STATUSES, UNSORTED, tagsInUse, tagsOnAny, withTag } from "../../lib/songs";
import type { SongStatus } from "../../types";
import { useCanShare } from "../CrewPanel";
import { ConfirmButton, MenuButton, btnDangerSm, btnSm } from "../../ui";
import { errorText } from "../../lib/errors";
import { dict, plural, tr } from "../../i18n";

const T = dict(
  {
    toolbar: "Actions for selected songs",
    selected: (n: number) => `${n} song${plural(n, "", "s")} selected`,
    hidden: (n: number) => `(${n} hidden by the filters, left out)`,
    setStage: "Set stage",
    addToRelease: "Add to release",
    noReleases: "No releases yet.",
    shareCrew: "Share with crew",
    shareWith: (crew: string | null) => `Share with ${crew}`,
    stopSharing: "Stop sharing",
    sharedElsewhere: (n: number) => `${n} song${plural(n, " is", "s are")} shared with another crew: move ${plural(n, "it", "them")} from the song's page.`,
    render: "Render",
    rendering: "Rendering…",
    tags: "Tags",
    pipeline: "Pipeline",
    archive: "Archive",
    archiveSelected: "Archive selected",
    unarchiveSelected: "Unarchive selected",
    package: "Package",
    packageTitle: "Zip each selected song with its samples",
    deleteN: (n: number) => `Delete ${n}`,
    deleteConfirmN: (n: number) => `Move ${n} song${plural(n, "", "s")} and their backups to the Trash?`,
    deletedN: (n: number) => `${n} song${plural(n, "", "s")} deleted`,
    keptN: (n: number) => `${n} folder${plural(n, "", "s")} still hold${plural(n, "s", "")} recordings or mixdowns`,
    deleteFolders: "Delete those folders too",
    clear: "Clear selection",
  },
  {
    toolbar: "Actions pour les sons sélectionnés",
    selected: (n: number) => `${n} son${plural(n, "", "s")} sélectionné${plural(n, "", "s")}`,
    hidden: (n: number) => `(${n} masqué${plural(n, "", "s")} par les filtres, laissé${plural(n, "", "s")} de côté)`,
    setStage: "Changer l'étape",
    addToRelease: "Ajouter à une sortie",
    noReleases: "Pas encore de sortie.",
    shareCrew: "Partager avec le crew",
    shareWith: (crew: string | null) => `Partager avec ${crew}`,
    stopSharing: "Ne plus partager",
    sharedElsewhere: (n: number) => (n === 1 ? "1 son est partagé avec un autre crew : change-le depuis la page du son." : `${n} sons sont partagés avec un autre crew : change-les depuis la page du son.`),
    render: "Rendu",
    rendering: "Rendu en cours…",
    tags: "Tags",
    pipeline: "Pipeline",
    archive: "Archiver",
    archiveSelected: "Archiver la sélection",
    unarchiveSelected: "Désarchiver la sélection",
    package: "Pack zip",
    packageTitle: "Zipper chaque son sélectionné avec ses samples",
    deleteN: (n: number) => `Supprimer ${n}`,
    deleteConfirmN: (n: number) => `Envoyer ${n} son${plural(n, "", "s")} et leurs sauvegardes à la corbeille ?`,
    deletedN: (n: number) => `${n} son${plural(n, "", "s")} supprimé${plural(n, "", "s")}`,
    keptN: (n: number) => `${n} dossier${plural(n, "", "s")} contien${plural(n, "t", "nent")} encore des enregistrements ou des mixdowns`,
    deleteFolders: "Supprimer aussi ces dossiers",
    clear: "Vider la sélection",
  },
);

/** What can be done to several songs at once. `paths` are the selected
 * songs on screen: a filter can hide some, and those must not be changed
 * (or rendered) unseen; `hidden` says how many were left out. */
export function SelectionBar({ paths, hidden, onError }: { paths: string[]; hidden: number; onError: (message: string | null) => void }) {
  const workspace = useAppStore((s) => s.workspace);
  const demoMode = useAppStore((s) => s.demoMode);
  const updateSong = useAppStore((s) => s.updateSong);
  const addTracks = useAppStore((s) => s.addTracks);
  const clearSelection = useAppStore((s) => s.clearSelection);
  const moveSongToPipelineBoard = useAppStore((s) => s.moveSongToPipelineBoard);
  const deleteProjects = useAppStore((s) => s.deleteProjects);
  const deleteSongFolders = useAppStore((s) => s.deleteSongFolders);
  const startRender = useAppStore((s) => s.startRender);
  const rendering = useAppStore((s) => s.rendering);
  const startPackage = useAppStore((s) => s.startPackage);
  const packaging = useAppStore((s) => s.packaging);
  const { can: canShare, crewName } = useCanShare();
  const setShared = useCrewStore((s) => s.setShared);
  const [note, setNote] = useState<string | null>(null);
  const [deleted, setDeleted] = useState<string | null>(null);
  const [kept, setKept] = useState<string[]>([]);
  const t = tr(T);

  // Every tag in the workspace can be added; only tags actually on the
  // selection can be removed, so the menu never offers a no-op.
  const tagOptions = useMemo(
    () => [
      ...tagsInUse(workspace.songs).map((tag) => ({ value: `add:${tag}`, label: `+ ${tag}` })),
      ...tagsOnAny(workspace.songs, paths).map((tag) => ({ value: `del:${tag}`, label: `− ${tag}` })),
    ],
    [workspace.songs, paths],
  );
  const boards = useMemo(() => resolveBoards(workspace).boards, [workspace]);
  const none = paths.length === 0;
  const fail = (e: unknown) => onError(errorText(e));

  return (
    <div role="toolbar" aria-label={t.toolbar} className="flex shrink-0 flex-wrap items-center gap-2 rounded border border-cream bg-panel py-2 pl-4 pr-2 shadow-plate">
      <span className="flex-1 text-sm font-semibold text-cream">
        {t.selected(paths.length)}
        {hidden > 0 && <span className="ml-2 text-[13px] font-normal text-engrave">{t.hidden(hidden)}</span>}
        {note && (
          <span role="status" className="ml-2 text-[13px] font-normal text-warn">
            {note}
          </span>
        )}
        {deleted && (
          <span role="status" className="ml-2 text-[13px] font-normal text-engrave">
            {deleted}
          </span>
        )}
      </span>
      <MenuButton
        small
        chevron={false}
        disabled={none}
        label={t.setStage}
        options={[{ value: "", label: UNSORTED.label }, ...STATUSES.map((s) => ({ value: s.id as string, label: s.label }))]}
        onPick={(v) => changeStage(paths, (v || undefined) as SongStatus | undefined)}
      />
      <MenuButton small chevron={false} disabled={none} label={t.addToRelease} empty={t.noReleases} options={workspace.albums.map((a) => ({ value: a.id, label: a.title }))} onPick={(id) => addTracks(id, paths)} />
      {canShare && (
        <MenuButton
          small
          chevron={false}
          disabled={none}
          label={t.shareCrew}
          options={[
            { value: "share", label: t.shareWith(crewName) },
            { value: "unshare", label: t.stopSharing },
          ]}
          onPick={(v) => {
            const r = setShared(paths, v === "share");
            setNote([r.elsewhere ? t.sharedElsewhere(r.elsewhere) : null, shareLimitNote(r.overLimit)].filter(Boolean).join(" ") || null);
          }}
        />
      )}
      <button
        onClick={() => {
          onError(null);
          startRender(paths).catch(fail);
        }}
        disabled={rendering || demoMode || none}
        className={btnSm}
      >
        {rendering ? t.rendering : t.render}
      </button>
      {/* `+` adds a tag to every selected song, `−` removes it from the ones
          that carry it. withTag() returns null when a song needs no change,
          so a bulk edit never rewrites metadata it didn't touch. */}
      {tagOptions.length > 0 && (
        <MenuButton
          small
          chevron={false}
          disabled={none}
          label={t.tags}
          options={tagOptions}
          onPick={(v) => {
            const add = v.startsWith("add:");
            const tag = v.slice(4);
            if (!tag) return;
            for (const path of paths) {
              const next = withTag(workspace.songs[path]?.tags, tag, add);
              if (next) updateSong(path, { tags: next });
            }
          }}
        />
      )}
      {/* Only with somewhere to move to: this is how a new pipeline gets filled. */}
      {boards.length > 1 && (
        <MenuButton
          small
          chevron={false}
          disabled={none}
          label={t.pipeline}
          options={boards.map((b) => ({ value: b.id, label: b.name }))}
          onPick={(id) => {
            for (const path of paths) moveSongToPipelineBoard(path, id);
            clearSelection();
          }}
        />
      )}
      <MenuButton
        small
        chevron={false}
        disabled={none}
        label={t.archive}
        options={[
          { value: "archive", label: t.archiveSelected },
          { value: "unarchive", label: t.unarchiveSelected },
        ]}
        onPick={(v) => {
          for (const p of paths) updateSong(p, { archived: v === "archive" });
          clearSelection();
        }}
      />
      <button onClick={() => startPackage(paths).catch(fail)} disabled={packaging || demoMode || none} className={btnSm} title={t.packageTitle}>
        {t.package}
      </button>
      {/* The one that destroys work. Songs go to the Trash with their
          backups; exported mixdowns stay. A drive without a Trash is refused
          by the Rust side and has to be confirmed from the song's own page,
          where the consequence is spelled out for one named song. */}
      <ConfirmButton
        disabled={demoMode || none}
        label={t.deleteN(paths.length)}
        confirmLabel={t.deleteConfirmN(paths.length)}
        onConfirm={async () => {
          try {
            const r = await deleteProjects(paths);
            clearSelection();
            onError(null);
            setDeleted(t.deletedN(r.deleted));
            // Reported, never taken quietly: these hold the takes recorded
            // into the song and the mixdown bounced out of it.
            setKept(r.kept.map((k) => k.path));
          } catch (e) {
            fail(e);
          }
        }}
        className={btnDangerSm}
      />
      {kept.length > 0 && (
        <>
          <span className="text-[13px] text-warn">{t.keptN(kept.length)}</span>
          <ConfirmButton
            label={t.deleteFolders}
            confirmLabel={t.deleteFolders}
            onConfirm={async () => {
              try {
                await deleteSongFolders(kept);
                setKept([]);
              } catch (e) {
                fail(e);
              }
            }}
            className={btnDangerSm}
          />
        </>
      )}
      <button onClick={clearSelection} className={btnSm}>
        {t.clear}
      </button>
    </div>
  );
}
