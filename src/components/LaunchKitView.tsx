import { Fragment, useEffect, useRef, useState } from "react";
import { Check, ChevronRight, FolderOpen, Minus, Pause, Pencil, Play, Plus, RotateCcw, Sparkles } from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import { useCrewStore } from "../store/useCrewStore";
import * as api from "../lib/tauri";
import {
  aiSummary,
  buildKit,
  demoAnalysis,
  formatDuration,
  kitChecks,
  kitFiles,
  kitGuide,
  type KitGuide,
  type KitLang,
  kitSnippets,
  SNIPPET_LENGTHS,
  artistLine,
  masterBaseName,
  type Check as KitCheck,
  type KitField,
  type KitInput,
  inEnglish,
  kitArtists,
  finalCoverMessage,
  parseDate,
} from "../lib/launchKit";
import { busyDates, daysUntil, releaseOf } from "../lib/releaseDates";
import { KIT_STEPS, canShareAnswer, needsAnswer, releaseOwned, stepAfter, stepFields, type KitStepId } from "../lib/kitSteps";
import { captionSections } from "../lib/releases";
import { changeStage } from "../store/stageMoves";
import { useToast } from "../store/useToast";
import { KitHub } from "./launchkit/KitHub";
import { openReleaseTab } from "./releases/ReleasePage";
import { acceptFingerprint, exportedFolderName, exportFingerprint, exportStatus, isKitAccepted, isLossless, kitMaster, lastLyricsLanguage, previousKitFolder } from "../lib/kitState";
import { dict, plural, tr } from "../i18n";
import { aiDisclosure, draftCopy, reviewKit } from "../lib/ai";
import { formatRelative } from "../lib/format";
import { formatBpm, stageRank, statusInfo } from "../lib/songs";
import type { SongMeta, Album, AudioAnalysis, FileEntry, KitFieldId, ProjectInfo, Snippet } from "../types";
import { useVisibleSongs } from "./LibraryView";
import { SongPicker } from "./SongPicker";
import { ShortsPanel } from "./ShortsPanel";
import { CoverConcepts } from "./CoverConcepts";
import { ConfirmButton, Modal, StatusSelect, btn, btnPrimary, btnSm } from "./ui";
import { canRenderInApp } from "../lib/daws";
import { CheckLine, Checkbox, FieldRow, MixdownText, SourceBadge, StatusDot } from "../ui";
import { errorReason, errorText } from "../lib/errors";
import { StepAssign, useGivenTo } from "./launchkit/assign";
import { SendToPhone } from "./launchkit/SendToPhone";

// Snippet colors: the dark categorical slots, in fixed order (as elsewhere).
const SNIPPET_COLORS = ["#ff5a1f", "#f2efe8", "#3ddc84"];


const T = dict(
  {
    steps: "Kit steps",
    breadcrumb: "Breadcrumb",
    launchKit: "Launch Kit",
    openSong: "Open song",
    onRelease: (title: string, n: number | null) => (n ? `${title}, track ${n}` : title),
    stepDistribution: "Distribution",
    stepSnippets: "Snippets",
    stepShorts: "Shorts",
    stepCover: "Cover art",
    stepExport: "Export",
    back: "Back",
    next: (step: string) => `Next: ${step}`,
    stNeed: (n: number) => `${n} need${plural(n, "s", "")} you`,
    stCheck: (n: number) => `${n} to check`,
    stDone: "Done",
    stNoMixdown: "No mixdown",
    stListening: "Listening…",
    stNoAnalysis: "Could not be read",
    stSnippets: (n: number) => `${n} set`,
    stNoFfmpeg: "ffmpeg not set",
    stShortsReady: "Ready to render",
    stCoverReady: "Ready",
    stCoverNot: "Not ready",
    stDrafted: "Drafted",
    stEdited: "Edited by you",
    stEmpty: "Empty",
    needsYou: "Needs you",
    fieldsLeft: (n: number) => `${n} field${plural(n, "", "s")}`,
    allAnswered: "All answered",
    filledIn: "Filled in for you",
    colField: "Field",
    colValue: "Value",
    colSource: "Source",
    none: "None",
    editField: (label: string) => `Edit ${label}`,
    srcRelease: "Release",
    setOnce: (title: string) => `set once on ${title}`,
    onTheRelease: "On the release",
    useForAll: (n: number, title: string) => `Use this answer for all ${n} ${title} tracks`,
    usedForAll: (label: string, n: number) => `${label} copied to ${n} other track${plural(n, "", "s")}`,
    coverRules: "Distributors reject covers with URLs, social handles, prices or store logos.",
    coverIsReady: "Final cover marked ready",
    coverSpec: "3000 × 3000 px, JPG or PNG, RGB. Hivo checks the size when you attach it.",
    coverNone: "No final cover attached",
    coverAttached: "Final cover attached",
    coverFile: (name: string, w: number, h: number): string => `${name}, ${w} × ${h} px, in the kit folder.`,
    coverAttach: "Attach the final cover",
    coverReplace: "Replace",
    coverShow: "Show in folder",
    coverElsewhere: "My final cover is ready somewhere else",
    coverSample: "Not on sample data.",
    briefFor: "Brief for whoever makes it",
    captionsIntro: "Drafted from the fields in steps 1 and 2.",
    capAnnounce: "Announce",
    capTeaser: "Teaser, to post with the Hook snippet",
    capReleaseDay: "Release day",
    copy: "Copy",
    captionCopied: "Caption copied",
    editCaptions: "Edit captions",
    doneEditing: "Done editing",
    exportTitle: "Export the kit",
    exportIntro: "Everything goes into one folder: metadata, snippets, shorts, cover and captions. You can export now and again later; what is missing is listed in the folder.",
    noExportFolder: "No export folder yet. Choose one before exporting.",
    chooseFolder: "Choose folder",
    acceptTitle: "Accept the kit",
    acceptHint: "Says you checked every pre-filled value. An edit, a new master or a credit change undoes it.",
    empty: "Link a project folder (or load sample data) to build a launch kit.",
    needExportFolder: "Set an export folder in Settings first.",
    openSettings: "Open Settings",
    unavailable: "The song this kit was opened for isn't in the Library any more (archived, a template, or no longer in a linked folder).",
    pickAnother: "Open the kit for another song",
    backToSong: "Song",
    backToSongTitle: "Back to this song's panel in the Library",
    moveToStage: (stage: string) => `Move to ${stage}`,
    renderNow: "Render now",
    rendering: "Rendering…",
    exportConfirm: (missing: number, flagged: number) => {
      const what = [missing && `${missing} field${plural(missing, "", "s")} still need${plural(missing, "s", "")} you`, flagged && `the AI flagged ${flagged}`]
        .filter(Boolean)
        .join(" and ");
      return `${what[0].toUpperCase()}${what.slice(1)}. Export anyway? Open items go in checklist.md and the distributor sheet.`;
    },
    answerFirst: "Answer the fields marked “Needs you” first",
    markReviewed: "Mark every pre-filled value as reviewed",
    accepted: "Accepted",
    acceptAll: "Accept all",
    exportOffDemo: "Export is off for sample data",
    exportWhere: "Writes the kit to <export folder>/Launch Kits/",
    exporting: "Exporting…",
    exportKit: "Export kit",
    includeArtistIds: "Include artist IDs",
    artistIdsHint: (artists: { name: string; profiles: unknown[] }[]) =>
      artists.length === 0
        ? "No one credited on this song yet (credit people in the song panel)."
        : `Adds artist-ids.md and an \"Artist profiles\" section to the distributor sheet: ${artists.map((a) => `${a.name} (${a.profiles.length} ID${plural(a.profiles.length, "", "s")})`).join(", ")}. Look up profiles in People to fill them.`,
    exported: (open: number) => `Kit exported${open ? `, with ${open} open item(s) listed in checklist.md` : ""}.`,
    showFolder: "Show folder",
    useSuggestions: (n: number) => `Use all ${n} AI suggestion${plural(n, "", "s")}`,
    resetConfirm: "Undo every change you made in this kit?",
    clickAgain: "Sure? Click again",
    exportAnyway: "Export anyway",
    cancel: "Cancel",
    resetAll: "Reset all edits",
    blankConfirm: "Clear every pre-filled value so you can fill the kit in by hand? (Reset all edits brings them back.)",
    startBlank: "Start blank",
    metadata: "Metadata",
    releaseTiming: "Release timing",
    distribution: "Distribution: what the upload form asks",
    snippetsCard: "Snippets for reels and stories",
    coverBrief: "Cover art brief",
    captions: "Captions",
    // AI panel
    aiOff: "AI drafts and checks are off. They need a free Gemini API key.",
    addKey: "Add a key",
    notChecked: "Not checked yet.",
    changedSince: "Some values changed since the last check.",
    allRight: "Every field looks right.",
    toLookAt: (n: number) => `${n} field${plural(n, "", "s")} to look at.`,
    notCheckedN: (n: number) => `${n} field${plural(n, "", "s")} not checked. Re-check.`,
    noProblems: "No problems found.",
    aiLayer: "AI layer",
    writing: "Writing…",
    writeCopy: "Write captions & brief",
    upToDate: "Already checked, and nothing changed since: no need to spend free AI quota",
    checkingAll: "Checking every field…",
    checkKit: "Check kit",
    checked: "Checked",
    recheck: "Re-check",
    backToTemplate: "Back to the template text",
    discardDrafts: "Discard AI drafts",
    checkedAgo: (when: string) => ` · checked ${when}`,
    retries: "If Gemini is busy this retries on its own; it gives up after 2 minutes.",
    backup: (model: string, backup: string) => `${model} was overloaded, so ${backup} (the backup free model) answered.`,
    // Snippets
    renderForSnippets: "Render a mixdown to get snippets.",
    listening: "Listening to the mixdown…",
    noAnalysis: "No analysis",
    tooShort: "The mixdown is shorter than 15 seconds.",
    stripHelp: "Drag a snippet to move it, or click to put the selected one there",
    loudness: "Loudness of the mixdown over time",
    snippetStart: (label: string) => `${label} start`,
    dragToMove: (label: string) => `${label}: drag to move`,
    snippetLength: (label: string) => `${label} length`,
    editedByYou: "edited by you",
    barEarlier: "1 bar earlier",
    secEarlier: "1 s earlier",
    barLater: "1 bar later",
    secLater: "1 s later",
    backToDetected: "Back to the detected spot and length",
    noAudioDemo: "No audio in sample data",
    playSnippet: "Play this snippet",
    snippetsHelp:
      "Drag a snippet on the waveform, click to drop the selected one there, or type a start time. Clips are cut on export, with short fades, into snippets/ in the kit.",
    startTime: "Start time",
    // Caption language
    captionLanguage: "Caption language",
    captionsIn: "Captions in",
    forThisKit: "for this kit",
    fromSettings: "(from Settings)",
    // Export record
    changedSinceExport: "Changed since export",
    changedSinceExportHint: "The values, the master or the snippets changed since the last export: export again so the files match",
    exportedAgo: (when: string) => `Exported ${when}`,
    waitAnalysis: "Wait until the master has been listened to",
    releaseDayCame: "The release date has come. Move the song on when it's out.",
    markCoverDone: "Mark as ready",
    // Master
    masterLabel: "Master",
    masterHint: "The file the kit uploads, cuts the snippets from and puts in the shorts",
    masterAuto: "newest lossless",
    lossy: "lossy",
    // Dates
    useReleaseDate: (date: string) => `Use the release's date (${date})`,
    setOnRelease: (title: string) => `Set this date on "${title}"`,
    setOnReleaseHint: "Every track of the release then takes this date",
    preSave: "Pre-save link",
    preSaveHint: "Optional. The captions mention a pre-save only when there's one",
    preSaveInvalid: "An https:// link",
    // Cover
    // AI overwrite
    overwriteConfirm: "This replaces the captions and brief you edited. Write new ones anyway?",
    writeAnyway: "Write anyway",
  },
  {
    steps: "Étapes du kit",
    breadcrumb: "Fil d'Ariane",
    launchKit: "Launch Kit",
    openSong: "Ouvrir le son",
    onRelease: (title: string, n: number | null) => (n ? `${title}, piste ${n}` : title),
    stepDistribution: "Distribution",
    stepSnippets: "Extraits",
    stepShorts: "Shorts",
    stepCover: "Cover",
    stepExport: "Export",
    back: "Retour",
    next: (step: string) => `Suivant : ${step}`,
    stNeed: (n: number) => `${n} à compléter`,
    stCheck: (n: number) => `${n} à vérifier`,
    stDone: "Fait",
    stNoMixdown: "Pas de mixdown",
    stListening: "Écoute…",
    stNoAnalysis: "Lecture impossible",
    stSnippets: (n: number) => `${n} réglé${plural(n, "", "s")}`,
    stNoFfmpeg: "ffmpeg pas réglé",
    stShortsReady: "Prêt à rendre",
    stCoverReady: "Prête",
    stCoverNot: "Pas prête",
    stDrafted: "Rédigés",
    stEdited: "Modifiés par toi",
    stEmpty: "Vide",
    needsYou: "À compléter",
    fieldsLeft: (n: number) => `${n} champ${plural(n, "", "s")}`,
    allAnswered: "Tout est rempli",
    filledIn: "Rempli pour toi",
    colField: "Champ",
    colValue: "Valeur",
    colSource: "Source",
    none: "Aucun",
    editField: (label: string) => `Modifier ${label}`,
    srcRelease: "Sortie",
    setOnce: (title: string) => `réglé une fois sur ${title}`,
    onTheRelease: "Sur la sortie",
    useForAll: (n: number, title: string) => `Utiliser cette réponse pour les ${n} morceaux de ${title}`,
    usedForAll: (label: string, n: number) => `${label} copié sur ${n} autre${plural(n, "", "s")} morceau${plural(n, "", "x")}`,
    coverRules: "Les distributeurs refusent les covers avec des URL, des pseudos, des prix ou des logos de plateformes.",
    coverIsReady: "Cover finale marquée prête",
    coverSpec: "3000 × 3000 px, JPG ou PNG, RVB. Hivo vérifie la taille quand tu la joins.",
    coverNone: "Aucune cover finale jointe",
    coverAttached: "Cover finale jointe",
    coverFile: (name: string, w: number, h: number) => `${name}, ${w} × ${h} px, dans le dossier du kit.`,
    coverAttach: "Joindre la cover finale",
    coverReplace: "Remplacer",
    coverShow: "Afficher dans le dossier",
    coverElsewhere: "Ma cover finale est prête ailleurs",
    coverSample: "Pas sur les données d'exemple.",
    briefFor: "Brief pour la personne qui la fait",
    captionsIntro: "Rédigés à partir des champs des étapes 1 et 2.",
    capAnnounce: "Annonce",
    capTeaser: "Teaser, à poster avec l'extrait du hook",
    capReleaseDay: "Jour de sortie",
    copy: "Copier",
    captionCopied: "Texte copié",
    editCaptions: "Modifier les textes",
    doneEditing: "Terminé",
    exportTitle: "Exporter le kit",
    exportIntro: "Tout va dans un seul dossier : métadonnées, extraits, shorts, cover et textes. Tu peux exporter maintenant et recommencer plus tard ; ce qui manque est listé dans le dossier.",
    noExportFolder: "Pas encore de dossier d'export. Choisis-en un avant d'exporter.",
    chooseFolder: "Choisir un dossier",
    acceptTitle: "Accepter le kit",
    acceptHint: "Dit que tu as vérifié chaque valeur pré-remplie. Une modification, un nouveau master ou un crédit changé l'annule.",
    empty: "Relie un dossier de projets (ou charge les données d'exemple) pour monter un Launch Kit.",
    needExportFolder: "Choisis d'abord un dossier d'export dans les Réglages.",
    openSettings: "Ouvrir les Réglages",
    unavailable: "Le son pour lequel ce kit était ouvert n'est plus dans la Bibliothèque (archivé, modèle, ou plus dans un dossier relié).",
    pickAnother: "Ouvrir le kit d'un autre son",
    backToSong: "Son",
    backToSongTitle: "Revenir au panneau de ce son dans la Bibliothèque",
    moveToStage: (stage: string) => `Passer en ${stage}`,
    renderNow: "Faire le rendu",
    rendering: "Rendu en cours…",
    exportConfirm: (missing: number, flagged: number) => {
      const what = [missing && `${missing} champ${plural(missing, "", "s")} à compléter`, flagged && `l'IA en a signalé ${flagged}`].filter(Boolean).join(" et ");
      return `${what[0].toUpperCase()}${what.slice(1)}. Exporter quand même ? Ce qui reste ouvert va dans checklist.md et la fiche distributeur.`;
    },
    answerFirst: "Réponds d'abord aux champs marqués « À compléter »",
    markReviewed: "Marque toutes les valeurs pré-remplies comme relues",
    accepted: "Accepté",
    acceptAll: "Tout accepter",
    exportOffDemo: "Pas d'export avec les données d'exemple",
    exportWhere: "Écrit le kit dans <dossier d'export>/Launch Kits/",
    exporting: "Export…",
    exportKit: "Exporter le kit",
    includeArtistIds: "Inclure les ID artistes",
    artistIdsHint: (artists: { name: string; profiles: unknown[] }[]) =>
      artists.length === 0
        ? "Personne n'est crédité sur ce son pour l'instant (crédite des personnes dans le panneau du son)."
        : `Ajoute artist-ids.md et une section « Profils artistes » à la fiche distributeur : ${artists.map((a) => `${a.name} (${a.profiles.length} ID${plural(a.profiles.length, "", "s")})`).join(", ")}. Cherche les profils dans Personnes pour les remplir.`,
    exported: (open: number) => `Kit exporté${open ? `, avec ${open} point${plural(open, "", "s")} ouvert${plural(open, "", "s")} dans checklist.md` : ""}.`,
    showFolder: "Ouvrir le dossier",
    useSuggestions: (n: number) => plural(n, "Utiliser la suggestion de l'IA", `Utiliser les ${n} suggestions de l'IA`),
    resetConfirm: "Annuler tous tes changements dans ce kit ?",
    clickAgain: "Sûr ? Clique encore",
    exportAnyway: "Exporter quand même",
    cancel: "Annuler",
    resetAll: "Annuler toutes les modifs",
    blankConfirm: "Vider toutes les valeurs pré-remplies pour remplir le kit à la main ? (« Annuler toutes les modifs » les remet.)",
    startBlank: "Partir de zéro",
    metadata: "Métadonnées",
    releaseTiming: "Quand ça sort",
    distribution: "Distribution : ce que demande le formulaire d'upload",
    snippetsCard: "Extraits pour les reels et stories",
    coverBrief: "Brief de la cover",
    captions: "Textes",
    aiOff: "Les brouillons et vérifs IA sont coupés. Il faut une clé API Gemini gratuite.",
    addKey: "Ajouter une clé",
    notChecked: "Pas encore vérifié.",
    changedSince: "Des valeurs ont changé depuis la dernière vérif.",
    allRight: "Tous les champs ont l'air bons.",
    toLookAt: (n: number) => `${n} champ${plural(n, "", "s")} à regarder.`,
    notCheckedN: (n: number) => `${n} champ${plural(n, "", "s")} pas vérifié${plural(n, "", "s")}. Revérifie.`,
    noProblems: "Aucun problème trouvé.",
    aiLayer: "Couche IA",
    writing: "Écriture…",
    writeCopy: "Écrire textes et brief",
    upToDate: "Déjà vérifié, et rien n'a changé depuis : pas besoin de griller le quota IA gratuit",
    checkingAll: "Vérif de chaque champ…",
    checkKit: "Vérifier le kit",
    checked: "Vérifié",
    recheck: "Revérifier",
    backToTemplate: "Revenir au texte modèle",
    discardDrafts: "Jeter les brouillons IA",
    checkedAgo: (when: string) => ` · vérifié ${when}`,
    retries: "Si Gemini est occupé, ça réessaie tout seul ; ça abandonne au bout de 2 minutes.",
    backup: (model: string, backup: string) => `${model} était surchargé, donc ${backup} (le modèle gratuit de secours) a répondu.`,
    renderForSnippets: "Fais le rendu d'un mixdown pour avoir des extraits.",
    listening: "Écoute du mixdown…",
    noAnalysis: "Pas d'analyse",
    tooShort: "Le mixdown fait moins de 15 secondes.",
    stripHelp: "Glisse un extrait pour le déplacer, ou clique pour y placer celui sélectionné",
    loudness: "Volume du mixdown dans le temps",
    snippetStart: (label: string) => `Début de ${label}`,
    dragToMove: (label: string) => `${label} : glisse pour déplacer`,
    snippetLength: (label: string) => `Durée de ${label}`,
    editedByYou: "modifié par toi",
    barEarlier: "1 mesure plus tôt",
    secEarlier: "1 s plus tôt",
    barLater: "1 mesure plus tard",
    secLater: "1 s plus tard",
    backToDetected: "Revenir à la position et à la durée détectées",
    noAudioDemo: "Pas d'audio dans les données d'exemple",
    playSnippet: "Écouter cet extrait",
    snippetsHelp:
      "Glisse un extrait sur la forme d'onde, clique pour y poser celui sélectionné, ou tape un début. Les extraits sont coupés à l'export, avec de courts fondus, dans snippets/ du kit.",
    startTime: "Début",
    captionLanguage: "Langue des textes",
    captionsIn: "Textes en",
    forThisKit: "pour ce kit",
    fromSettings: "(depuis les Réglages)",
    changedSinceExport: "Modifié depuis l'export",
    changedSinceExportHint: "Les valeurs, le master ou les extraits ont changé depuis le dernier export : exporte à nouveau pour que les fichiers suivent",
    exportedAgo: (when: string) => `Exporté ${when}`,
    waitAnalysis: "Attends la fin de l'écoute du master",
    releaseDayCame: "La date de sortie est arrivée. Fais avancer le son quand il est sorti.",
    markCoverDone: "Marquer prête",
    masterLabel: "Master",
    masterHint: "Le fichier que le kit envoie, d'où sont coupés les extraits et qui va dans les shorts",
    masterAuto: "le plus récent sans perte",
    lossy: "avec perte",
    useReleaseDate: (date: string) => `Prendre la date de la sortie (${date})`,
    setOnRelease: (title: string) => `Mettre cette date sur "${title}"`,
    setOnReleaseHint: "Tous les morceaux de la sortie prennent alors cette date",
    preSave: "Lien de pré-save",
    preSaveHint: "Optionnel. Les textes ne parlent de pré-save que s'il y en a un",
    preSaveInvalid: "Un lien en https://",
    overwriteConfirm: "Ça remplace les textes et le brief que tu as modifiés. En écrire de nouveaux quand même ?",
    writeAnyway: "Écrire quand même",
  },
);


/** Keyed by mixdown path + mtime + tempo: re-analyze when the mixdown
 * changes, or the tempo does (snippets snap to its bar grid). */
const analysisCache = new Map<string, AudioAnalysis>();

function useAnalysis(project: ProjectInfo | undefined, render: FileEntry | undefined, demoMode: boolean) {
  const key = render ? `${render.path}|${render.modifiedAtMs}|${project?.tempoBpm ?? ""}` : null;
  const [state, setState] = useState<{ key: string | null; analysis: AudioAnalysis | null; error: string | null; loading: boolean }>({
    key: null,
    analysis: null,
    error: null,
    loading: false,
  });

  useEffect(() => {
    if (!project || !render || !key) return setState({ key, analysis: null, error: null, loading: false });
    if (demoMode) return setState({ key, analysis: demoAnalysis(project), error: null, loading: false });
    const cached = analysisCache.get(key);
    if (cached) return setState({ key, analysis: cached, error: null, loading: false });
    let live = true;
    setState({ key, analysis: null, error: null, loading: true });
    api
      .analyzeAudio(render.path, project.tempoBpm)
      .then((a) => {
        analysisCache.set(key, a);
        if (live) setState({ key, analysis: a, error: null, loading: false });
      })
      .catch((e) => live && setState({ key, analysis: null, error: errorReason(e), loading: false }));
    return () => {
      live = false;
    };
  }, [key, demoMode]); // eslint-disable-line react-hooks/exhaustive-deps

  return state.key === key ? state : { analysis: null, error: null, loading: !!key };
}

/** Launch Kit: every kit by release, or one song's kit in seven steps. */
export function LaunchKitView() {
  const launchPath = useAppStore((s) => s.launchPath);
  return launchPath ? <KitPage key={launchPath} launchPath={launchPath} /> : <KitHub />;
}

function KitPage({ launchPath }: { launchPath: string }) {
  const songs = useVisibleSongs();
  const openLaunchKit = useAppStore((s) => s.openLaunchKit);
  const workspace = useAppStore((s) => s.workspace);
  const settings = useAppStore((s) => s.settings);
  const setKitCaptionLanguage = useAppStore((s) => s.setKitCaptionLanguage);
  const setKitIncludeArtistIds = useAppStore((s) => s.setKitIncludeArtistIds);
  const demoMode = useAppStore((s) => s.demoMode);
  const setKitEdit = useAppStore((s) => s.setKitEdit);
  const setKitEdits = useAppStore((s) => s.setKitEdits);
  const crewName = useCrewStore((s) => s.crews.find((c) => c.id === s.activeCrewId)?.name ?? null);
  const crewSongs = useCrewStore((s) => s.songs);
  const setSnippetStart = useAppStore((s) => s.setSnippetStart);
  const setSnippetLength = useAppStore((s) => s.setSnippetLength);
  const acceptKit = useAppStore((s) => s.acceptKit);
  const pinKitReleaseDate = useAppStore((s) => s.pinKitReleaseDate);
  const patchKit = useAppStore((s) => s.patchKit);
  const updateAlbum = useAppStore((s) => s.updateAlbum);

  // A kit opened for one song never silently shows another: when that song
  // is gone (archived, a template, no longer in a linked folder), say so.
  const project = songs.find((p) => p.path === launchPath);
  const openAlbum = useAppStore((s) => s.openAlbum);
  const [step, setStep] = useState<KitStepId>("metadata");
  const givenTo = useGivenTo();
  const [editingCaptions, setEditingCaptions] = useState(false);
  const setView = useAppStore((s) => s.setView);
  const openDetail = useAppStore((s) => s.openDetail);
  const startRender = useAppStore((s) => s.startRender);
  const rendering = useAppStore((s) => s.rendering);
  const masterFile = project ? kitMaster(project, workspace.songs[project.path]) : undefined;
  const { analysis, error: analysisError, loading } = useAnalysis(project, masterFile, demoMode);
  const [exportState, setExportState] = useState<{ status: "idle" | "running" } | { status: "done"; dir: string } | { status: "error"; message: string }>({ status: "idle" });
  /** The "what's in your kit" popup, shown once after each export. */
  const [guide, setGuide] = useState<{ guide: KitGuide; lang: KitLang; dir: string } | null>(null);

  const t = tr(T);
  // "Export anyway" step when fields are still open (before any early return: hooks).
  const [exportArmed, setExportArmed] = useState(false);

  if (!project) {
    if (songs.length > 0) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <p className="max-w-md text-sm text-body">{t.unavailable}</p>
          <button onClick={() => openLaunchKit(null)} className={btn}>
            {t.pickAnother}
          </button>
        </div>
      );
    }
    return <div className="flex flex-1 items-center justify-center text-sm text-engrave">{t.empty}</div>;
  }

  const meta = workspace.songs[project.path] ?? {};
  const master = masterFile;
  // Fridays already taken: other releases, other kits, the crew's songs
  // (never this song's own release or its siblings: releaseDates.ts).
  const busy = busyDates({ path: project.path, albums: workspace.albums, songs: workspace.songs, crewSongs });
  const kitInput: KitInput = {
    project,
    meta,
    people: workspace.people,
    albums: workspace.albums,
    analysis,
    captionLanguage: meta.launchKit?.captionLanguage ?? settings.captionLanguage ?? "fr",
    lastLanguage: lastLyricsLanguage(workspace.songs, project.path),
    labelName: crewName,
    busyDates: busy,
    songs: workspace.songs,
  };
  const fields = buildKit(kitInput);
  const snippets = kitSnippets(analysis, meta);
  const checkOptions = { master, analysisFailed: !!master && !loading && !analysis, finalCoverDone: !!meta.launchKit?.finalCoverDone };
  const extra = kitChecks(project, analysis, checkOptions);
  const all: KitCheck[] = [...extra, ...fields.flatMap((f) => (f.check ? [f.check] : []))];
  const missing = all.filter((c) => c.level === "missing").length;
  const ai = aiSummary(fields);
  const warnings = all.length - missing + ai.flagged;
  const accepted = isKitAccepted(project, meta, workspace.albums);
  const byId = (id: KitField["id"]) => fields.find((f) => f.id === id)!;
  const fingerprint = exportFingerprint(fields, master, snippets);
  const exported = exportStatus(meta, fingerprint);
  const release = releaseOf(workspace.albums, project.path);
  const releaseDate = byId("releaseDate");
  const daysToRelease = daysUntil(releaseDate.value);

  const edits = meta.launchKit?.edits ?? {};
  // stageRank counts down from Promotion (0) to Creation, Unsorted last.
  const beforeRelease = stageRank(meta.status) > stageRank("release");
  // "Move to Release" only once the date has come, never before.
  const releaseDue = beforeRelease && daysToRelease !== null && daysToRelease <= 0;
  const suggestions = fields.filter((f) => f.review && !f.review.stale && f.review.suggestion && f.review.suggestion !== f.value);

  /** The suggested release date becomes the song's date once the kit is
   * accepted or exported, so the Calendar, the Dashboard and the crew see
   * the date the exported files announce (it would otherwise move to the
   * next Friday a week later). A release's own date is left alone. */
  function keepReleaseDate() {
    if (!project) return;
    // Kept as a suggestion: a date set on the release later still wins.
    if (edits.releaseDate === undefined && releaseDate.source === "suggested" && releaseDate.value) pinKitReleaseDate(project.path, releaseDate.value);
  }

  function handleAccept() {
    if (!project) return;
    keepReleaseDate();
    acceptKit(project.path, acceptFingerprint(project, meta, workspace.albums));
  }

  /** Into the song's panel, in the Library. */
  function backToSong() {
    if (!project) return;
    setView("library");
    openDetail(project.path);
  }

  async function handleRender() {
    if (!project) return;
    setExportState({ status: "idle" });
    try {
      await startRender([project.path]);
    } catch (e) {
      setExportState({ status: "error", message: errorText(e) });
    }
  }

  async function handleExport() {
    if (!project) return;
    if (!settings.outputFolder) return setExportState({ status: "error", message: t.needExportFolder });
    // Open items: ask once, inline (a second press of Export anyway goes on).
    if (missing + ai.flagged > 0 && !exportArmed) {
      setExportArmed(true);
      return;
    }
    setExportArmed(false);
    keepReleaseDate();
    const title = byId("title").value || project.name;
    setExportState({ status: "running" });
    try {
      const lang: KitLang = kitInput.captionLanguage ?? "fr";
      const masterExt = master?.path.split(".").pop()?.toLowerCase() ?? null;
      const dir = await api.exportLaunchKit({
        folderName: title,
        // The files don't follow the app's language (distributor sheet, checklist).
        files: inEnglish(() =>
          kitFiles(buildKit(kitInput), snippets, kitChecks(project, analysis, checkOptions), lang, masterExt, meta.launchKit?.includeArtistIds ? kitArtists(meta, kitInput.people) : null),
        ),
        master: master?.path ?? null,
        masterName: masterBaseName(fields, project.name),
        clips: snippets,
        song: project.path,
        previousFolder: previousKitFolder(meta),
      });
      patchKit(project.path, { exported: { atMs: Date.now(), fingerprint, folder: exportedFolderName(dir, title) } });
      setExportState({ status: "done", dir });
      setGuide({ guide: kitGuide(lang, { title, master: masterExt ? `${masterBaseName(fields, project.name)}.${masterExt}` : null, snippets: snippets.map((s) => s.label) }), lang, dir });
    } catch (e) {
      setExportState({ status: "error", message: errorText(e) });
    }
  }

  const form = { metadata: stepFields(fields, "metadata"), distribution: stepFields(fields, "distribution") };
  const flagged = (f: KitField) => !needsAnswer(f) && (!!f.check || (!!f.review && !f.review.stale && f.review.verdict !== "ok"));
  type Tone = "warn" | "ok" | "idle";
  const formStatus = (id: "metadata" | "distribution"): { text: string; tone: Tone } => {
    const toCheck = form[id].fields.filter(flagged).length;
    return form[id].missing ? { text: t.stNeed(form[id].missing), tone: "warn" } : toCheck ? { text: t.stCheck(toCheck), tone: "warn" } : { text: t.stDone, tone: "ok" };
  };
  const captions = byId("captions");
  const status: Record<KitStepId, { text: string; tone: Tone }> = {
    metadata: formStatus("metadata"),
    distribution: formStatus("distribution"),
    snippets: !master ? { text: t.stNoMixdown, tone: "warn" } : loading ? { text: t.stListening, tone: "idle" } : !analysis ? { text: t.stNoAnalysis, tone: "warn" } : { text: t.stSnippets(snippets.length), tone: "ok" },
    shorts: settings.ffmpegPath ? { text: t.stShortsReady, tone: "idle" } : { text: t.stNoFfmpeg, tone: "warn" },
    cover: meta.launchKit?.finalCoverDone ? { text: t.stCoverReady, tone: "ok" } : { text: t.stCoverNot, tone: "idle" },
    captions: !captions.value.trim() ? { text: t.stEmpty, tone: "warn" } : { text: captions.source === "edited" ? t.stEdited : t.stDrafted, tone: "ok" },
    export:
      exported === "never" || !meta.launchKit?.exported
        ? { text: "", tone: "idle" }
        : exported === "changed"
          ? { text: t.changedSinceExport, tone: "warn" }
          : { text: t.exportedAgo(formatRelative(meta.launchKit.exported.atMs)), tone: "ok" },
  };
  const stepName: Record<KitStepId, string> = { metadata: t.metadata, distribution: t.stepDistribution, snippets: t.stepSnippets, shorts: t.stepShorts, cover: t.stepCover, captions: t.captions, export: t.stepExport };
  const audioChecks = extra.filter((c) => c.message !== finalCoverMessage());
  const parts = captionSections(captions.value);
  const cut = !!(parts.announce || parts.teaser || parts.releaseDay);
  const prev = stepAfter(step, -1);
  const next = stepAfter(step);
  const trackNumber = release ? release.trackPaths.indexOf(project.path) + 1 : null;
  const facts = [project.tempoBpm ? `${formatBpm(project.tempoBpm)} BPM` : null, meta.key ?? null].filter(Boolean).join(", ");
  const acceptButton = (
    <button onClick={handleAccept} disabled={missing > 0 || !!accepted} title={missing > 0 ? t.answerFirst : t.markReviewed} className={btnSm}>
      <Check size={14} aria-hidden /> {accepted ? t.accepted : t.acceptAll}
    </button>
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-5 overflow-y-auto pb-8 pl-6 pr-12 pt-8">
      <nav aria-label={t.breadcrumb} className="flex shrink-0 items-center gap-2 text-[13px] text-engrave">
        <button onClick={() => openLaunchKit(null)} className="rounded text-body hover:text-cream hover:underline focus-visible:outline-2 focus-visible:outline-cream">
          {t.launchKit}
        </button>
        <ChevronRight size={12} aria-hidden />
        <span className="truncate">{project.name}</span>
      </nav>

      <header className="flex shrink-0 flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="break-words font-display text-[52px] font-semibold uppercase leading-[54px] tracking-[0.01em] text-cream">{byId("title").value || project.name}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-sm text-body">
            <StatusSelect compact name={project.name} value={meta.status} onChange={(status) => changeStage([project.path], status)} />
            {facts && <span>{facts}</span>}
            <MixdownText project={project} />
            {release && (
              <button onClick={() => openAlbum(release.id)} className="rounded hover:text-cream hover:underline focus-visible:outline-2 focus-visible:outline-cream">
                {t.onRelease(release.title, trackNumber)}
              </button>
            )}
            <button onClick={backToSong} title={t.backToSongTitle} className="rounded text-engrave underline underline-offset-2 hover:text-cream focus-visible:outline-2 focus-visible:outline-cream">
              {t.openSong}
            </button>
          </div>
        </div>
        <div className="pb-2">
          <SongPicker songs={songs} current={project} workspace={workspace} onSelect={(path) => openLaunchKit(path)} />
        </div>
      </header>

      {releaseDue && (
        <div className={`${CARD} flex shrink-0 flex-wrap items-center gap-3 px-4 py-2.5 text-sm text-cream`}>
          <span className="min-w-0 flex-1">{t.releaseDayCame}</span>
          <button onClick={() => changeStage([project.path], "release")} className={btnSm}>
            {t.moveToStage(statusInfo("release").label)}
          </button>
        </div>
      )}

      <div className="grid shrink-0 grid-cols-[210px_minmax(0,1fr)] items-start gap-x-8">
        <div className="sticky top-0 flex flex-col gap-3">
        <nav aria-label={t.steps} className="flex flex-col gap-0.5">
          {KIT_STEPS.map((id, i) => {
            const on = id === step;
            return (
              <button
                key={id}
                onClick={() => setStep(id)}
                aria-current={on ? "step" : undefined}
                className={`flex items-start gap-3 rounded px-2.5 py-2 text-left focus-visible:outline-2 focus-visible:outline-cream ${on ? "bg-raised" : "hover:bg-row-hover"}`}
              >
                <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border font-mono text-[11px] ${on ? "border-cream text-cream" : "border-rule-strong text-engrave"}`}>{i + 1}</span>
                <span className="min-w-0">
                  <span className={`block text-sm ${on ? "font-semibold text-cream" : "text-body"}`}>{stepName[id]}</span>
                  {status[id].text && <span className={`block text-[13px] leading-[18px] ${TONE[status[id].tone]}`}>{status[id].text}</span>}
                  {givenTo(meta, id) && <span className="block text-[13px] leading-[18px] text-engrave">{givenTo(meta, id)}</span>}
                </span>
              </button>
            );
          })}
        </nav>
        <StepAssign path={project.path} meta={meta} step={step} />
        </div>

        <div className="flex min-w-0 max-w-[760px] flex-col gap-5">
          {exportArmed && (
            <div className={`${CARD} flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm text-cream`} role="alertdialog">
              <StatusDot color="var(--color-warn)" glow={false} />
              <span className="min-w-0 flex-1">{t.exportConfirm(missing, ai.flagged)}</span>
              <button onClick={() => setExportArmed(false)} className={btnSm}>
                {t.cancel}
              </button>
              <button onClick={handleExport} className={btnSm}>
                {t.exportAnyway}
              </button>
            </div>
          )}
          {exportState.status === "done" && (
            <div role="status" className={`${CARD} flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm text-cream`}>
              <StatusDot color="var(--color-ok)" glow={false} />
              <span className="min-w-0 flex-1">{t.exported(missing + warnings)}</span>
              <button onClick={() => api.revealInFileManager(exportState.dir)} className={btnSm}>
                <FolderOpen size={14} aria-hidden /> {t.showFolder}
              </button>
            </div>
          )}
          {exportState.status === "error" && (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded border border-missing/40 bg-missing/10 px-4 py-2.5 text-sm text-red-300">
              <span className="min-w-0 flex-1">{exportState.message}</span>
              {!settings.outputFolder && (
                <button onClick={() => setView("settings", "export")} className={btnSm}>
                  {t.openSettings}
                </button>
              )}
            </div>
          )}

          {step === "metadata" && (
            <>
              {project.renders.length > 1 && (
                <div className={`${CARD} px-4 py-3`}>
                  <MasterPicker renders={project.renders} value={meta.launchKit?.master} current={master} onChange={(path) => patchKit(project.path, { master: path })} />
                </div>
              )}
              <FieldsStep key="metadata" path={project.path} list={form.metadata.fields} release={release} edits={edits} action={acceptButton} />
            </>
          )}

          {step === "distribution" && (
            <>
              <FieldsStep key="distribution" path={project.path} list={form.distribution.fields} release={release} edits={edits} action={acceptButton} />
              {((release?.releaseDate && releaseDate.value !== release.releaseDate) || (release && !release.releaseDate && parseDate(releaseDate.value))) && (
                <div className="flex flex-wrap gap-2">
                  {release?.releaseDate && releaseDate.value !== release.releaseDate && (
                    <button onClick={() => setKitEdit(project.path, "releaseDate", undefined)} className={btnSm}>
                      {t.useReleaseDate(release.releaseDate)}
                    </button>
                  )}
                  {release && !release.releaseDate && parseDate(releaseDate.value) && (
                    <button onClick={() => updateAlbum(release.id, { releaseDate: releaseDate.value })} title={t.setOnReleaseHint} className={btnSm}>
                      {t.setOnRelease(release.title)}
                    </button>
                  )}
                </div>
              )}
              <div className={`${CARD} px-4 py-3`}>
                <PreSaveInput value={meta.launchKit?.preSaveUrl ?? ""} onChange={(url) => patchKit(project.path, { preSaveUrl: url || undefined, acceptedAtMs: undefined })} />
              </div>
              <AiPanel key={`ai:${project.path}`} path={project.path} input={kitInput} fields={fields} />
            </>
          )}

          {step === "snippets" && (
            <>
              <StepHead title={t.snippetsCard} sub={t.snippetsHelp} />
              {audioChecks.map((c) => (
                <div key={c.message} className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <CheckLine check={c} />
                  </div>
                  {project.renders.length === 0 && c.level === "missing" && canRenderInApp(project) && !demoMode && (
                    <button onClick={() => void handleRender()} disabled={rendering} className={`${btnSm} shrink-0`}>
                      {rendering ? t.rendering : t.renderNow}
                    </button>
                  )}
                </div>
              ))}
              <div className={`${CARD} p-4`}>
                <Snippets
                  project={project}
                  render={master}
                  analysis={analysis}
                  snippets={snippets}
                  loading={loading}
                  error={analysisError}
                  demoMode={demoMode}
                  onMove={(key, start) => setSnippetStart(project.path, key, start)}
                  onLength={(key, length) => setSnippetLength(project.path, key, length)}
                />
              </div>
            </>
          )}

          {step === "shorts" && <ShortsPanel key={`shorts:${project.path}`} project={project} master={master} fields={fields} snippets={snippets} analysisLoading={loading} analysisError={analysisError} />}

          {step === "cover" && (
            <>
              <StepHead title={t.stepCover} sub={t.coverRules} />
              <FinalCoverCard path={project.path} meta={meta} title={byId("title").value || project.name} demoMode={demoMode} />
              <div className={`${CARD} flex flex-col gap-2 p-4`}>
                <div className="font-semibold text-cream">{t.briefFor}</div>
                <FieldRow field={byId("coverBrief")} onChange={(v) => setKitEdit(project.path, "coverBrief", v)} bare />
              </div>
              <div>
                <CoverConcepts
                  key={project.path}
                  path={project.path}
                  title={byId("title").value || project.name}
                  artists={artistLine(byId("artists").value, byId("featuring").value)}
                  brief={byId("coverBrief").value}
                  releaseType={byId("releaseType").value}
                />
              </div>
            </>
          )}

          {step === "captions" && (
            <>
              <StepHead title={t.captions} sub={t.captionsIntro} />
              <CaptionLanguage
                value={kitInput.captionLanguage ?? "fr"}
                own={!!meta.launchKit?.captionLanguage}
                onChange={(lang) => setKitCaptionLanguage(project.path, lang === (settings.captionLanguage ?? "fr") ? undefined : lang)}
              />
              {cut &&
                !editingCaptions &&
                (
                  [
                    ["announce", t.capAnnounce],
                    ["teaser", t.capTeaser],
                    ["releaseDay", t.capReleaseDay],
                  ] as const
                ).map(([id, label]) =>
                  parts[id] ? (
                    <div key={id} className={`${CARD} flex flex-col gap-2 p-4`}>
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-cream">{label}</span>
                        <button onClick={() => void navigator.clipboard?.writeText(parts[id]).then(() => useToast.getState().show(t.captionCopied))} className={btnSm}>
                          {t.copy}
                        </button>
                      </div>
                      <p className="whitespace-pre-wrap text-[15px] leading-6 text-cream">{parts[id]}</p>
                    </div>
                  ) : null,
                )}
              {(editingCaptions || !cut) && (
                <div className={`${CARD} p-4`}>
                  <FieldRow field={captions} onChange={(v) => setKitEdit(project.path, "captions", v)} bare />
                </div>
              )}
              {cut && (
                <div className="flex">
                  <button onClick={() => setEditingCaptions(!editingCaptions)} className={btnSm}>
                    {editingCaptions ? (
                      t.doneEditing
                    ) : (
                      <>
                        <Pencil size={14} aria-hidden /> {t.editCaptions}
                      </>
                    )}
                  </button>
                </div>
              )}
              <AiPanel key={`ai:${project.path}`} path={project.path} input={kitInput} fields={fields} />
            </>
          )}

          {step === "export" && (
            <>
              <StepHead title={t.exportTitle} sub={t.exportIntro} />
              <ul className={CARD}>
                {KIT_STEPS.filter((id) => id !== "export").map((id) => (
                  <li key={id} className="border-b border-rule last:border-b-0">
                    <button onClick={() => setStep(id)} className="flex w-full items-center justify-between gap-4 px-4 py-2.5 text-left hover:bg-row-hover focus-visible:outline-2 focus-visible:outline-cream">
                      <span className="font-semibold text-cream">{stepName[id]}</span>
                      <span className={`text-[13px] ${TONE[status[id].tone]}`}>{status[id].text}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className={`${CARD} flex flex-wrap items-center gap-4 px-4 py-3.5`}>
                <div className="min-w-[220px] flex-1">
                  <div className="font-semibold text-cream">{t.acceptTitle}</div>
                  <div className="text-[13px] leading-[18px] text-engrave">{t.acceptHint}</div>
                </div>
                {acceptButton}
              </div>
              <span title={t.artistIdsHint(kitArtists(meta, kitInput.people))}>
                <Checkbox checked={!!meta.launchKit?.includeArtistIds} onChange={(on) => setKitIncludeArtistIds(project.path, on)}>
                  {t.includeArtistIds}
                </Checkbox>
              </span>
              {!settings.outputFolder && (
                <div className={`${CARD} flex flex-wrap items-center gap-3.5 px-4 py-3`}>
                  <StatusDot color="var(--color-warn)" glow={false} />
                  <span className="min-w-[220px] flex-1 text-sm text-body">{t.noExportFolder}</span>
                  <button onClick={() => setView("settings", "export")} className={btnSm}>
                    {t.chooseFolder}
                  </button>
                </div>
              )}
              <SendToPhone path={project.path} meta={meta} title={byId("title").value || project.name} captions={{ announce: parts.announce ?? "", teaser: parts.teaser ?? "", releaseDay: parts.releaseDay ?? "" }} />
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-body">
                {suggestions.length > 0 && (
                  <button onClick={() => setKitEdits(project.path, Object.fromEntries(suggestions.map((f) => [f.id, f.review!.suggestion!])))} className={btnSm}>
                    {t.useSuggestions(suggestions.length)}
                  </button>
                )}
                {Object.keys(edits).length > 0 && (
                  <span title={t.resetConfirm}>
                    <ConfirmButton label={t.resetAll} confirmLabel={t.clickAgain} onConfirm={() => setKitEdits(project.path, null)} className="underline underline-offset-2 hover:text-cream" />
                  </span>
                )}
                <span title={t.blankConfirm}>
                  <ConfirmButton
                    label={t.startBlank}
                    confirmLabel={t.clickAgain}
                    onConfirm={() => setKitEdits(project.path, Object.fromEntries(fields.filter((f) => f.kind !== "multiline").map((f) => [f.id, ""])))}
                    className="underline underline-offset-2 hover:text-cream"
                  />
                </span>
              </div>
            </>
          )}

          <footer className="flex items-center justify-between gap-3 border-t border-rule pt-4">
            {prev ? (
              <button onClick={() => setStep(prev)} className={btn}>
                {t.back}
              </button>
            ) : (
              <span />
            )}
            {next ? (
              // On Shorts the main action is the render, so Next stays neutral.
              <button onClick={() => setStep(next)} className={step === "shorts" ? btn : btnPrimary}>
                {t.next(stepName[next])} <ChevronRight size={15} aria-hidden />
              </button>
            ) : (
              <button onClick={handleExport} disabled={demoMode || exportState.status === "running" || loading} title={demoMode ? t.exportOffDemo : loading ? t.waitAnalysis : t.exportWhere} className={btnPrimary}>
                {exportState.status === "running" ? t.exporting : t.exportKit}
              </button>
            )}
          </footer>
        </div>
      </div>
      {guide && <KitExportedDialog {...guide} onClose={() => setGuide(null)} />}
    </div>
  );
}

const CARD = "rounded border border-rule bg-panel shadow-plate";
const TONE = { warn: "text-warn", ok: "text-ok", idle: "text-engrave" };
const TH = "border-b border-rule-strong px-2.5 py-2.5 text-left font-mono text-[10.5px] font-normal uppercase tracking-[0.14em] text-engrave";
const TD = "border-b border-rule px-2.5 py-2.5 align-middle";

/** The final cover: attached through a native picker that checks it (Rust:
 * `attach_final_cover`), or ticked by hand when it lives somewhere else. */
function FinalCoverCard({ path, meta, title, demoMode }: { path: string; meta: SongMeta; title: string; demoMode: boolean }) {
  const t = tr(T);
  const patchKit = useAppStore((s) => s.patchKit);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const kit = meta.launchKit;
  const file = kit?.finalCover;
  const ready = !!kit?.finalCoverDone;

  async function attach() {
    setBusy(true);
    setError(null);
    try {
      const got = await api.attachFinalCover({ song: path, previousFolder: previousKitFolder(meta), folderName: title });
      if (got) patchKit(path, { finalCover: { ...got, atMs: Date.now() }, finalCoverDone: true });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`${CARD} flex flex-col gap-3 px-4 py-3.5`}>
      <div className="flex flex-wrap items-center gap-4">
        <StatusDot color={ready ? "var(--color-ok)" : "var(--color-warn)"} glow={false} />
        <div className="min-w-[220px] flex-1">
          <div className="font-semibold text-cream">{file ? t.coverAttached : ready ? t.coverIsReady : t.coverNone}</div>
          <div className="break-all text-[13px] leading-[18px] text-engrave">
            {file ? t.coverFile(file.path.split(/[\\/]/).pop() ?? "", file.width, file.height) : t.coverSpec}
          </div>
        </div>
        {file && (
          <button onClick={() => api.revealInFileManager(file.path)} className={btnSm}>
            {t.coverShow}
          </button>
        )}
        <button onClick={attach} disabled={busy || demoMode} title={demoMode ? t.coverSample : undefined} className={file ? btnSm : btn}>
          {file ? t.coverReplace : t.coverAttach}
        </button>
      </div>
      {error && (
        <p role="alert" className="text-[13px] leading-[18px] text-missing">
          {error}
        </p>
      )}
      {!file && (
        <Checkbox checked={ready} onChange={(on) => patchKit(path, { finalCoverDone: on || undefined })}>
          {t.coverElsewhere}
        </Checkbox>
      )}
    </div>
  );
}

function StepHead({ title, sub, action }: { title: string; sub?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="font-display text-[26px] font-semibold uppercase leading-[30px] tracking-[0.01em] text-cream">{title}</h2>
        {sub && <div className="mt-1 text-sm text-body">{sub}</div>}
      </div>
      {action}
    </div>
  );
}

/** One form step: the fields nobody answered yet as inputs, the rest as a
 * table of value and where it came from, each row opening to edit. */
function FieldsStep({ path, list, release, edits, action }: { path: string; list: KitField[]; release: Album | undefined; edits: Partial<Record<KitFieldId, string>>; action: React.ReactNode }) {
  const setKitEdit = useAppStore((s) => s.setKitEdit);
  // A field stays in "Needs you" once you start answering it there.
  const [pinned, setPinned] = useState<Set<KitFieldId>>(() => new Set());
  const [open, setOpen] = useState(() => new Set(list.filter((f) => !needsAnswer(f) && (f.check || (f.review && !f.review.stale && f.review.verdict !== "ok"))).map((f) => f.id)));
  const t = tr(T);
  const needs = list.filter((f) => pinned.has(f.id) || needsAnswer(f));
  const filled = list.filter((f) => !needs.includes(f));
  const left = needs.filter(needsAnswer).length;
  const others = release ? release.trackPaths.filter((p) => p !== path) : [];

  const useForAll = (f: KitField) => {
    const app = () => useAppStore.getState();
    const before = others.map((p) => [p, app().workspace.songs[p]?.launchKit?.edits?.[f.id]] as const);
    others.forEach((p) => app().setKitEdit(p, f.id, f.value));
    useToast.getState().show(t.usedForAll(f.label, others.length), () => before.forEach(([p, v]) => app().setKitEdit(p, f.id, v)));
  };
  const forAll = (f: KitField) =>
    release && others.length > 0 && canShareAnswer(f) ? (
      <button onClick={() => useForAll(f)} className="mt-2 rounded text-left text-[13px] text-body underline underline-offset-2 hover:text-cream focus-visible:outline-2 focus-visible:outline-cream">
        {t.useForAll(others.length + 1, release.title)}
      </button>
    ) : null;

  return (
    <>
      {needs.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <StepHead title={t.needsYou} sub={<span className={left ? "text-warn" : "text-ok"}>{left ? t.fieldsLeft(left) : t.allAnswered}</span>} />
          <div className={`${CARD} flex flex-col gap-5 p-4`}>
            {needs.map((f) => (
              <div key={f.id}>
                <FieldRow
                  field={f}
                  onChange={(v) => {
                    if (!pinned.has(f.id)) setPinned(new Set(pinned).add(f.id));
                    setKitEdit(path, f.id, v);
                  }}
                />
                {forAll(f)}
              </div>
            ))}
          </div>
        </section>
      )}
      {filled.length > 0 && (
        <section className="flex flex-col gap-2.5">
          <StepHead title={t.filledIn} action={action} />
          <table className="w-full table-fixed border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th scope="col" className={`${TH} w-[19%]`}>
                  {t.colField}
                </th>
                <th scope="col" className={`${TH} w-[25%]`}>
                  {t.colValue}
                </th>
                <th scope="col" className={TH}>
                  {t.colSource}
                </th>
                <th className={`${TH} w-[120px]`} />
              </tr>
            </thead>
            <tbody>
              {filled.map((f) => {
                const owned = releaseOwned(f.id, release, edits);
                const isOpen = open.has(f.id) && !owned;
                return (
                  <Fragment key={f.id}>
                    <tr>
                      <th scope="row" className={`${TD} text-left font-normal text-engrave`}>
                        {f.label}
                      </th>
                      <td className={`${TD} truncate font-semibold text-cream`} title={f.value}>
                        {f.value || <span className="font-normal text-engrave">{t.none}</span>}
                      </td>
                      <td className={`${TD} text-[13px] text-engrave`}>
                        {owned && release ? (
                          <span>
                            <span className="text-cream">{t.srcRelease}</span>, {t.setOnce(release.title)}
                          </span>
                        ) : (
                          <span className="flex min-w-0 items-center gap-2">
                            <SourceBadge source={f.source} />
                            <span className="min-w-0 truncate" title={f.note}>
                              {f.note}
                            </span>
                          </span>
                        )}
                      </td>
                      <td className={TD}>
                        <span className="flex justify-end">
                        {owned && release ? (
                          <button onClick={() => openReleaseTab(release.id, "details", true)} className="rounded text-[13px] text-body underline underline-offset-2 hover:text-cream focus-visible:outline-2 focus-visible:outline-cream">
                            {t.onTheRelease}
                          </button>
                        ) : (
                          <button
                            onClick={() => setOpen((cur) => {
                              const set = new Set(cur);
                              if (!set.delete(f.id)) set.add(f.id);
                              return set;
                            })}
                            aria-label={t.editField(f.label)}
                            aria-expanded={isOpen}
                            className={`${btnSm} !px-2`}
                          >
                            <Pencil size={14} aria-hidden />
                          </button>
                        )}
                        </span>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr>
                        <td colSpan={4} className="border-b border-rule bg-panel px-4 py-3">
                          <FieldRow field={f} onChange={(v) => setKitEdit(path, f.id, v)} bare />
                          {forAll(f)}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </section>
      )}
    </>
  );
}

/** Draft copy with Gemini, then check every field. Off without a key. */
function AiPanel({ path, input, fields }: { path: string; input: KitInput; fields: KitField[] }) {
  const aiStatus = useAppStore((s) => s.aiStatus);
  const settings = useAppStore((s) => s.settings);
  const setKitAi = useAppStore((s) => s.setKitAi);
  const setKitEdit = useAppStore((s) => s.setKitEdit);
  const setView = useAppStore((s) => s.setView);
  const [running, setRunning] = useState<"draft" | "review" | null>(null);
  const [error, setError] = useState<string | null>(null);
  // "Write captions & brief" over hand-edited text asks first.
  const [overwriteArmed, setOverwriteArmed] = useState(false);

  const t = tr(T);
  if (!aiStatus?.configured) {
    return (
      <div className="flex items-center gap-3 rounded border border-dashed border-rule-strong px-4 py-3 text-sm">
        <Sparkles size={16} className="shrink-0 text-body" />
        <span className="flex-1 text-body">{t.aiOff}</span>
        <button onClick={() => setView("settings", "ai")} className={btn}>
          {t.addKey}
        </button>
      </div>
    );
  }

  const model = settings.aiModel || aiStatus.defaultModel;
  const summary = aiSummary(fields);
  // Every field already reviewed against its current value: a re-check would
  // only spend free quota for the same answer.
  const upToDate = summary.state === "checked" && summary.skipped === 0;
  const drafts = input.meta.launchKit?.ai?.drafts;
  const reviewedAt = input.meta.launchKit?.ai?.review?.atMs;
  const answeredBy = [drafts?.model, input.meta.launchKit?.ai?.review?.model];
  const backupUsed = answeredBy.find((m) => m && m !== model);

  async function run(withDraft: boolean) {
    setError(null);
    const handEdited = input.meta.launchKit?.edits?.captions !== undefined || input.meta.launchKit?.edits?.coverBrief !== undefined;
    if (withDraft && handEdited && !overwriteArmed) {
      setOverwriteArmed(true);
      return;
    }
    setOverwriteArmed(false);
    // A call can take a while: if the user switches between sample data and
    // their real songs meanwhile, the result belongs to neither.
    const startedInDemo = useAppStore.getState().demoMode;
    const stillValid = () => useAppStore.getState().demoMode === startedInDemo;
    try {
      let current = fields;
      if (withDraft) {
        setRunning("draft");
        const d = await draftCopy(input, fields, settings);
        if (!stillValid()) return;
        // d.model is the model that answered (the backup one if Gemini was busy).
        const newDrafts = { ...d, atMs: Date.now() };
        // Asking for new copy replaces hand edits of those two fields.
        setKitEdit(path, "captions", undefined);
        setKitEdit(path, "coverBrief", undefined);
        setKitAi(path, { drafts: newDrafts });
        const kit = input.meta.launchKit ?? {};
        const { captions: _c, coverBrief: _b, ...edits } = kit.edits ?? {};
        current = buildKit({ ...input, meta: { ...input.meta, launchKit: { ...kit, edits, ai: { ...kit.ai, drafts: newDrafts } } } });
      }
      setRunning("review");
      const checked = await reviewKit(input, current, settings);
      if (!stillValid()) return;
      setKitAi(path, { review: { fields: checked.review, model: checked.model, atMs: Date.now() } });
    } catch (e) {
      setError(errorText(e));
    } finally {
      setRunning(null);
    }
  }

  const line =
    summary.state === "unchecked"
      ? t.notChecked
      : summary.state === "stale"
        ? t.changedSince
        : summary.verified
          ? t.allRight
          : [summary.flagged && t.toLookAt(summary.flagged), summary.skipped && t.notCheckedN(summary.skipped)].filter(Boolean).join(" ") ||
            t.noProblems;

  return (
    <div className="flex flex-col gap-3 rounded border border-dashed border-rule-strong p-4">
      <div className="flex items-center gap-2">
        <Sparkles size={15} className="text-body" />
        <span className="font-mono text-[10.5px] uppercase tracking-[0.14em] text-engrave">
          {t.aiLayer} · {model}
        </span>
      </div>
      <div className="flex flex-wrap gap-2">
        <button onClick={() => run(true)} disabled={!!running} className={btn}>
          <Sparkles size={14} /> {running === "draft" ? t.writing : t.writeCopy}
        </button>
        <button
          onClick={() => run(false)}
          disabled={!!running || upToDate}
          title={upToDate ? t.upToDate : undefined}
          className={btn}
        >
          <Check size={14} /> {running === "review" ? t.checkingAll : summary.state === "unchecked" ? t.checkKit : upToDate ? t.checked : t.recheck}
        </button>
        {drafts && !running && (
          <button onClick={() => setKitAi(path, { drafts: undefined })} className="text-xs text-engrave hover:text-cream" title={t.backToTemplate}>
            {t.discardDrafts}
          </button>
        )}
      </div>
      {overwriteArmed && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-warn/40 bg-chassis px-3 py-2 text-xs text-cream" role="alertdialog">
          <span className="min-w-0 flex-1">{t.overwriteConfirm}</span>
          <button onClick={() => setOverwriteArmed(false)} className="text-body hover:text-cream">
            {t.cancel}
          </button>
          <button onClick={() => void run(true)} className={btnSm}>
            {t.writeAnyway}
          </button>
        </div>
      )}
      <div className={`text-xs ${summary.verified ? "text-ok" : summary.state === "checked" ? "text-warn" : "text-engrave"}`}>
        {line}
        {reviewedAt && <span className="text-engrave">{t.checkedAgo(formatRelative(reviewedAt))}</span>}
      </div>
      {running && <div className="text-[11px] text-engrave">{t.retries}</div>}
      {backupUsed && !running && <div className="text-[11px] text-engrave">{t.backup(model, backupUsed)}</div>}
      {error && <div className="text-xs text-red-300">{error}</div>}
      <div className="text-[11px] leading-relaxed text-engrave">
        {aiDisclosure(!!settings.aiIncludeNotes)}
      </div>
    </div>
  );
}

function Snippets({
  project,
  render,
  analysis,
  snippets,
  loading,
  error,
  demoMode,
  onMove,
  onLength,
}: {
  project: ProjectInfo;
  render: FileEntry | undefined;
  analysis: AudioAnalysis | null;
  snippets: Snippet[];
  loading: boolean;
  error: string | null;
  demoMode: boolean;
  onMove: (key: string, start: number | undefined) => void;
  onLength: (key: string, length: number | undefined) => void;
}) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const strip = useRef<HTMLDivElement | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const [playhead, setPlayhead] = useState<number | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  // While dragging, the snippet's live start (saved once, on release).
  const [drag, setDrag] = useState<{ key: string; offset: number; start: number; moved: boolean } | null>(null);

  useEffect(() => () => audio.current?.pause(), [render?.path]);

  const t = tr(T);
  if (!render) return <div className="py-6 text-center text-xs text-engrave">{t.renderForSnippets}</div>;
  if (loading) return <div className="py-6 text-center text-xs text-engrave">{t.listening}</div>;
  if (error || !analysis) return <div className="py-6 text-center text-xs text-red-300">{error ?? t.noAnalysis}</div>;
  if (!snippets.length) return <div className="py-6 text-center text-xs text-engrave">{t.tooShort}</div>;

  const duration = analysis.durationSec;
  const bar = project.tempoBpm ? 240 / project.tempoBpm : 1;
  const keyOf = (s: Snippet) => s.key ?? s.label;
  const active = selected ?? keyOf(snippets[0]);
  // ~240 bars across, each the max of its windows so peaks survive.
  const step = Math.max(1, Math.ceil(analysis.energy.length / 240));
  const bars = Array.from({ length: Math.ceil(analysis.energy.length / step) }, (_, i) => Math.max(...analysis.energy.slice(i * step, i * step + step)));
  const clampStart = (start: number, length: number) => Math.round(Math.min(Math.max(0, start), Math.max(0, duration - length)) * 10) / 10;
  const timeAt = (clientX: number) => {
    const r = strip.current!.getBoundingClientRect();
    return ((clientX - r.left) / r.width) * duration;
  };
  const shown = (s: Snippet) => (drag && drag.key === keyOf(s) ? { ...s, startSec: drag.start } : s);

  function play(s: Snippet) {
    const el = audio.current;
    if (!el) return;
    if (playing === keyOf(s)) {
      el.pause();
      setPlayhead(null);
      return setPlaying(null);
    }
    el.currentTime = s.startSec;
    el.ontimeupdate = () => {
      setPlayhead(el.currentTime);
      if (el.currentTime >= s.startSec + s.lengthSec) {
        el.pause();
        setPlaying(null);
        setPlayhead(null);
      }
    };
    el.play().then(() => setPlaying(keyOf(s))).catch(() => setPlaying(null));
  }

  // Drag a snippet along the waveform, or click empty space to put the
  // selected snippet there.
  function down(e: React.PointerEvent, s?: Snippet) {
    if (!strip.current) return;
    e.preventDefault();
    const t = timeAt(e.clientX);
    if (s) {
      setSelected(keyOf(s));
      setDrag({ key: keyOf(s), offset: t - s.startSec, start: s.startSec, moved: false });
    } else {
      const target = snippets.find((x) => keyOf(x) === active)!;
      const start = clampStart(t - target.lengthSec / 2, target.lengthSec);
      setDrag({ key: active, offset: t - start, start, moved: true });
    }
    strip.current.setPointerCapture(e.pointerId);
  }
  function move(e: React.PointerEvent) {
    if (!drag) return;
    const s = snippets.find((x) => keyOf(x) === drag.key)!;
    setDrag({ ...drag, start: clampStart(timeAt(e.clientX) - drag.offset, s.lengthSec), moved: true });
  }
  function up() {
    if (drag?.moved) onMove(drag.key, drag.start);
    setDrag(null);
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        ref={strip}
        className="relative h-24 w-full cursor-crosshair touch-none select-none"
        onPointerDown={(e) => down(e)}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => setDrag(null)}
        title={t.stripHelp}
      >
        <svg viewBox={`0 0 ${bars.length} 100`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-label={t.loudness}>
          {bars.map((e, i) => (
            <rect key={i} x={i + 0.15} y={100 - e * 100} width={0.7} height={e * 100} fill="rgba(255,255,255,0.22)" />
          ))}
        </svg>
        {snippets.map((raw, i) => {
          const s = shown(raw);
          const isActive = keyOf(s) === active;
          return (
            <div
              key={keyOf(s)}
              role="slider"
              aria-label={t.snippetStart(s.label)}
              aria-valuemin={0}
              aria-valuemax={Math.round(duration - s.lengthSec)}
              aria-valuenow={Math.round(s.startSec)}
              aria-valuetext={formatDuration(s.startSec)}
              tabIndex={0}
              onPointerDown={(e) => {
                e.stopPropagation();
                down(e, raw);
              }}
              onKeyDown={(e) => {
                const d = e.key === "ArrowLeft" ? -bar : e.key === "ArrowRight" ? bar : 0;
                if (d) {
                  e.preventDefault();
                  onMove(keyOf(s), clampStart(s.startSec + d, s.lengthSec));
                }
              }}
              title={t.dragToMove(s.label)}
              className={`absolute bottom-0 top-0 cursor-grab rounded-sm border-x-2 active:cursor-grabbing ${isActive ? "z-10" : ""}`}
              style={{
                left: `${(s.startSec / duration) * 100}%`,
                width: `${(s.lengthSec / duration) * 100}%`,
                background: `${SNIPPET_COLORS[i % 3]}${isActive ? "44" : "22"}`,
                borderColor: SNIPPET_COLORS[i % 3],
              }}
            >
              {isActive && (
                <span className="pointer-events-none absolute left-1 top-1 whitespace-nowrap rounded-sm bg-chassis/80 px-1 font-mono text-[10px] uppercase tracking-[0.08em] text-cream">
                  {s.label}
                </span>
              )}
            </div>
          );
        })}
        {playhead !== null && (
          <div className="pointer-events-none absolute bottom-0 top-0 z-20 w-px bg-cream" style={{ left: `${(playhead / duration) * 100}%` }} />
        )}
      </div>
      <div className="flex justify-between text-[10px] text-engrave">
        <span>0:00</span>
        <span>{formatDuration(duration)}</span>
      </div>
      <div className="flex flex-col gap-1.5">
        {snippets.map((raw, i) => {
          const s = shown(raw);
          const key = keyOf(s);
          const detected = analysis.snippets.find((d) => d.label === key);
          const moved = detected && (s.startSec !== detected.startSec || s.lengthSec !== detected.lengthSec);
          const nudge = (d: number) => onMove(key, clampStart(s.startSec + d, s.lengthSec));
          return (
            <div
              key={key}
              onClick={() => setSelected(key)}
              onFocus={() => setSelected(key)}
              className={`flex flex-wrap items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs ${key === active ? "border-rule-strong bg-raised" : "border-transparent bg-panel"}`}
            >
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: SNIPPET_COLORS[i % 3] }} />
              <button type="button" onClick={() => setSelected(key)} aria-pressed={key === active} className="w-24 rounded text-left text-cream focus-visible:outline-2 focus-visible:outline-cream">
                {s.label}
              </button>
              <TimeInput value={s.startSec} onCommit={(v) => onMove(key, clampStart(v, s.lengthSec))} />
              <span className="text-engrave">→ {formatDuration(s.startSec + s.lengthSec)}</span>
              <select
                value={s.lengthSec}
                onChange={(e) => {
                  const len = Number(e.target.value);
                  onLength(key, len === detected?.lengthSec ? undefined : len);
                  if (s.startSec + len > duration) onMove(key, clampStart(s.startSec, len));
                }}
                aria-label={t.snippetLength(s.label)}
                className="rounded border border-rule-strong bg-chassis px-1.5 py-0.5 text-cream"
              >
                {[...new Set([...SNIPPET_LENGTHS, detected?.lengthSec ?? 15])]
                  .filter((l) => l <= duration)
                  .sort((a, b) => a - b)
                  .map((l) => (
                    <option key={l} value={l}>
                      {l}s
                    </option>
                  ))}
              </select>
              <span className="min-w-0 flex-1 truncate text-[11px] text-engrave">{moved ? t.editedByYou : (s.reason ?? "")}</span>
              <button onClick={() => nudge(-bar)} title={project.tempoBpm ? t.barEarlier : t.secEarlier} className="rounded p-1 text-engrave hover:bg-rule hover:text-cream">
                <Minus size={12} />
              </button>
              <button onClick={() => nudge(bar)} title={project.tempoBpm ? t.barLater : t.secLater} className="rounded p-1 text-engrave hover:bg-rule hover:text-cream">
                <Plus size={12} />
              </button>
              {moved && (
                <button
                  onClick={() => {
                    onMove(key, undefined);
                    onLength(key, undefined);
                  }}
                  title={t.backToDetected}
                  className="rounded p-1 text-engrave hover:bg-rule hover:text-cream"
                >
                  <RotateCcw size={12} />
                </button>
              )}
              <button
                onClick={() => play(s)}
                disabled={demoMode}
                title={demoMode ? t.noAudioDemo : t.playSnippet}
                className="flex items-center gap-1 rounded bg-rule px-2 py-1 text-cream hover:bg-rule-strong disabled:opacity-40"
              >
                {playing === key ? <Pause size={12} /> : <Play size={12} />}
              </button>
            </div>
          );
        })}
      </div>
      {!demoMode && <audio ref={audio} src={api.audioSrc(render.path)} preload="none" />}
    </div>
  );
}

/** Which render is the master. "Auto" = the newest lossless one (kitState.ts). */
function MasterPicker({ renders, value, current, onChange }: { renders: FileEntry[]; value: string | undefined; current: FileEntry | undefined; onChange: (path: string | undefined) => void }) {
  const t = tr(T);
  const name = (p: string) => p.split(/[\\/]/).pop() ?? p;
  const picked = value && renders.some((r) => r.path === value) ? value : "";
  return (
    <div className="flex flex-wrap items-center gap-3 text-[13px]" title={t.masterHint}>
      <span className="font-medium text-body">{t.masterLabel}</span>
      <select
        value={picked}
        onChange={(e) => onChange(e.target.value || undefined)}
        aria-label={t.masterLabel}
        className="min-w-0 flex-1 truncate rounded border border-rule-strong bg-chassis px-1.5 py-1 text-cream"
      >
        <option value="">{`${current ? name(current.path) : ""} (${t.masterAuto})`}</option>
        {[...renders]
          .sort((a, b) => b.modifiedAtMs - a.modifiedAtMs)
          .map((r) => (
            <option key={r.path} value={r.path}>
              {`${name(r.path)} · ${formatRelative(r.modifiedAtMs)}${isLossless(r.path) ? "" : ` · ${t.lossy}`}`}
            </option>
          ))}
      </select>
    </div>
  );
}

/** The optional pre-save link: https only, saved when leaving the field. */
function PreSaveInput({ value, onChange }: { value: string; onChange: (url: string) => void }) {
  const t = tr(T);
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? value;
  const valid = !shown.trim() || /^https:\/\/[^\s]+$/i.test(shown.trim());
  const commit = () => {
    if (text === null) return;
    if (valid) onChange(text.trim());
    setText(null);
  };
  return (
    <label className="flex flex-col gap-1.5 text-[13px]">
      <span className="flex items-center gap-2">
        <span className="font-medium text-body">{t.preSave}</span>
        <span className="min-w-0 flex-1 truncate text-[11px] text-engrave">{valid ? t.preSaveHint : t.preSaveInvalid}</span>
      </span>
      <input
        value={shown}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") setText(null);
        }}
        placeholder="https://"
        className={`rounded border bg-chassis px-2 py-1 text-cream focus:outline-none ${valid ? "border-rule-strong focus:border-cream" : "border-warn"}`}
      />
    </label>
  );
}

/** m:ss(.s) start time you can type; commits on Enter or when leaving the field. */
function TimeInput({ value, onCommit }: { value: number; onCommit: (seconds: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text === null) return;
    const m = text.trim().match(/^(?:(\d+):)?(\d+(?:\.\d+)?)$/);
    if (m) onCommit((m[1] ? Number(m[1]) * 60 : 0) + Number(m[2]));
    setText(null);
  };
  return (
    <input
      value={text ?? formatDuration(value)}
      onChange={(e) => setText(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") setText(null);
      }}
      onClick={(e) => e.stopPropagation()}
      aria-label={tr(T).startTime}
      className="w-14 rounded border border-rule-strong bg-chassis px-1.5 py-0.5 font-mono tabular-nums text-cream focus:border-cream focus:outline-none"
    />
  );
}


const T_EXPORTED = dict(
  { title: "Kit exported", inOrder: "In order", sameText: "The same text is in README.md, in the kit folder.", showFolder: "Show folder", gotIt: "Got it" },
  { title: "Kit exporté", inOrder: "Dans l'ordre", sameText: "Le même texte est dans README.md, dans le dossier du kit.", showFolder: "Ouvrir le dossier", gotIt: "Compris" },
);

/** After an export: what's in the kit and what to do with it (same text as README.md). */
function KitExportedDialog({ guide, lang, dir, onClose }: { guide: KitGuide; lang: KitLang; dir: string; onClose: () => void }) {
  // In the kit's language, like the guide it shows.
  const t = T_EXPORTED[lang];
  // Modal traps the focus, answers Escape and hands the focus back on close.
  return (
    <Modal title={t.title} onClose={onClose} width="max-w-2xl">
      <p className="text-sm text-body">{guide.intro}</p>
      <div className="mt-4 text-sm">
        <ul className="flex flex-col gap-2.5">
          {guide.items.map((i) => (
            <li key={i.file}>
              <span className="font-mono text-xs text-cream">{i.file}</span>
              <div className="text-body">
                {i.what} <span className="text-engrave">{i.todo}</span>
              </div>
            </li>
          ))}
        </ul>
        <h3 className="mt-5 text-xs font-semibold uppercase tracking-wider text-engrave">{t.inOrder}</h3>
        <ol className="mt-2 list-decimal pl-5 text-body">
          {guide.steps.map((s) => (
            <li key={s} className="py-0.5">
              {s}
            </li>
          ))}
        </ol>
        <p className="mt-4 text-xs text-engrave">{t.sameText}</p>
      </div>
      <div className="mt-5 flex justify-end gap-2 border-t border-rule pt-3">
        <button onClick={() => void api.revealInFileManager(dir)} className={btn}>
          <FolderOpen size={14} /> {t.showFolder}
        </button>
        <button onClick={onClose} className={btnPrimary}>
          {t.gotIt}
        </button>
      </div>
    </Modal>
  );
}

/** This kit's caption language; changing it rewrites the template captions
 * (AI drafts are flagged for a rewrite). */
function CaptionLanguage({ value, own, onChange }: { value: KitLang; own: boolean; onChange: (lang: KitLang) => void }) {
  const t = tr(T);
  return (
    <div className="flex flex-wrap items-center gap-2 text-[13px] text-engrave" role="group" aria-label={t.captionLanguage}>
      <span>{t.captionsIn}</span>
      {(["fr", "en"] as const).map((l) => (
        <button
          key={l}
          onClick={() => onChange(l)}
          aria-pressed={value === l}
          className={`rounded-[3px] px-3 py-1.5 text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream ${value === l ? "bg-cream text-chassis" : "bg-well text-body hover:text-cream"}`}
        >
          {l === "fr" ? "Français" : "English"}
        </button>
      ))}
      <span>{own ? t.forThisKit : t.fromSettings}</span>
    </div>
  );
}
