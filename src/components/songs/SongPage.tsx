import { Fragment, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronRight, ExternalLink, FileAudio, FolderInput, MonitorPlay, Plus, Rocket, X } from "lucide-react";
import { useAppStore, type RenderJob } from "../../store/useAppStore";
import { isUnder } from "../../lib/relink";
import { formatBytes, formatDateTime, trashName } from "../../lib/format";
import { audioSrc, backupsOnRiskyVolumes, openExternal, openInFlStudio, pathsOnRiskyVolumes, revealInFileManager, type KeptFolder } from "../../lib/tauri";
import { KEYS, albumsOf, backupsBytes, formatBpm, lastSaveMs, missingPlugins, statusInfo, tagsInUse } from "../../lib/songs";
import { boardOfSong, columnColor, columnOf, resolveBoards, resolvePipeline } from "../../lib/pipeline";
import type { ProjectInfo } from "../../types";
import { detectKey } from "../../lib/people";
import { SongCredits, SongPitches } from "../SongPeople";
import { CrewMoveNote, MoveShareOffer, ShareToggle, StageConflictBanner } from "../CrewPanel";
import { FilesPanel } from "../FilesPanel";
import { NotesEditor } from "../NotesEditor";
import { PhoneMemos } from "../PhoneMemos";
import { openSession } from "../../store/sessionBridge";
import { announceStage } from "../../store/stageMoves";
import { usePhoneInbox } from "../../store/usePhoneInbox";
import { memosForSong } from "../../lib/phoneInbox";
import { canRenderInApp, dawOf, isSketch } from "../../lib/daws";
import { MAX_BANDLAB_URL, cleanBandlabUrl } from "../../lib/sketch";
import { TemplateSelect, useFactoryTemplates } from "../NewProjectModal";
import { BackupCompare } from "../BackupCompare";
import { ConfirmButton, StatusDot, TagEditor, btn, btnPrimary, input, sectionLabel, btnSm, btnDangerSm } from "../ui";
import { DawBadge, MenuButton, MixdownText, PageHeader, Tabs, btnDanger } from "../../ui";
import { dict, plural, tr } from "../../i18n";
import { errorText, errorReason } from "../../lib/errors";

const KEEP_BACKUPS = 5;

const T = dict(
  {
    couldntOpen: (err: string) => `Couldn't open it: ${err}`,
    openIn: (daw: string) => `Open in ${daw}`,
    reveal: "Reveal",
    launchKitTitle: "Metadata, snippets, release date, captions",
    renderDone: "Render finished: see the panel at the bottom.",
    renderTitle: "Render a mixdown with FL Studio (close FL Studio first if it's open: it can't render from the command line while it runs)",
    renderFailed: (err: string) => `The render failed: ${err}`,
    renderPending: "The render is still running: see the panel at the bottom.",
    renderMissingSamples: (n: number) =>
      `${n} sample${plural(n, "", "s")} of this song can't be found: a render will be silent where ${plural(n, "it plays", "they play")}.`,
    ambiguousExports: (n: number) =>
      `${n} mixdown${plural(n, "", "s")} in the export folder ${plural(n, "is", "are")} named after this song, but another linked song has the same name, so ${plural(n, "it isn't", "they aren't")} counted for either. Rename one of the projects to tell them apart.`,
    notFound: "Not found right now",
    notFoundUnreachable: (folder: string) =>
      `Its linked folder (${folder}) isn't reachable: an unplugged drive or a moved folder. Its stage, notes and credits are kept; it comes back when the folder does.`,
    notFoundGone: "The project isn't where it was. If it was moved or renamed inside a linked folder, the next scan follows it; its stage, notes and credits are kept.",
    close: "Close",
    renderFlOnly: (tip: string) => `Rendering from the app works with FL Studio. ${tip}`,
    render: "Render",
    packageTitle: "Zip the project with every sample it uses — FL opens it directly. For sharing, collabs or archiving.",
    packageNext: "Check the files to include in the panel at the bottom, then write the package.",
    package: "Package",
    archiveTitle: "Hide from the library, board and stats. Nothing on disk changes.",
    archive: "Archive",
    readError: (err: string) =>
      `Couldn't read inside this project: ${err}. It's still tracked; tempo, samples and plugins are missing.`,
    inCloud:
      "In the cloud, not downloaded to this computer: Hivo doesn't open it, since that would download it. Download it (Finder or Explorer: \"Download now\" or \"Always keep on this device\") for its tempo, samples and plugins to show here.",
    archivedNote: "Archived — hidden from the library, board and stats.",
    unarchive: "Unarchive",
    stage: "Stage",
    pipeline: "Pipeline",
    key: "Key",
    notSet: "Not set",
    keyFromTrack: "Found in a mixer track name",
    useKey: (k: string) => `Use ${k}?`,
    releases: "Releases",
    addToRelease: "Add to release",
    noReleases: "No releases yet",
    tags: "Tags",
    notes: "Notes",
    notesPlaceholder: "Ideas, lyrics, what's left to do…",
    session: "Session view",
    sessionTitle: "The lyrics large, in a window kept on top of FL Studio",
    project: "Project",
    tempo: "Tempo",
    timeSig: "Time sig",
    lastSaved: "Last saved",
    dawVersion: (daw: string) => `${daw} version`,
    recordings: "Recordings",
    none: "none",
    projectFile: "Project file",
    credits: "Credits",
    sentTo: (n: number) => `Sent to · ${n}`,
    files: "Files",
    mixdown: "Mixdown",
    upToDate: "Up to date",
    olderThanProject: "Older than project",
    rendered: (when: string, size: string) => `Rendered ${when} · ${size}`,
    otherBounces: (n: number) => `+${n} other bounce${plural(n, "", "s")} in the folder`,
    noMixdown: "No mixdown yet — render it, or bounce it from FL next to the project.",
    versions: (n: number, size: string) => `Versions · ${n} backups · ${size}`,
    compare: "Compare",
    compareTitle: "What changed between this version and the project now",
    saveVersion: "Save as new version",
    created: (name: string) => `Created ${name}`,
    create: "Create",
    restoreTitle: "Restore as a new file next to the project (the current version is untouched)",
    restoredAs: (name: string) => `Restored as ${name}`,
    restore: "Restore",
    showAll: (n: number) => `Show all ${n}`,
    cleanUp: (n: number, size: string) => `Clean up ${n} older backups (${size})`,
    confirmTrash: (n: number, trash: string) => `Move ${n} to ${trash}? Click again`,
    nothingDeleted: "Nothing deleted yet: read the warning below.",
    movedToTrash: (n: number, trash: string) => `Moved ${n} backups to the ${trash}`,
    riskyAll: "These backups are",
    riskySome: (n: number) => `${n} of these backups are`,
    riskyRest: (trash: string) => ` on a removable or network drive, which has no ${trash}: they would be `,
    deletedPermanently: "deleted permanently",
    deleted: (n: number) => `Deleted ${n} backups`,
    deletePermanently: "Delete permanently",
    deleteSong: "Delete this song",
    deleteWhat: (name: string) => `Moves ${name} and its backups to ${name === "" ? "the Trash" : trashName()}. Mixdowns you have exported are left where they are.`,
    deleteConfirm: (name: string) => `Delete ${name}?`,
    deleteDone: "Song deleted",
    deleteKept: (n: number, what: string) => `Its folder still holds ${n} file${n === 1 ? "" : "s"} — ${what}. Nothing of that was deleted.`,
    deleteFolder: "Delete the folder and everything in it",
    folderGone: "Folder deleted",
    deleteRisky: "This song is on a removable or network drive, where there is no Recycle Bin, so it would be ",
    keepThem: "Keep them",
    keepsRecent: (n: number) => `Keeps the ${n} most recent.`,
    plugins: (n: number) => `Plugins · ${n}`,
    notInstalled: (names: string) => `Not installed on this computer: ${names}`,
    pluginsUnknown: (daw: string) => `Whether they're installed here isn't checked for ${daw} projects yet.`,
    noneFound: "None found",
    librariesHint: "A pack that lives at another path on this computer counts as missing until you add it in Settings → Sample libraries.",
    librariesLink: "Add sample libraries",
    samples: (n: number) => `Samples · ${n}`,
    found: (n: number) => `${n} found`,
    movedTitle:
      "Not at the stored path, but a file with the same name is in this song's folder — the project was moved. FL can usually find these.",
    moved: (n: number) => `${n} moved`,
    missing: (n: number) => `${n} missing`,
    toggleProblems: (open: boolean, n: number) => `${open ? "Hide" : "Show"} ${n} not at their stored path`,
    revealSketch: "Show in folder",
    sketch: "BandLab sketch",
    sketchNote: "Audio exported from BandLab, no project yet. Its stage, notes and credits move to the FL project when you continue it.",
    bandlabLink: "BandLab link",
    linkPlaceholder: "https://www.bandlab.com/…",
    badLink: "The link must start with https:// (300 characters max). Not saved.",
    openLink: "Open in the browser",
    continueTemplate: "Start the FL project from",
    continueFl: "Continue in FL Studio",
    continuing: "Creating…",
    continueHint: "Hivo makes a new FL project from this template, with each BandLab file on its own playlist track from bar 1. Your existing projects are never changed.",
    continueNote: (name: string, clips: number, note: string | null) =>
      clips > 0 ? `${name}: ${clips} BandLab file${plural(clips, "", "s")} on the playlist.${note ? ` ${note}.` : ""}` : `${name} is created. ${note ?? ""}.`,
    continueSkipped: (n: number) => ` ${n} more file${plural(n, " isn't", "s aren't")} on it (20 at most): drag ${plural(n, "it", "them")} in from the BandLab folder.`,
    continueMixdown: (names: string) => ` The mixdown (${names}) stays off the playlist, so it doesn't play over the stems.`,
    continueOpenFailed: (name: string, err: string) => `Created ${name}, but FL Studio didn't open: ${err}. Open it from the song panel.`,
    favorite: "Favorite",
    closePanel: "Close the song panel",
    removeFromRelease: (title: string) => `Remove from ${title}`,
    cancelVersion: "Cancel the new version",
    versionNameLabel: "New version name",
  },
  {
    couldntOpen: (err: string) => `Impossible de l'ouvrir : ${err}`,
    openIn: (daw: string) => `Ouvrir dans ${daw}`,
    reveal: "Afficher",
    launchKitTitle: "Métadonnées, extraits, date de sortie, textes",
    renderDone: "Rendu terminé : regarde le panneau en bas.",
    renderTitle: "Faire le rendu d'un mixdown avec FL Studio (ferme FL Studio d'abord s'il est ouvert : il ne peut pas faire de rendu en ligne de commande pendant qu'il tourne)",
    renderFailed: (err: string) => `Le rendu a échoué : ${err}`,
    renderPending: "Le rendu tourne encore : regarde le panneau en bas.",
    renderMissingSamples: (n: number) =>
      `${n} sample${plural(n, " de ce son est introuvable", "s de ce son sont introuvables")} : un rendu sera muet là où ${plural(n, "il joue", "ils jouent")}.`,
    ambiguousExports: (n: number) =>
      `${n} mixdown${plural(n, "", "s")} du dossier d'export ${plural(n, "porte", "portent")} le nom de ce son, mais un autre son lié a le même nom : ${plural(n, "il ne compte", "ils ne comptent")} pour aucun des deux. Renomme un des projets pour les distinguer.`,
    notFound: "Introuvable pour l'instant",
    notFoundUnreachable: (folder: string) =>
      `Son dossier lié (${folder}) est injoignable : disque débranché ou dossier déplacé. Son étape, ses notes et ses crédits sont gardés ; il revient avec le dossier.`,
    notFoundGone: "Le projet n'est plus là où il était. S'il a été déplacé ou renommé dans un dossier lié, le prochain scan le suit ; son étape, ses notes et ses crédits sont gardés.",
    close: "Fermer",
    renderFlOnly: (tip: string) => `Le rendu depuis l'app marche avec FL Studio. ${tip}`,
    render: "Faire le rendu",
    packageTitle:
      "Zippe le projet avec tous les samples qu'il utilise — FL l'ouvre direct. Pour partager, collaborer ou archiver.",
    packageNext: "Vérifie les fichiers à inclure dans le panneau en bas, puis écris le pack zip.",
    package: "Pack zip",
    archiveTitle: "Cacher de la bibliothèque, du tableau et des stats. Rien ne change sur le disque.",
    archive: "Archiver",
    readError: (err: string) =>
      `Impossible de lire l'intérieur de ce projet : ${err}. Il reste suivi ; il manque le tempo, les samples et les plugins.`,
    inCloud:
      "Dans le cloud, pas téléchargé sur cet ordinateur : Hivo ne l'ouvre pas, ça le téléchargerait. Télécharge-le (Finder ou Explorateur : « Télécharger maintenant » ou « Toujours conserver sur cet appareil ») pour voir ici son tempo, ses samples et ses plugins.",
    archivedNote: "Archivé — caché de la bibliothèque, du tableau et des stats.",
    unarchive: "Désarchiver",
    stage: "Étape",
    pipeline: "Pipeline",
    key: "Tonalité",
    notSet: "Pas définie",
    keyFromTrack: "Trouvée dans un nom de piste du mixer",
    useKey: (k: string) => `Utiliser ${k} ?`,
    releases: "Sorties",
    addToRelease: "Ajouter à une sortie",
    noReleases: "Pas encore de sortie",
    tags: "Tags",
    notes: "Notes",
    notesPlaceholder: "Idées, paroles, ce qu'il reste à faire…",
    session: "Vue session",
    sessionTitle: "Le texte en grand, dans une fenêtre gardée devant FL Studio",
    project: "Projet",
    tempo: "Tempo",
    timeSig: "Signature",
    lastSaved: "Dernière sauvegarde",
    dawVersion: (daw: string) => `Version de ${daw}`,
    recordings: "Enregistrements",
    none: "aucun",
    projectFile: "Fichier projet",
    credits: "Crédits",
    sentTo: (n: number) => `Envoyé à · ${n}`,
    files: "Fichiers",
    mixdown: "Mixdown",
    upToDate: "À jour",
    olderThanProject: "Plus ancien que le projet",
    rendered: (when: string, size: string) => `Rendu le ${when} · ${size}`,
    otherBounces: (n: number) => `+${n} autre${plural(n, "", "s")} bounce${plural(n, "", "s")} dans le dossier`,
    noMixdown: "Pas encore de mixdown — fais le rendu, ou bounce-le depuis FL à côté du projet.",
    compare: "Comparer",
    compareTitle: "Ce qui a changé entre cette version et le projet maintenant",
    versions: (n: number, size: string) => `Versions · ${n} sauvegardes · ${size}`,
    saveVersion: "Enregistrer une nouvelle version",
    created: (name: string) => `${name} créé`,
    create: "Créer",
    restoreTitle: "Restaurer dans un nouveau fichier à côté du projet (la version actuelle ne bouge pas)",
    restoredAs: (name: string) => `Restauré sous ${name}`,
    restore: "Restaurer",
    showAll: (n: number) => `Tout afficher (${n})`,
    cleanUp: (n: number, size: string) => `Nettoyer ${n} anciennes sauvegardes (${size})`,
    confirmTrash: (n: number, trash: string) => `Mettre ${n} à la ${trash} ? Clique encore`,
    nothingDeleted: "Rien n'est supprimé pour l'instant : lis l'avertissement en dessous.",
    movedToTrash: (n: number, trash: string) => `${n} sauvegardes mises à la ${trash}`,
    riskyAll: "Ces sauvegardes sont",
    riskySome: (n: number) => `${n} de ces sauvegardes sont`,
    riskyRest: (trash: string) => ` sur un disque amovible ou réseau, qui n'a pas de ${trash} : elles seraient `,
    deletedPermanently: "supprimées définitivement",
    deleted: (n: number) => `${n} sauvegardes supprimées`,
    deletePermanently: "Supprimer définitivement",
    deleteSong: "Supprimer ce son",
    deleteWhat: (name: string) => `Envoie ${name} et ses sauvegardes vers ${name === "" ? "la corbeille" : trashName()}. Les mixdowns que tu as exportés restent où ils sont.`,
    deleteConfirm: (name: string) => `Supprimer ${name} ?`,
    deleteDone: "Son supprimé",
    deleteKept: (n: number, what: string) => `Son dossier contient encore ${n} fichier${n === 1 ? "" : "s"} — ${what}. Rien de tout ça n'a été supprimé.`,
    deleteFolder: "Supprimer le dossier et tout ce qu'il contient",
    folderGone: "Dossier supprimé",
    deleteRisky: "Ce son est sur un disque amovible ou réseau, sans corbeille : il serait donc ",
    keepThem: "Les garder",
    keepsRecent: (n: number) => `Garde les ${n} plus récentes.`,
    plugins: (n: number) => `Plugins · ${n}`,
    notInstalled: (names: string) => `Pas installés sur cet ordi : ${names}`,
    noneFound: "Aucun trouvé",
    pluginsUnknown: (daw: string) => `Savoir s'ils sont installés ici n'est pas encore vérifié pour les projets ${daw}.`,
    librariesHint: "Un pack rangé à un autre endroit sur cet ordi compte comme manquant tant qu'il n'est pas ajouté dans Réglages → Banques de samples.",
    librariesLink: "Ajouter des banques de samples",
    samples: (n: number) => `Samples · ${n}`,
    found: (n: number) => `${n} trouvé${plural(n, "", "s")}`,
    movedTitle:
      "Pas au chemin enregistré, mais un fichier du même nom est dans le dossier de ce son — le projet a été déplacé. FL les retrouve en général.",
    moved: (n: number) => `${n} déplacé${plural(n, "", "s")}`,
    missing: (n: number) => `${n} manquant${plural(n, "", "s")}`,
    toggleProblems: (open: boolean, n: number) =>
      `${open ? "Masquer" : "Afficher"} les ${n} qui ne sont pas à leur chemin enregistré`,
    revealSketch: "Afficher le dossier",
    sketch: "Sketch BandLab",
    sketchNote: "De l'audio exporté depuis BandLab, pas encore de projet. Son étape, ses notes et ses crédits passent au projet FL quand tu le continues.",
    bandlabLink: "Lien BandLab",
    linkPlaceholder: "https://www.bandlab.com/…",
    badLink: "Le lien doit commencer par https:// (300 caractères max). Pas enregistré.",
    openLink: "Ouvrir dans le navigateur",
    continueTemplate: "Démarrer le projet FL avec",
    continueFl: "Continuer dans FL Studio",
    continuing: "Création…",
    continueHint: "Hivo crée un nouveau projet FL à partir de ce modèle, avec chaque fichier BandLab sur sa propre piste de la playlist dès la mesure 1. Tes projets existants ne sont jamais modifiés.",
    continueNote: (name: string, clips: number, note: string | null) =>
      clips > 0 ? `${name} : ${clips} fichier${plural(clips, "", "s")} BandLab sur la playlist.${note ? ` ${note}.` : ""}` : `${name} est créé. ${note ?? ""}.`,
    continueSkipped: (n: number) => ` ${n} autre${plural(n, " fichier n'y est", "s fichiers n'y sont")} pas (20 au maximum) : glisse-${plural(n, "le", "les")} depuis le dossier BandLab.`,
    continueMixdown: (names: string) => ` Le mix (${names}) reste hors de la playlist, pour ne pas jouer par-dessus les stems.`,
    continueOpenFailed: (name: string, err: string) => `${name} est créé, mais FL Studio ne s'est pas ouvert : ${err}. Ouvre-le depuis le panneau du son.`,
    favorite: "Favori",
    closePanel: "Fermer le panneau du son",
    removeFromRelease: (title: string) => `Retirer de ${title}`,
    cancelVersion: "Annuler la nouvelle version",
    versionNameLabel: "Nom de la nouvelle version",
  },
);

const P = dict(
  {
    songs: "Songs",
    breadcrumb: "Breadcrumb",
    sections: "Song sections",
    overview: "Overview",
    versions: "Versions",
    creditsTab: "Credits and sends",
    saved: (when: string) => `Saved ${when}`,
    release: "Release",
    notesPlaceholder: "No notes yet. Lyrics, flow ideas, what to change. Put [Verse 1] or [Hook] on its own line for a section.",
    renderAgain: "Render again",
    revealFolder: "Reveal in folder",
    location: "Location",
    backups: "Backups",
    backupsValue: (n: number, size: string) => `${n} backup${plural(n, "", "s")}, ${size}`,
    noBackups: "No backups yet.",
    timeSig: "Time signature",
    colSaved: "Saved",
    colSize: "Size",
    cleanTitle: (n: number) => `Clean up ${n} older backup${plural(n, "", "s")}`,
    cleanBody: (size: string, keep: number) => `Frees ${size}. Keeps the ${keep} most recent.`,
    cleanUp: "Clean up",
    pluginsTitle: "Plugins",
    samplesTitle: "Samples",
    sentTitle: "Sent to",
    deleteAsks: "Asks you to confirm.",
  },
  {
    songs: "Sons",
    breadcrumb: "Fil d'Ariane",
    sections: "Sections du son",
    overview: "Aperçu",
    versions: "Versions",
    creditsTab: "Crédits et envois",
    saved: (when: string) => `Enregistré ${when}`,
    release: "Sortie",
    notesPlaceholder: "Pas encore de notes. Paroles, idées de flow, ce qu'il faut changer. Mets [Couplet 1] ou [Refrain] seul sur une ligne pour une section.",
    renderAgain: "Refaire le rendu",
    revealFolder: "Afficher dans le dossier",
    location: "Emplacement",
    backups: "Sauvegardes",
    backupsValue: (n: number, size: string) => `${n} sauvegarde${plural(n, "", "s")}, ${size}`,
    noBackups: "Pas encore de sauvegarde.",
    timeSig: "Signature rythmique",
    colSaved: "Enregistrée",
    colSize: "Taille",
    cleanTitle: (n: number) => `Nettoyer ${n} ancienne${plural(n, "", "s")} sauvegarde${plural(n, "", "s")}`,
    cleanBody: (size: string, keep: number) => `Libère ${size}. Garde les ${keep} plus récentes.`,
    cleanUp: "Nettoyer",
    pluginsTitle: "Plugins",
    samplesTitle: "Samples",
    sentTitle: "Envoyé à",
    deleteAsks: "Te demande de confirmer.",
  },
);

const TH = "border-b border-rule-strong px-2.5 py-2.5 text-left font-mono text-[10.5px] font-normal uppercase tracking-[0.14em] text-engrave";
const TD = "border-b border-rule px-2.5 py-2.5 align-middle";

/** Resolves with the song's render job once it's done or failed (the
 * progress event can land just after the render command returns), or
 * whatever it is after a few seconds. */
function settledJob(path: string): Promise<RenderJob | undefined> {
  const settled = (j: RenderJob | undefined) => j?.status === "done" || j?.status === "error";
  const now = useAppStore.getState().renderJobs.get(path);
  if (settled(now)) return Promise.resolve(now);
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      off();
      resolve(useAppStore.getState().renderJobs.get(path));
    }, 3000);
    const off = useAppStore.subscribe((s) => {
      const j = s.renderJobs.get(path);
      if (settled(j)) {
        clearTimeout(timer);
        off();
        resolve(j);
      }
    });
  });
}

/** The open song vanished from the last scan: its folder is unreachable, or
 * the file is gone. Its data is kept either way. */
export function NotFoundNote({ path }: { path: string }) {
  const unreachable = useAppStore((s) => s.unreachable);
  const t = tr(T);
  const root = unreachable.find((r) => isUnder(path, r));
  return (
    <div role="status" className="rounded border border-warn/40 bg-panel px-3 py-2.5 text-[13px] leading-[18px] text-body">
      <div className="mb-1 flex items-center gap-1.5 font-semibold text-cream">
        <AlertTriangle size={14} className="text-warn" /> {t.notFound}
      </div>
      {root ? t.notFoundUnreachable(root) : t.notFoundGone}
    </div>
  );
}

const H2 = "flex items-baseline gap-3 font-display text-[22px] font-semibold uppercase leading-[26px] tracking-[0.01em] text-cream";
const CARD = "rounded border border-rule bg-panel shadow-plate";
const LABEL = "text-[13px] font-semibold text-cream";
const NOTE = "rounded border px-3 py-2.5 text-[13px] leading-[18px]";
const WARN = `${NOTE} border-warn/40 bg-panel text-body`;

/** A titled block of the song page: the title in caps with an optional
 * count, its actions on the right, then a card (or `plain` content). */
function Section({ label, count, actions, plain = false, children }: { label: string; count?: number; actions?: React.ReactNode; plain?: boolean; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className={H2}>
          {label}
          {count !== undefined && <span className="font-sans text-[13px] font-normal normal-case leading-[18px] tracking-normal text-engrave">{count}</span>}
        </h2>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {plain ? children : <div className={`${CARD} p-5`}>{children}</div>}
    </section>
  );
}

/** One line of a card of facts: what it is on the left, its value right. */
function FactRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-rule py-2.5 text-[13px] last:border-b-0">
      <dt className="shrink-0 text-engrave">{label}</dt>
      <dd className="min-w-0 break-words text-right text-cream">{children}</dd>
    </div>
  );
}

type SongTab = "overview" | "versions" | "credits";

/** One song on its own page: everything about it is edited here (the
 * drawer only reads, and changes the stage). Three tabs: Overview,
 * Versions, Credits and sends. The Launch Kit is a button of the header. */
export function SongPage() {
  const songPath = useAppStore((s) => s.songPath);
  const project = useAppStore((s) => s.projects.find((p) => p.path === s.songPath));
  const workspace = useAppStore((s) => s.workspace);
  const demoMode = useAppStore((s) => s.demoMode);
  const setView = useAppStore((s) => s.setView);
  const updateSong = useAppStore((s) => s.updateSong);
  const addTracks = useAppStore((s) => s.addTracks);
  const removeTrack = useAppStore((s) => s.removeTrack);
  const openAlbum = useAppStore((s) => s.openAlbum);
  const startRender = useAppStore((s) => s.startRender);
  const rendering = useAppStore((s) => s.rendering);
  const duplicateProject = useAppStore((s) => s.duplicateProject);
  const restoreBackup = useAppStore((s) => s.restoreBackup);
  const trashBackups = useAppStore((s) => s.trashBackups);
  const startPackage = useAppStore((s) => s.startPackage);
  const packaging = useAppStore((s) => s.packaging);
  const openLaunchKit = useAppStore((s) => s.openLaunchKit);

  const [tab, setTab] = useState<SongTab>("overview");
  const [versionName, setVersionName] = useState<string | null>(null);
  /** The backup whose compare panel is open, if any. */
  const [comparing, setComparing] = useState<string | null>(null);
  /** The version just saved, to offer moving the crew card to it. */
  const [newVersion, setNewVersion] = useState<{ from: string; to: string } | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "warn" | "error"; text: string } | null>(null);
  const [showAllBackups, setShowAllBackups] = useState(false);
  /** Backups to clean up that sit on a drive with no Recycle Bin: waiting for an explicit OK. */
  const [permanent, setPermanent] = useState<{ project: string; paths: string[]; risky: number } | null>(null);
  // Separate from the backup cleanup's own prompt: the two must never
  // share a confirmation, or an OK meant for old backups deletes a song.
  const [deleteRisky, setDeleteRisky] = useState<string | null>(null);

  // Shared with the Songs bulk tag control, so both offer the same
  // vocabulary and a tag typed here shows up there straight away.
  const allTags = useMemo(() => tagsInUse(workspace.songs), [workspace.songs]);
  const inboxItems = usePhoneInbox((s) => s.items);

  // Nothing to show (the app was reloaded on this page): back to Songs.
  useEffect(() => {
    if (!songPath) setView("library");
  }, [songPath, setView]);

  const t = tr(T);
  const p2 = tr(P);
  if (!songPath) return null;
  const crumbs = (name: string) => (
    <nav aria-label={p2.breadcrumb} className="flex items-center gap-2 text-[13px] text-engrave">
      <button onClick={() => setView("library")} className="rounded text-body hover:text-cream hover:underline focus-visible:outline-2 focus-visible:outline-cream">
        {p2.songs}
      </button>
      <ChevronRight size={12} aria-hidden />
      <span className="truncate">{name}</span>
    </nav>
  );
  // Gone from the last scan: say so instead of leaving under the user.
  if (!project) {
    const name = songPath.split(/[/\\]/).filter(Boolean).pop() ?? songPath;
    return (
      <div className="flex min-w-0 flex-1 flex-col gap-6 overflow-y-auto pb-8 pl-6 pr-12 pt-8">
        {crumbs(name)}
        <PageHeader title={name} sub={<span className="break-all text-engrave">{songPath}</span>} />
        <div className="max-w-[760px]">
          <NotFoundNote path={songPath} />
        </div>
      </div>
    );
  }

  const meta = workspace.songs[project.path] ?? {};
  const detectedKey = detectKey(project.trackNames);
  const albums = albumsOf(workspace, project.path);
  const otherAlbums = workspace.albums.filter((a) => !albums.includes(a));
  const latestRender = project.renders[0];
  const oldBackups = project.backups.slice(KEEP_BACKUPS);
  const visibleBackups = showAllBackups ? project.backups : project.backups.slice(0, 6);
  const sketch = isSketch(project);
  const songMemos = memosForSong(inboxItems, project.path);
  const missingCount = project.samples.filter((s) => s.status === "missing").length;
  const daw = dawOf(project);
  const stage = statusInfo(meta.status);
  const canRender = canRenderInApp(project);

  async function run(action: () => Promise<string | number>, ok: (r: string | number) => string) {
    setMessage(null);
    try {
      const result = await action();
      setMessage({ kind: "ok", text: ok(result) });
    } catch (e) {
      setMessage({ kind: "error", text: errorText(e) });
    }
  }

  const fileName = (p: string) => p.split(/[/\\]/).pop() ?? p;
  // This page reports the song's own render job: done, done with a warning
  // (samples not found), or its error.
  const render = async () => {
    setMessage(null);
    try {
      await startRender([project.path]);
      const job = await settledJob(project.path);
      if (job?.status === "error") setMessage({ kind: "error", text: t.renderFailed(job.message ?? "?") });
      else if (job?.status === "done") setMessage(job.message ? { kind: "warn", text: job.message } : { kind: "ok", text: t.renderDone });
      else setMessage({ kind: "warn", text: t.renderPending });
    } catch (e) {
      setMessage({ kind: "error", text: errorText(e) });
    }
  };
  const renderOff = demoMode || rendering || !canRender;
  const renderTitle = canRender ? t.renderTitle : t.renderFlOnly(daw.exportTip);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-6 overflow-y-auto pb-8 pl-6 pr-12 pt-8">
      {crumbs(project.name)}
      <PageHeader
        title={project.name}
        sub={
          <span className="flex flex-wrap items-center gap-2">
            <DawBadge short={daw.short} label={daw.label} />
            <span className="inline-flex items-center gap-2 text-[13px] text-body">
              <StatusDot color={stage.color} glow={false} /> {stage.label}
            </span>
            <span className="text-engrave" title={project.path}>
              {p2.saved(formatDateTime(lastSaveMs(project)))}
            </span>
          </span>
        }
        actions={
          <>
            <button onClick={() => openLaunchKit(project.path)} className={btn} title={t.launchKitTitle}>
              <Rocket size={15} aria-hidden /> Launch Kit
            </button>
            {sketch ? (
              // No project to open yet: show the BandLab folder instead.
              <button onClick={() => revealInFileManager(project.path)} disabled={demoMode} className={btnPrimary}>
                {t.revealSketch}
              </button>
            ) : (
              <>
                <button onClick={render} disabled={renderOff} title={renderTitle} className={btn}>
                  {t.render}
                </button>
                <button onClick={() => openInFlStudio(project.path).catch((e) => setMessage({ kind: "error", text: t.couldntOpen(errorReason(e)) }))} disabled={demoMode} className={btnPrimary}>
                  {t.openIn(daw.short === "FL" ? "FL" : daw.label)}
                </button>
              </>
            )}
          </>
        }
      />

      <Tabs<SongTab>
        label={p2.sections}
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: p2.overview },
          ...(sketch ? [] : [{ id: "versions" as const, label: p2.versions }]),
          { id: "credits", label: p2.creditsTab },
        ]}
      />

      {message && (
        <div
          role={message.kind === "error" ? "alert" : "status"}
          className={`${NOTE} ${message.kind === "ok" ? "border-rule-strong bg-panel text-ok" : message.kind === "warn" ? "border-warn/40 bg-panel text-body" : "border-missing/40 bg-missing/10 text-red-300"}`}
        >
          {message.text}
        </div>
      )}

      {tab === "overview" && (
        <>
          {/* Crew sharing and what the crew did to this song: empty when solo. */}
          <div className="flex max-w-[760px] flex-col gap-3 empty:hidden [&>*]:!mt-0">
            <ShareToggle path={project.path} />
            <StageConflictBanner path={project.path} />
            <CrewMoveNote path={project.path} />
            {canRender && missingCount > 0 && <div className={WARN}>{t.renderMissingSamples(missingCount)}</div>}
            {(project.ambiguousExports ?? 0) > 0 && <div className={WARN}>{t.ambiguousExports(project.ambiguousExports ?? 0)}</div>}
            {project.readError && <div className={WARN}>{t.readError(project.readError)}</div>}
            {project.inCloud && <div className={WARN}>{t.inCloud}</div>}
            {meta.archived && (
              <div className={`${NOTE} flex items-center justify-between gap-3 border-rule bg-panel text-body`}>
                {t.archivedNote}
                <button onClick={() => updateSong(project.path, { archived: false })} className={btnSm}>
                  {t.unarchive}
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-start gap-6">
            <div className="flex min-w-0 flex-[999_1_480px] flex-col gap-6">
              <div className={`${CARD} flex flex-col gap-4 p-5`}>
                <PipelineSelect path={project.path} />
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <span className={LABEL}>{t.stage}</span>
                    <ColumnSelect path={project.path} />
                  </div>
                  <label className="flex flex-col gap-1.5">
                    <span className={LABEL}>{t.key}</span>
                    <select value={meta.key ?? ""} onChange={(e) => updateSong(project.path, { key: e.target.value || undefined })} className={`${input} h-10 !py-0`}>
                      <option value="">{t.notSet}</option>
                      {KEYS.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                    {!meta.key && detectedKey && (
                      <button onClick={() => updateSong(project.path, { key: detectedKey })} title={t.keyFromTrack} className={`${btnSm} self-start`}>
                        {t.useKey(detectedKey)}
                      </button>
                    )}
                  </label>
                </div>
                <div className="flex flex-col gap-2">
                  <span className={LABEL}>{p2.release}</span>
                  <div className="flex flex-wrap items-center gap-2">
                    {albums.map((a) => (
                      <span key={a.id} className="flex items-center gap-1.5 rounded-[3px] bg-raised py-[5px] pl-2.5 pr-1.5 text-[13px] text-body">
                        <button onClick={() => openAlbum(a.id)} className="hover:text-cream hover:underline">
                          {a.title}
                        </button>
                        <button onClick={() => removeTrack(a.id, project.path)} aria-label={t.removeFromRelease(a.title)} className="rounded text-engrave hover:text-cream">
                          <X size={13} />
                        </button>
                      </span>
                    ))}
                    {otherAlbums.length > 0 && <MenuButton small chevron={false} label={t.addToRelease} options={otherAlbums.map((a) => ({ value: a.id, label: a.title }))} onPick={(id) => addTracks(id, [project.path])} />}
                    {workspace.albums.length === 0 && <span className="text-[13px] text-engrave">{t.noReleases}</span>}
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <span className={LABEL}>{t.tags}</span>
                  <TagEditor tags={meta.tags ?? []} suggestions={allTags} onChange={(tags) => updateSong(project.path, { tags })} />
                </div>
              </div>

              {(sketch || meta.bandlabUrl) && <SketchPanel project={project} />}

              <Section
                label={t.notes}
                actions={
                  <button
                    className={btnSm}
                    title={t.sessionTitle}
                    onClick={() => void openSession({ kind: "song", id: project.path, title: project.name, bpm: project.tempoBpm ?? null }).catch((e) => setMessage({ kind: "error", text: errorText(e) }))}
                  >
                    <MonitorPlay size={15} aria-hidden /> {t.session}
                  </button>
                }
              >
                <NotesEditor key={project.path} value={meta.notes} onChange={(notes) => updateSong(project.path, { notes })} placeholder={p2.notesPlaceholder} />
                <div className="mt-3 empty:hidden">
                  <PhoneMemos memos={songMemos} />
                </div>
              </Section>

              <Section
                label={t.mixdown}
                actions={
                  !sketch && (
                    <button onClick={render} disabled={renderOff} title={renderTitle} className={btnSm}>
                      {latestRender ? p2.renderAgain : t.render}
                    </button>
                  )
                }
              >
                {latestRender ? (
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-cream">{fileName(latestRender.path)}</div>
                        <div className="text-[13px] leading-[18px] text-engrave">
                          {t.rendered(formatDateTime(latestRender.modifiedAtMs), formatBytes(latestRender.sizeBytes))}
                          {project.renders.length > 1 && ` ${t.otherBounces(project.renders.length - 1)}`}
                        </div>
                      </div>
                      <MixdownText project={project} />
                    </div>
                    {!demoMode && <audio controls preload="none" src={audioSrc(latestRender.path)} className="h-8 w-full" />}
                  </div>
                ) : (
                  <p className="text-[13px] leading-[18px] text-engrave">{t.noMixdown}</p>
                )}
              </Section>

              <Section
                label={t.files}
                plain
                actions={
                  <>
                    {!sketch && (
                      <button onClick={() => revealInFileManager(project.path)} disabled={demoMode} className={btnSm}>
                        {p2.revealFolder}
                      </button>
                    )}
                    <button title={t.packageTitle} onClick={() => run(async () => (await startPackage([project.path]), ""), () => t.packageNext)} disabled={demoMode || packaging || !canRender} className={btnSm}>
                      {t.package}
                    </button>
                    {!meta.archived && (
                      <button
                        title={t.archiveTitle}
                        onClick={() => {
                          updateSong(project.path, { archived: true });
                          setView("library");
                        }}
                        className={btnSm}
                      >
                        {t.archive}
                      </button>
                    )}
                  </>
                }
              >
                <div className={`${CARD} px-5 pb-5 pt-1.5`}>
                  <dl className="mb-3 border-b border-rule">
                    <FactRow label={p2.location}>{project.folder}</FactRow>
                  </dl>
                  <FilesPanel project={project} />
                </div>
              </Section>
            </div>

            {!sketch && (
              <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
                <Section label={t.project} plain>
                  <dl className={`${CARD} px-5 py-1.5`}>
                    <FactRow label={t.tempo}>{project.tempoBpm ? `${formatBpm(project.tempoBpm)} BPM` : "–"}</FactRow>
                    <FactRow label={p2.timeSig}>{project.timeSigNum ? `${project.timeSigNum}/${project.timeSigDenom}` : "–"}</FactRow>
                    <FactRow label={t.dawVersion(daw.label)}>{(project.flVersion?.split(".").slice(0, 3).join(".") ?? project.dawVersion?.replace(/^(Ableton Live|Studio One|REAPER)\s*/i, "")) || "–"}</FactRow>
                    <FactRow label={t.recordings}>{project.recordingsCount ? `${project.recordingsCount}, ${formatBytes(project.recordingsBytes)}` : t.none}</FactRow>
                  </dl>
                </Section>
                <PluginsAndSamples project={project} />
              </div>
            )}
          </div>

          <DeleteSong project={project} risky={deleteRisky === project.path} setRisky={setDeleteRisky} run={run} demoMode={demoMode} />
        </>
      )}

      {tab === "versions" && !sketch && (
        <div className="flex max-w-[760px] flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-body">{project.backups.length ? `${p2.backupsValue(project.backups.length, formatBytes(backupsBytes(project)))}.` : p2.noBackups}</p>
            {versionName === null ? (
              <button onClick={() => setVersionName(`${project.name} v2`)} disabled={demoMode} className={btn}>
                <Plus size={15} aria-hidden /> {t.saveVersion}
              </button>
            ) : (
              <form
                className="flex min-w-[280px] flex-1 gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = versionName;
                  setVersionName(null);
                  const from = project.path;
                  void run(
                    () => duplicateProject(from, name),
                    (p) => (setNewVersion({ from, to: String(p) }), t.created(fileName(String(p)))),
                  );
                }}
              >
                <input autoFocus value={versionName} onChange={(e) => setVersionName(e.target.value)} aria-label={t.versionNameLabel} className={input} />
                <button type="submit" className={btn}>
                  {t.create}
                </button>
                <button type="button" onClick={() => setVersionName(null)} aria-label={t.cancelVersion} className={`${btn} !w-10 !px-0`}>
                  <X size={15} />
                </button>
              </form>
            )}
          </div>
          {newVersion?.from === project.path && <MoveShareOffer from={newVersion.from} to={newVersion.to} onDone={() => setNewVersion(null)} />}

          {project.backups.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[480px] border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th scope="col" className={`${TH} w-[46%]`}>
                      {p2.colSaved}
                    </th>
                    <th scope="col" className={`${TH} w-[18%] text-right`}>
                      {p2.colSize}
                    </th>
                    <th className={TH} />
                  </tr>
                </thead>
                <tbody className="[&>tr:last-child>*]:border-b-0">
                  {visibleBackups.map((b) => (
                    <Fragment key={b.path}>
                      <tr>
                        <th scope="row" className={`${TD} text-left font-semibold text-cream`}>
                          {formatDateTime(b.modifiedAtMs)}
                        </th>
                        <td className={`${TD} text-right font-mono text-xs text-body`}>{formatBytes(b.sizeBytes)}</td>
                        <td className={TD}>
                          <span className="flex justify-end gap-2">
                            {/* Before restoring, which is otherwise a leap: a date
                                and a size are not enough to pick a version. */}
                            <button title={t.compareTitle} onClick={() => setComparing(comparing === b.path ? null : b.path)} aria-expanded={comparing === b.path} className={btnSm}>
                              {t.compare}
                            </button>
                            <button title={t.restoreTitle} disabled={demoMode} onClick={() => run(() => restoreBackup(b.path, project.path), (p) => t.restoredAs(fileName(String(p))))} className={btnSm}>
                              {t.restore}
                            </button>
                          </span>
                        </td>
                      </tr>
                      {comparing === b.path && (
                        <tr>
                          <td colSpan={3} className={TD}>
                            <BackupCompare backupPath={b.path} projectPath={project.path} onClose={() => setComparing(null)} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {project.backups.length > visibleBackups.length && (
            <div className="flex">
              <button onClick={() => setShowAllBackups(true)} className={btn}>
                {t.showAll(project.backups.length)}
              </button>
            </div>
          )}
          {oldBackups.length > 0 && (
            <div className={`${CARD} flex flex-wrap items-center gap-4 px-5 py-4`}>
              <div className="min-w-[260px] flex-1">
                <div className="font-semibold text-cream">{p2.cleanTitle(oldBackups.length)}</div>
                <div className="text-[13px] leading-[18px] text-engrave">{p2.cleanBody(formatBytes(backupsBytes({ ...project, backups: oldBackups })), KEEP_BACKUPS)}</div>
              </div>
              <ConfirmButton
                disabled={demoMode}
                label={p2.cleanUp}
                confirmLabel={t.confirmTrash(oldBackups.length, trashName())}
                onConfirm={() =>
                  run(
                    async () => {
                      const paths = oldBackups.map((b) => b.path);
                      // Removable or network drive: no Recycle Bin, so ask first.
                      const risky = await backupsOnRiskyVolumes(paths);
                      if (risky.length > 0) {
                        setPermanent({ project: project.path, paths, risky: risky.length });
                        return -1;
                      }
                      return trashBackups(paths);
                    },
                    (n) => (n === -1 ? t.nothingDeleted : t.movedToTrash(Number(n), trashName())),
                  )
                }
                className={btnDanger}
              />
            </div>
          )}
          {permanent && permanent.project === project.path && (
            <div role="alert" className={`${NOTE} border-missing/40 bg-missing/10 text-red-300`}>
              {permanent.risky === permanent.paths.length ? t.riskyAll : t.riskySome(permanent.risky)}
              {t.riskyRest(trashName())}
              <b className="font-semibold">{t.deletedPermanently}</b>.
              <div className="mt-2 flex gap-2">
                <button
                  onClick={() => {
                    const paths = permanent.paths;
                    setPermanent(null);
                    void run(() => trashBackups(paths, true), (n) => t.deleted(Number(n)));
                  }}
                  className={btnDangerSm}
                >
                  {t.deletePermanently}
                </button>
                <button onClick={() => setPermanent(null)} className={btnSm}>
                  {t.keepThem}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "credits" && (
        <div className="flex max-w-[760px] flex-col gap-6">
          <Section label={t.credits} count={meta.credits?.length ?? 0}>
            <SongCredits project={project} />
          </Section>
          <Section label={p2.sentTitle} count={meta.pitches?.length ?? 0}>
            <SongPitches project={project} />
          </Section>
        </div>
      )}
    </div>
  );
}

/** Delete a song: the last thing in the panel, and the only control here
 * that destroys work.
 *
 * It goes to the Recycle Bin rather than away, the way backup cleanup
 * does, so a misclick costs a trip to the Trash and not a track. Its
 * backups go with it — they outlive nothing once the project is gone —
 * and exported mixdowns stay, because deleting a finished export is not
 * what anyone means by deleting a project. The button says so before it
 * is pressed, rather than afterwards.
 *
 * On a drive with no Recycle Bin the delete is refused outright by the
 * Rust side and the user gets a second, explicit prompt naming the
 * consequence. That prompt is its own state: sharing one with the backup
 * cleanup would let an OK meant for old backups land on a song. */
function DeleteSong({
  project,
  risky,
  setRisky,
  run,
  demoMode,
}: {
  project: ProjectInfo;
  risky: boolean;
  setRisky: (path: string | null) => void;
  run: (action: () => Promise<string | number>, ok: (r: string | number) => string) => Promise<void>;
  demoMode: boolean;
}) {
  const deleteProjects = useAppStore((s) => s.deleteProjects);
  const deleteSongFolders = useAppStore((s) => s.deleteSongFolders);
  const leave = () => useAppStore.getState().setView("library");
  const [kept, setKept] = useState<KeptFolder | null>(null);
  const t = tr(T);
  const name = project.name;

  const go = (allowPermanent: boolean) =>
    run(
      async () => {
        const r = await deleteProjects([project.path], allowPermanent);
        // A song folder usually holds more than the project file: the
        // takes recorded into it, the mixdown bounced out of it. Those are
        // reported and left alone — deleting someone's vocal takes as a
        // side effect of deleting a .flp is not a thing to do quietly.
        if (r.kept[0]) {
          setKept(r.kept[0]);
          return "";
        }
        // Nothing left to show: the panel would sit on a missing song.
        leave();
        return "";
      },
      () => t.deleteDone,
    );

  return (
    <div className="flex flex-col gap-3 border-t border-rule pt-4">
      <div className="flex flex-wrap items-center gap-4">
      <ConfirmButton
        disabled={demoMode}
        label={t.deleteSong}
        confirmLabel={t.deleteConfirm(name)}
        onConfirm={async () => {
          const onRisky = await pathsOnRiskyVolumes([project.path]);
          if (onRisky.length > 0) {
            setRisky(project.path);
            return;
          }
          await go(false);
        }}
        className={btnDanger}
      />
      <p className="min-w-[260px] flex-1 text-[13px] leading-[18px] text-engrave">
        {t.deleteWhat(name)} {tr(P).deleteAsks}
      </p>
      </div>
      {kept && (
        <div className={WARN}>
          {t.deleteKept(kept.files, kept.examples.join(", "))}
          <div className="mt-2 flex gap-2">
            <ConfirmButton
              label={t.deleteFolder}
              confirmLabel={t.deleteFolder}
              onConfirm={async () => {
                const folder = kept.path;
                setKept(null);
                await run(
                  async () => {
                    await deleteSongFolders([folder]);
                    leave();
                    return "";
                  },
                  () => t.folderGone,
                );
              }}
              className={btnDangerSm}
            />
            <button
              onClick={() => {
                setKept(null);
                leave();
              }}
              className={btnSm}
            >
              {t.keepThem}
            </button>
          </div>
        </div>
      )}
      {risky && (
        <div role="alert" className={`${NOTE} border-missing/40 bg-missing/10 text-red-300`}>
          {t.deleteRisky}
          <b className="font-semibold">{t.deletedPermanently}</b>.
          <div className="mt-2 flex gap-2">
            <button
              onClick={() => {
                setRisky(null);
                void go(true);
              }}
              className={btnDangerSm}
            >
              {t.deletePermanently}
            </button>
            <button onClick={() => setRisky(null)} className={btnSm}>
              {t.keepThem}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function PluginsAndSamples({ project }: { project: ProjectInfo }) {
  const [showSamples, setShowSamples] = useState(false);
  const missingP = missingPlugins(project);
  // "installed" is only checked for FL's wrapper plugins; for the other
  // DAWs every plugin comes back null, which isn't "native".
  const checksInstalled = dawOf(project).id === "fl-studio";
  const thirdParty = project.plugins.filter((p) => p.installed !== null);
  const native = project.plugins.filter((p) => p.installed === null);
  // A number, not the list: a new [] on every read would loop the store.
  const sampleFolderCount = useAppStore((s) => s.settings.sampleFolders?.length ?? 0);
  const setView = useAppStore((s) => s.setView);
  const counts = { ok: 0, relocated: 0, missing: 0 };
  for (const s of project.samples) counts[s.status]++;
  const problemSamples = project.samples.filter((s) => s.status !== "ok");
  const fileName = (p: string) => p.split(/[/\\]/).pop() ?? p;
  const t = tr(T);

  return (
    <>
      <Section label={tr(P).pluginsTitle} count={project.plugins.length}>
        {missingP.length > 0 && (
          <div className="mb-3 flex items-start gap-1.5 rounded border border-missing/40 bg-missing/10 px-2.5 py-2 text-[13px] text-red-300">
            <AlertTriangle size={13} className="mt-px shrink-0" />
            {t.notInstalled(missingP.map((p) => p.name).join(", "))}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {thirdParty.map((p) => (
            <span
              key={p.name}
              title={p.vendor ?? undefined}
              className={`rounded-[3px] px-2.5 py-[5px] text-[13px] ${p.installed ? "bg-raised text-body" : "bg-missing/10 text-red-300 line-through decoration-missing/60"}`}
            >
              {p.name}
            </span>
          ))}
          {native.map((p) => (
            <span key={p.name} className="rounded-[3px] border border-rule px-2.5 py-1 text-[13px] text-body">
              {p.name}
            </span>
          ))}
          {project.plugins.length === 0 && <span className="text-[13px] text-engrave">{t.noneFound}</span>}
        </div>
        {!checksInstalled && project.plugins.length > 0 && (
          <p className="mt-2 text-[13px] leading-[18px] text-engrave">{t.pluginsUnknown(dawOf(project).label)}</p>
        )}
      </Section>

      <Section label={tr(P).samplesTitle} count={project.samples.length}>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
          <span className="flex items-center gap-1 text-body">
            <CheckCircle2 size={13} className="text-ok" /> {t.found(counts.ok)}
          </span>
          {counts.relocated > 0 && (
            <span className="flex items-center gap-1 text-body" title={t.movedTitle}>
              <FolderInput size={13} className="text-engrave" /> {t.moved(counts.relocated)}
            </span>
          )}
          {counts.missing > 0 && (
            <span className="flex items-center gap-1 text-red-300">
              <AlertTriangle size={12} /> {t.missing(counts.missing)}
            </span>
          )}
        </div>
        {counts.missing > 0 && sampleFolderCount === 0 && (
          <p className="mt-2 text-[13px] leading-[18px] text-engrave">
            {t.librariesHint}{" "}
            <button onClick={() => setView("settings", "samples")} className="text-body underline-offset-2 hover:text-cream hover:underline">
              {t.librariesLink}
            </button>
          </p>
        )}
        {problemSamples.length > 0 && (
          <>
            <button onClick={() => setShowSamples(!showSamples)} className="mt-2 text-[13px] text-body underline underline-offset-2 hover:text-cream">
              {t.toggleProblems(showSamples, problemSamples.length)}
            </button>
            {showSamples && (
              <ul className="mt-2 max-h-48 space-y-0.5 overflow-auto text-[13px]">
                {problemSamples.map((s) => (
                  <li key={s.path} title={s.path} className={`truncate ${s.status === "missing" ? "text-red-300" : "text-body"}`}>
                    {s.status === "missing" ? "✕" : "↪"} {fileName(s.path)}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </Section>
    </>
  );
}

/** A BandLab sketch's link and "Continue in FL Studio" (src/lib/sketch.ts,
 * src-tauri/src/sketch.rs). Songs continued from a sketch keep the link. */
function SketchPanel({ project }: { project: ProjectInfo }) {
  const saved = useAppStore((s) => s.workspace.songs[project.path]?.bandlabUrl ?? "");
  const updateSong = useAppStore((s) => s.updateSong);
  const continueSketch = useAppStore((s) => s.continueSketch);
  const demoMode = useAppStore((s) => s.demoMode);
  const sketch = isSketch(project);
  const [link, setLink] = useState(saved);
  const [templatePath, setTemplatePath] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const factory = useFactoryTemplates(sketch, setTemplatePath);
  useEffect(() => setLink(saved), [saved]);
  const clean = cleanBandlabUrl(link);
  const t = tr(T);

  function saveLink() {
    if (clean === null || clean === saved) return;
    updateSong(project.path, { bandlabUrl: clean || undefined });
  }

  async function continueInFl() {
    setBusy(true);
    setError(null);
    try {
      // The drawer moves to the new .flp once this returns, so an open
      // failure is reported in the app's error banner.
      const done = await continueSketch(project.path, templatePath);
      // Only what needs a hand goes in the (red) banner: the audio not in the
      // project, files left off past 20, the mixdown left off for the stems.
      if (done.clips === 0 || done.skipped > 0 || done.mixdown.length > 0) {
        const extra = (done.skipped > 0 ? t.continueSkipped(done.skipped) : "") + (done.mixdown.length > 0 ? t.continueMixdown(done.mixdown.join(", ")) : "");
        const note = done.notes?.length ? done.notes.map(errorReason).join("; ") : done.note;
        useAppStore.setState({ actionError: t.continueNote(project.name, done.clips, note) + extra });
      }
      await openInFlStudio(done.flp).catch((e) =>
        useAppStore.setState({ actionError: t.continueOpenFailed(project.name, errorReason(e)) }),
      );
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <Section label={sketch ? t.sketch : t.bandlabLink}>
      {sketch && <p className="mb-3 text-[11px] leading-relaxed text-engrave">{t.sketchNote}</p>}
      {sketch && <div className={`${sectionLabel} mb-1.5`}>{t.bandlabLink}</div>}
      <div className="flex gap-2">
        <input
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onBlur={saveLink}
          onKeyDown={(e) => e.key === "Enter" && saveLink()}
          placeholder={t.linkPlaceholder}
          maxLength={MAX_BANDLAB_URL}
          className={`${input} py-1.5 text-xs`}
        />
        <button onClick={() => saved && openExternal(saved)} disabled={!saved} title={t.openLink} className={btn}>
          <ExternalLink size={13} />
        </button>
      </div>
      {clean === null && <div className="mt-1 text-[11px] text-warn">{t.badLink}</div>}

      {sketch && (
        <div className="mt-4">
          <div className={`${sectionLabel} mb-1.5`}>{t.continueTemplate}</div>
          <TemplateSelect value={templatePath} onChange={setTemplatePath} factory={factory} className="py-1.5 text-xs" />
          <button onClick={continueInFl} disabled={demoMode || busy || !templatePath} className={`${btnPrimary} mt-2`}>
            <FileAudio size={14} /> {busy ? t.continuing : t.continueFl}
          </button>
          <p className="mt-1.5 text-[11px] leading-relaxed text-engrave">{t.continueHint}</p>
          {error && <div className="mt-2 rounded border border-missing/30 bg-missing/10 px-3 py-2 text-xs text-missing">{error}</div>}
        </div>
      )}
    </Section>
  );
}

/** The song's column on ITS pipeline — not the five hardcoded stages.
 *
 * The drawer used to render STATUSES directly, so a column renamed to
 * "Studio" or given a colour on the pipeline never showed up here: the two
 * screens disagreed about the same song. It reads the board the song is
 * actually on, which is not necessarily the one on screen.
 *
 * Picking a column sets the stage AND pins the column, the same pair a drag
 * on the board writes, so both routes leave the song in the same place. */
export function ColumnSelect({ path }: { path: string }) {
  const workspace = useAppStore((s) => s.workspace);
  const updateSong = useAppStore((s) => s.updateSong);
  const meta = workspace.songs[path];
  const boards = resolveBoards(workspace).boards;
  const board = boards.find((b) => b.id === boardOfSong(meta, boards)) ?? boards[0];
  const cfg = resolvePipeline({ pipeline: board.config });
  const current = columnOf(meta, cfg);

  return (
    <div className="flex items-center gap-2">
      <StatusDot color={columnColor(current)} />
      <select
        value={current.id}
        onChange={(e) => {
          const next = cfg.columns.find((c) => c.id === e.target.value);
          if (!next) return;
          const before = { status: meta?.status, column: meta?.column };
          updateSong(path, { status: next.stage ?? undefined, column: next.id });
          // Same toast as a drag on the board, with the way back.
          if ((next.stage ?? undefined) !== before.status) announceStage([path], next.stage ?? undefined, () => useAppStore.getState().updateSong(path, before));
        }}
        aria-label={tr(T).stage}
        className={`${input} h-10 !py-0`}
      >
        {cfg.columns.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Which pipeline this song sits on, changed from the song itself.
 *
 * Moving one between pipelines meant going to the Library, ticking it and
 * finding the bulk bar — not somewhere anyone looks, and not where you are
 * when you decide a track belongs with the beats instead. Shown only when
 * there is another pipeline to move it to.
 *
 * It sits above the stage picker on purpose: the pipeline decides WHICH
 * columns that picker offers, so reading top to bottom matches what
 * happens when you change it. */
function PipelineSelect({ path }: { path: string }) {
  const workspace = useAppStore((s) => s.workspace);
  const move = useAppStore((s) => s.moveSongToPipelineBoard);
  const t = tr(T);
  const { boards } = resolveBoards(workspace);
  if (boards.length < 2) return null;
  const current = boardOfSong(workspace.songs[path], boards);
  return (
    <div className="flex flex-col gap-1.5">
      <div className={LABEL}>{t.pipeline}</div>
      <select
        value={current}
        aria-label={t.pipeline}
        onChange={(e) => move(path, e.target.value)}
        className={`${input} h-10 !py-0`}
      >
        {boards.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </div>
  );
}
