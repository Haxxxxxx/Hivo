import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { UPDATES_ENABLED } from "../lib/updater";
import { updateErrorKind } from "../lib/updaterErrors";
import { FolderPlus, Trash2, Wand2, FileSearch, PlayCircle } from "lucide-react";
import { useAppStore } from "../store/useAppStore";
import * as api from "../lib/tauri";
import { CrewPanel } from "./CrewPanel";
import { PhoneSyncSettings } from "./PhoneSyncSettings";
import { DetectedFolders } from "./DetectedFolders";
import { canRenderInApp } from "../lib/daws";
import { aiDisclosure } from "../lib/ai";
import { converterTemplateFor } from "../lib/converters";
import type { CaptionLang, PluginFolder, RenderFormat, SpotifyStatus, YoutubeStatus } from "../types";
import { dict, tr } from "../i18n";
import { Checkbox, ConfirmButton, PageHeader, StatusDot, btn, btnPrimary, btnSm, input } from "../ui";
import { SETTINGS_PAGES, settingsPageOf, type SettingsPageId } from "../lib/settingsPages";
import { errorText, errorTextOr } from "../lib/errors";

// A stable empty list: a fresh [] in a store selector re-renders forever.
const NO_FOLDERS: string[] = [];

// Unlinking a folder is the one destructive thing on this screen, and the
// Library already asks before doing it (`LibraryView`'s `ConfirmButton`).
// Settings did it on a single click of an unlabelled bin icon — the same
// action, two different safety standards, one click apart.
const C = dict({ unlink: "Unlink it" }, { unlink: "D\u00e9lier" });

/** The six pages: their name in the list, what the list says under it, and
 * the line under the page's title. */
const P = dict(
  {
    general: "General",
    generalSub: "Language, updates",
    generalIntro: "Language and app updates. Changes here apply at once.",
    folders: "Folders",
    foldersSub: "Projects, samples, plugins, beats",
    foldersIntro: "Where Hivo looks on this computer. Nothing is added until you add it.",
    integrations: "Integrations",
    integrationsSub: "AI drafts, shorts, cover art, search",
    integrationsIntro: "All optional and free. Hivo works without them, and keys never leave this computer.",
    phone: "Phone",
    phoneSub: "Pairing and sync",
    phoneIntro: "Your phone talks to this computer over your Wi-Fi. Nothing goes through a server.",
    crew: "Crew",
    crewSub: "Sign-in and sharing",
    crewIntro: "Share a board with your crew. Only song details are shared, never audio or files.",
    exportPage: "Export",
    exportSub: "FL Studio, format, test render",
    exportIntro: "Rendering mixdowns from FL Studio.",
  },
  {
    general: "Général",
    generalSub: "Langue, mises à jour",
    generalIntro: "Langue et mises à jour de l'appli. Les changements s'appliquent tout de suite.",
    folders: "Dossiers",
    foldersSub: "Projets, samples, plugins, beats",
    foldersIntro: "Où Hivo regarde sur cet ordinateur. Rien n'est ajouté tant que tu ne l'ajoutes pas.",
    integrations: "Intégrations",
    integrationsSub: "Brouillons IA, shorts, cover, recherche",
    integrationsIntro: "Tout est optionnel et gratuit. Hivo marche sans, et les clés ne quittent jamais cet ordinateur.",
    phone: "Téléphone",
    phoneSub: "Appairage et synchro",
    phoneIntro: "Ton téléphone parle à cet ordinateur par ton Wi-Fi. Rien ne passe par un serveur.",
    crew: "Crew",
    crewSub: "Connexion et partage",
    crewIntro: "Partage un tableau avec ton crew. Seules les infos des sons sont partagées, jamais l'audio ni les fichiers.",
    exportPage: "Export",
    exportSub: "FL Studio, format, rendu de test",
    exportIntro: "Le rendu des mixdowns depuis FL Studio.",
  },
);

const T = dict(
  {
    title: "Settings",
    flNotFound: "FL Studio wasn't found in its usual install folders. Pick it with Browse.",
    notConnected: "Not connected right now (unplugged drive, or the folder was moved or renamed)",
    notConnectedShort: "Not connected",
    needPaths: "Set both the FL Studio path and output folder first.",
    needFlp: "The test render needs an FL Studio project (.flp). None was found in your linked folders.",
    renderFailed: "Render failed",
    sampleData: "Sample data",
    sampleDataHint: "Preview the dashboard and library filled with generated projects — no real folder needed.",
    exitSample: "Exit sample data",
    loadSample: "Load sample data",
    projectFolders: "Project folders",
    projectFoldersHint:
      "Hivo scans these folders (recursively) for projects from FL Studio, Ableton Live, REAPER, Studio One, Pro Tools, Cubase and Bitwig.",
    needsRestart:
      "Restart Hivo for these folders to work again — they were unlinked earlier and stay unreadable until then:",
    removeFolder: (folder: string) => `Stop watching ${folder}`,
    addFolder: "Add project folder",
    detectTitle: "Auto-detect DAWs",
    detectHint:
      "Each DAW's default projects folder found on this computer (FL Studio, Studio One, REAPER, Ableton Live, Cubase, Bitwig, Pro Tools). Nothing is added until you click Link.",
    flExe: "FL Studio executable",
    flExeHint: "Used to run FL Studio's command-line renderer for batch export.",
    notSet: "Not set",
    detecting: "Detecting...",
    autoDetect: "Auto-detect",
    browse: "Browse",
    export: "Export",
    exportHint: "Where rendered mixdowns go, and in what format.",
    testRender: "Test render",
    testRenderHint:
      "FL Studio's command-line renderer is a community-verified, lightly documented feature. Run one test render on a real project before trusting a big batch export.",
    macOnly:
      "On a Mac, FL Studio opens its window while it renders (it may show its start screen: leave it, don't pick a project) and quits by itself when the file is written (a few minutes for a long song). Quit FL Studio before starting. If it stays open without rendering, quit it: the render gives up after 15 minutes.",
    rendering: "Rendering...",
    renderRecent: "Render most recent project",
    demoDisabled: "Disabled while viewing sample data — link a real folder first.",
    success: (path: string) => `Success — output saved to ${path}`,
    shortsIntro: "The Launch Kit renders 9:16 shorts with ffmpeg, free and on this computer. Install it once:",
    or: "or",
    lookingFfmpeg: "Looking for ffmpeg…",
    found: (path: string, encoder: string) => `Found: ${path} (${encoder})`,
    ffmpegMissing: "Not found. Install it, then restart the app, or pick it below.",
    foundUnconfirmed: (path: string) => `Found ${path}. Hivo only runs an ffmpeg you confirmed: use this one if it's the one you installed.`,
    useFound: "Use this ffmpeg",
    foundAuto: "Found automatically",
    auto: "Auto",
    keySaved: "Key saved on this computer.",
    keyRemoved: "Key removed.",
    aiOff: "Off: no key yet",
    aiEnv: "On: using GEMINI_API_KEY from the environment",
    aiSaved: "On: key saved on this computer",
    aiTitle: "AI (Launch Kit drafts and checks)",
    aiIntro: "Uses Google Gemini on its free tier. Get a free key at",
    aiIntroEnd: ". Everything works without it; the AI only adds drafts and a second opinion.",
    newKey: "Paste a new key to replace it",
    pasteKey: "Paste your Gemini API key",
    save: "Save",
    remove: "Remove",
    model: "Model",
    captionLang: "Caption language (each Launch Kit can change it)",
    includeNotes: "Include notes when checking a kit",
    includeNotesHint: "Off: your notes stay on this computer. Drafts never use them.",
    keyStays: "The key stays on this computer (its own file in the app config folder, not settings.json) and is never shown again.",
    cfRemoved: "Cloudflare credentials removed.",
    cfSaved: "Saved on this computer.",
    cfOff: "Off: no Cloudflare credentials yet",
    cfEnv: "On: using CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN from the environment",
    cfOn: "On: credentials saved on this computer",
    coverTitle: "Cover art (Cloudflare Workers AI, free)",
    coverIntro:
      "Paints cover concepts from the Launch Kit brief with FLUX.1 [schnell]. Cloudflare's free allowance (10,000 neurons a day) is about 170 images a day, no card needed. On the",
    coverLink: "Workers AI page of the Cloudflare dashboard",
    coverPick: ", pick",
    coverCopy: ", copy the",
    coverThen: ", then",
    coverTokenNote: " (a custom token needs Workers AI Read and Edit).",
    accountId: "Account ID (32 characters)",
    accountIdLabel: "Cloudflare account ID",
    tokenLabel: "Cloudflare API token",
    newToken: "Paste a new token to replace it",
    apiToken: "API token",
    coverPrivacy:
      "Both stay on this computer (their own owner-only file in the app config folder, not settings.json) and are never shown again. Only the image prompt is sent to Cloudflare. It's built from the cover brief's concept, imagery, palette, tags and any free text you write in it, with the song title, artist names and the Notes line taken out. No audio, no file paths.",
  },
  {
    title: "Réglages",
    flNotFound: "FL Studio n'a pas été trouvé dans ses dossiers d'installation habituels. Choisis-le avec Parcourir.",
    notConnected: "Pas connecté en ce moment (disque débranché, ou dossier déplacé ou renommé)",
    notConnectedShort: "Pas connecté",
    needPaths: "Indique d'abord le chemin de FL Studio et le dossier d'export.",
    needFlp: "Le rendu test a besoin d'un projet FL Studio (.flp). Aucun trouvé dans tes dossiers reliés.",
    renderFailed: "Échec du rendu",
    sampleData: "Données d'exemple",
    sampleDataHint: "Vois le tableau de bord et la bibliothèque remplis de projets générés — pas besoin de vrai dossier.",
    exitSample: "Quitter les données d'exemple",
    loadSample: "Charger les données d'exemple",
    projectFolders: "Dossiers de projets",
    projectFoldersHint:
      "Hivo fouille ces dossiers (et leurs sous-dossiers) pour trouver les projets FL Studio, Ableton Live, REAPER, Studio One, Pro Tools, Cubase et Bitwig.",
    needsRestart:
      "Relance Hivo pour que ces dossiers refonctionnent\u202f: ils ont été retirés plus tôt et restent illisibles jusque-là\u202f:",
    removeFolder: (folder: string) => `Ne plus suivre ${folder}`,
    addFolder: "Ajouter un dossier de projets",
    detectTitle: "Détecter les DAW",
    detectHint:
      "Le dossier de projets par défaut de chaque DAW trouvé sur cet ordi (FL Studio, Studio One, REAPER, Ableton Live, Cubase, Bitwig, Pro Tools). Rien n'est ajouté tant que tu ne cliques pas sur Relier.",
    flExe: "Exécutable FL Studio",
    flExeHint: "Sert à lancer le rendu en ligne de commande de FL Studio pour l'export groupé.",
    notSet: "Non défini",
    detecting: "Détection...",
    autoDetect: "Détecter",
    browse: "Parcourir",
    export: "Export",
    exportHint: "Où vont les mixdowns rendus, et dans quel format.",
    testRender: "Rendu test",
    testRenderHint:
      "Le rendu en ligne de commande de FL Studio est une fonction validée par la communauté mais peu documentée. Fais un rendu test sur un vrai projet avant de te fier à un gros export groupé.",
    macOnly:
      "Sur Mac, FL Studio ouvre sa fenêtre pendant le rendu (il peut afficher son écran d'accueil : laisse-le, ne choisis pas de projet) et se ferme tout seul quand le fichier est écrit (quelques minutes pour un long morceau). Quitte FL Studio avant de lancer. S'il reste ouvert sans faire le rendu, quitte-le : le rendu abandonne au bout de 15 minutes.",
    rendering: "Rendu en cours...",
    renderRecent: "Faire le rendu du projet le plus récent",
    demoDisabled: "Désactivé avec les données d'exemple — relie d'abord un vrai dossier.",
    success: (path: string) => `C'est bon — fichier enregistré dans ${path}`,
    shortsIntro: "Le Launch Kit fait les shorts 9:16 avec ffmpeg, gratuit et sur cet ordi. Installe-le une fois :",
    or: "ou",
    lookingFfmpeg: "Recherche de ffmpeg…",
    found: (path: string, encoder: string) => `Trouvé : ${path} (${encoder})`,
    ffmpegMissing: "Introuvable. Installe-le puis relance l'appli, ou choisis-le ci-dessous.",
    foundUnconfirmed: (path: string) => `Trouvé : ${path}. Hivo ne lance qu'un ffmpeg que tu as confirmé : prends celui-ci si c'est bien celui que tu as installé.`,
    useFound: "Utiliser ce ffmpeg",
    foundAuto: "Trouvé automatiquement",
    auto: "Auto",
    keySaved: "Clé enregistrée sur cet ordi.",
    keyRemoved: "Clé supprimée.",
    aiOff: "Désactivée : pas encore de clé",
    aiEnv: "Activée : utilise GEMINI_API_KEY de l'environnement",
    aiSaved: "Activée : clé enregistrée sur cet ordi",
    aiTitle: "IA (brouillons et vérifs du Launch Kit)",
    aiIntro: "Utilise Google Gemini en version gratuite. Récupère une clé gratuite sur",
    aiIntroEnd: ". Tout marche sans ; l'IA ajoute juste des brouillons et un deuxième avis.",
    newKey: "Colle une nouvelle clé pour la remplacer",
    pasteKey: "Colle ta clé API Gemini",
    save: "Enregistrer",
    remove: "Supprimer",
    model: "Modèle",
    captionLang: "Langue des textes (chaque Launch Kit peut la changer)",
    includeNotes: "Inclure les notes quand l'IA vérifie un kit",
    includeNotesHint: "Désactivé : tes notes restent sur cet ordi. Les brouillons ne les utilisent jamais.",
    keyStays:
      "La clé reste sur cet ordi (dans son propre fichier du dossier de config de l'appli, pas dans settings.json) et ne s'affiche plus jamais.",
    cfRemoved: "Identifiants Cloudflare supprimés.",
    cfSaved: "Enregistré sur cet ordi.",
    cfOff: "Désactivé : pas encore d'identifiants Cloudflare",
    cfEnv: "Activé : utilise CLOUDFLARE_ACCOUNT_ID et CLOUDFLARE_API_TOKEN de l'environnement",
    cfOn: "Activé : identifiants enregistrés sur cet ordi",
    coverTitle: "Cover (Cloudflare Workers AI, gratuit)",
    coverIntro:
      "Peint des idées de cover à partir du brief du Launch Kit avec FLUX.1 [schnell]. Le quota gratuit de Cloudflare (10 000 neurons par jour) donne environ 170 images par jour, sans carte bancaire. Sur la",
    coverLink: "page Workers AI du tableau de bord Cloudflare",
    coverPick: ", choisis",
    coverCopy: ", copie le champ",
    coverThen: ", puis",
    coverTokenNote: " (un token personnalisé doit avoir Workers AI Read et Edit).",
    accountId: "Account ID (32 caractères)",
    accountIdLabel: "ID de compte Cloudflare",
    tokenLabel: "Token API Cloudflare",
    newToken: "Colle un nouveau token pour le remplacer",
    apiToken: "Token API",
    coverPrivacy:
      "Les deux restent sur cet ordi (dans leur propre fichier, réservé à ton compte, du dossier de config de l'appli, pas dans settings.json) et ne s'affichent plus jamais. Seul le prompt de l'image est envoyé à Cloudflare. Il est construit à partir du concept, de l'imagerie, de la palette, des tags du brief de cover et de tout texte libre que tu y écris, sans le titre du son, les noms d'artistes ni la ligne Notes. Pas d'audio, pas de chemins de fichiers.",
  },
);

const IS_MAC = navigator.userAgent.includes("Mac");

const FORMATS: { id: RenderFormat; label: string }[] = [
  { id: "wav", label: "WAV" },
  { id: "mp3", label: "MP3" },
  { id: "ogg", label: "OGG" },
];

export function SettingsView() {
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const addWatchedFolder = useAppStore((s) => s.addWatchedFolder);
  const removeWatchedFolder = useAppStore((s) => s.removeWatchedFolder);
  const projects = useAppStore((s) => s.projects);
  const demoMode = useAppStore((s) => s.demoMode);
  const loadDemoData = useAppStore((s) => s.loadDemoData);
  const exitDemoMode = useAppStore((s) => s.exitDemoMode);
  const startRender = useAppStore((s) => s.startRender);
  const detectFlStudio = useAppStore((s) => s.detectFlStudio);
  const pickFlStudio = useAppStore((s) => s.pickFlStudio);
  const pickOutputFolder = useAppStore((s) => s.pickOutputFolder);
  const section = useAppStore((s) => s.settingsSection);
  const clearSettingsSection = useAppStore((s) => s.clearSettingsSection);
  const [detecting, setDetecting] = useState(false);
  const [folderError, setFolderError] = useState<string | null>(null);
  // Each picker's error shows under its own control.
  const [flError, setFlError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const unreachable = useUnreachableFolders(settings.watchedFolders, settings.outputFolder);
  const needsRestart = useFoldersNeedingRestart(settings.watchedFolders.join("\n"));
  const [testState, setTestState] = useState<
    { status: "idle" } | { status: "running" } | { status: "done"; path: string } | { status: "error"; message: string }
  >({ status: "idle" });
  const t = tr(T);
  const p = tr(P);

  // Which page is open: this screen's own business, never saved.
  const [page, setPage] = useState<SettingsPageId>(() => settingsPageOf(section));

  // Sent here for one block (setView("settings", id)): open its page, then
  // scroll to it once it is on screen.
  useEffect(() => {
    if (!section) return;
    const target = section;
    setPage(settingsPageOf(target));
    // Not cancelled on cleanup: clearing the section re-runs this effect.
    window.setTimeout(() => {
      const el = document.getElementById(target);
      if (!el) return;
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
      el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    }, 60);
    clearSettingsSection();
  }, [section, clearSettingsSection]);

  async function handleAddFolder() {
    setFolderError(null);
    await addWatchedFolder().catch((e) => setFolderError(errorText(e)));
  }

  async function handleRemoveFolder(folder: string) {
    setFolderError(null);
    await removeWatchedFolder(folder).catch((e) => setFolderError(errorText(e)));
  }

  async function handleDetect() {
    setDetecting(true);
    setFlError(null);
    try {
      if (!(await detectFlStudio())) setFlError(tr(T).flNotFound);
    } catch (e) {
      setFlError(errorText(e));
    } finally {
      setDetecting(false);
    }
  }

  // Pickers run in Rust, which checks the choice (FL Studio must be FL
  // Studio) before saving it.
  async function handleBrowseExecutable() {
    setFlError(null);
    await pickFlStudio().catch((e) => setFlError(errorText(e)));
  }

  async function handleBrowseOutput() {
    setExportError(null);
    await pickOutputFolder().catch((e) => setExportError(errorText(e)));
  }

  async function handleTestRender() {
    if (!settings.flStudioPath || !settings.outputFolder) {
      setTestState({
        status: "error",
        message: tr(T).needPaths,
      });
      return;
    }
    // The test drives FL Studio, so it needs an FL project, whatever else is linked.
    const sample = projects.find((p) => !p.isTemplate && canRenderInApp(p));
    if (!sample) {
      setTestState({
        status: "error",
        message: tr(T).needFlp,
      });
      return;
    }
    setTestState({ status: "running" });
    try {
      // Through the store, so the render panel and the "already rendering"
      // guard see it like any other export.
      await startRender([sample.path]);
      const job = useAppStore.getState().renderJobs.get(sample.path);
      if (job?.status === "done" && job.outputPath) {
        setTestState({ status: "done", path: job.outputPath });
      } else {
        setTestState({ status: "error", message: job?.message ?? tr(T).renderFailed });
      }
    } catch (e) {
      setTestState({ status: "error", message: errorText(e) });
    }
  }

  const pageName: Record<SettingsPageId, string> = { general: p.general, folders: p.folders, integrations: p.integrations, phone: p.phone, crew: p.crew, export: p.exportPage };
  const pageSub: Record<SettingsPageId, string> = { general: p.generalSub, folders: p.foldersSub, integrations: p.integrationsSub, phone: p.phoneSub, crew: p.crewSub, export: p.exportSub };
  const pageIntro: Record<SettingsPageId, string> = { general: p.generalIntro, folders: p.foldersIntro, integrations: p.integrationsIntro, phone: p.phoneIntro, crew: p.crewIntro, export: p.exportIntro };

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-6 overflow-y-auto pb-8 pl-6 pr-12 pt-8">
      <PageHeader title={t.title} />
      <div className="grid shrink-0 grid-cols-[240px_minmax(0,1fr)] items-start gap-x-8">
        <nav aria-label={t.title} className="sticky top-0 flex flex-col gap-0.5">
          {SETTINGS_PAGES.map((id) => (
            <button
              key={id}
              onClick={() => setPage(id)}
              aria-current={id === page ? "page" : undefined}
              className={`flex flex-col rounded px-2.5 py-2 text-left focus-visible:outline-2 focus-visible:outline-cream ${id === page ? "bg-raised" : "hover:bg-row-hover"}`}
            >
              <span className={`text-sm font-semibold ${id === page ? "text-cream" : "text-body"}`}>{pageName[id]}</span>
              <span className="text-[13px] leading-[18px] text-engrave">{pageSub[id]}</span>
            </button>
          ))}
        </nav>

        <div className="flex min-w-0 max-w-[760px] flex-col gap-4">
          <div>
            <h2 className="font-display text-[26px] font-semibold uppercase leading-[30px] tracking-[0.01em] text-cream">{pageName[page]}</h2>
            <p className="mt-1 text-sm text-body">{pageIntro[page]}</p>
          </div>

          {page === "general" && (
            <div className={CARDS}>
              {/* Both languages on purpose: findable whichever one is showing. */}
            <section className="flex items-center justify-between gap-4">
              <div>
                <h3 className="font-semibold text-cream">Language · Langue</h3>
                <p className="mt-0.5 text-[13px] leading-[18px] text-engrave">The whole app, in English or French · Toute l'appli, en français ou en anglais</p>
              </div>
              <select
                value={settings.uiLanguage ?? "system"}
                onChange={(e) => updateSettings({ uiLanguage: e.target.value as "system" | "fr" | "en" })}
                aria-label="Language · Langue"
                className={`${input} !w-auto`}
              >
                <option value="system">System · Système</option>
                <option value="fr">Français</option>
                <option value="en">English</option>
              </select>
            </section>

              <UpdatesSection />

            <section id="sample-data" className="flex items-center justify-between gap-4">
              <div>
                <h3 className="font-semibold text-cream">{t.sampleData}</h3>
                <p className="mt-0.5 text-[13px] leading-[18px] text-engrave">{t.sampleDataHint}</p>
              </div>
              <button
                onClick={demoMode ? exitDemoMode : loadDemoData}
                className={`shrink-0 ${btn}`}
              >
                {demoMode ? t.exitSample : t.loadSample}
              </button>
            </section>
            </div>
          )}

          {page === "folders" && (
            <div className={CARDS}>
            <section id="folders">
              <h3 className="font-semibold text-cream">{t.projectFolders}</h3>
              <p className="mt-0.5 text-[13px] leading-[18px] text-engrave">{t.projectFoldersHint}</p>
              <div className="mt-3 flex flex-col gap-2">
                {settings.watchedFolders.map((folder) => (
                  <div
                    key={folder}
                    className="flex items-center justify-between gap-2 rounded border border-rule bg-raised px-3 py-2 text-sm text-body"
                  >
                    <FolderName folder={folder} unreachable={unreachable.has(folder)} />
                    <ConfirmButton
                      label={
                        <>
                          <Trash2 size={14} />
                          <span className="sr-only">{t.removeFolder(folder)}</span>
                        </>
                      }
                      confirmLabel={tr(C).unlink}
                      onConfirm={() => void handleRemoveFolder(folder)}
                      className="shrink-0 rounded p-1 text-engrave hover:bg-rule hover:text-missing"
                    />
                  </div>
                ))}
                <button
                  onClick={handleAddFolder}
                  className={`${btnSm} self-start`}
                >
                  <FolderPlus size={15} />
                  {t.addFolder}
                </button>
              </div>
              {folderError && <div className="mt-2 text-xs text-missing">{folderError}</div>}
              {needsRestart.length > 0 && (
                <div className="mt-2 text-xs text-missing">
                  {t.needsRestart}
                  <ul className="mt-1 list-disc pl-4">
                    {needsRestart.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

              <SampleFoldersSection />

              <PluginFoldersSection />

              <BeatFoldersSection />

            <section id="detect">
              <h3 className="font-semibold text-cream">{t.detectTitle}</h3>
              <p className="mt-0.5 text-[13px] leading-[18px] text-engrave">{t.detectHint}</p>
              <div className="mt-3">
                <DetectedFolders />
              </div>
            </section>
            </div>
          )}

          {page === "integrations" && (
            <div className={CARDS}>
              <AiSettings />

              <ShortsSettings />

              <CoverSettings />

              <YoutubeSettings />

              <SpotifySettings />

              <DiggerSettings />
            </div>
          )}

          {page === "phone" && (
            <div className={CARDS}>
              <PhoneSyncSettings />
            </div>
          )}

          {page === "crew" && (
            <div id="crew" className={CARDS}>
              <CrewPanel />
            </div>
          )}

          {page === "export" && (
            <div className={CARDS}>
            <section id="fl">
              <h3 className="font-semibold text-cream">{t.flExe}</h3>
              <p className="mt-0.5 text-[13px] leading-[18px] text-engrave">{t.flExeHint}</p>
              <div className="mt-3 flex items-center gap-2">
                <input
                  readOnly
                  value={settings.flStudioPath ?? ""}
                  placeholder={t.notSet}
                  className={`${input} h-10 min-w-0 flex-1 truncate !py-0`}
                />
                <button
                  onClick={handleDetect}
                  disabled={detecting}
                  className={btn}
                >
                  <Wand2 size={14} />
                  {detecting ? t.detecting : t.autoDetect}
                </button>
                <button
                  onClick={handleBrowseExecutable}
                  className={btn}
                >
                  <FileSearch size={14} />
                  {t.browse}
                </button>
              </div>
              {flError && <div className="mt-2 text-xs text-missing">{flError}</div>}
            </section>

            <section id="export">
              <h3 className="font-semibold text-cream">{t.export}</h3>
              <p className="mt-0.5 text-[13px] leading-[18px] text-engrave">{t.exportHint}</p>
              <div className="mt-3 flex items-center gap-2">
                <input
                  readOnly
                  value={settings.outputFolder ?? ""}
                  placeholder={t.notSet}
                  className={`${input} h-10 min-w-0 flex-1 truncate !py-0`}
                />
                <button
                  onClick={handleBrowseOutput}
                  className={btn}
                >
                  <FileSearch size={14} />
                  {t.browse}
                </button>
              </div>
              {settings.outputFolder && unreachable.has(settings.outputFolder) && (
                <div className="mt-2 flex items-center gap-1.5 text-xs text-warn">
                  <StatusDot color="var(--color-warn)" size={6} />
                  {t.notConnected}
                </div>
              )}
              {exportError && <div className="mt-2 text-xs text-missing">{exportError}</div>}

              <div className="mt-3 inline-flex gap-0.5 rounded bg-well p-0.5 shadow-well" role="group" aria-label={t.export}>
                {FORMATS.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => updateSettings({ renderFormat: f.id })}
                    aria-pressed={settings.renderFormat === f.id}
                    className={`rounded-[3px] px-3.5 py-1.5 text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream ${settings.renderFormat === f.id ? "bg-cream text-chassis" : "text-body hover:text-cream"}`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </section>

            <section id="test-render">
              <h3 className="font-semibold text-cream">{t.testRender}</h3>
              <p className="mt-0.5 text-[13px] leading-[18px] text-engrave">{t.testRenderHint}</p>
              {IS_MAC && <p className="mt-2 flex items-start gap-2 text-xs leading-[18px] text-body"><span className="mt-1.5 shrink-0"><StatusDot color="var(--color-warn)" size={6} glow={false} /></span>{t.macOnly}</p>}
              <button
                onClick={handleTestRender}
                disabled={testState.status === "running" || demoMode}
                className={`mt-3 ${btn}`}
              >
                <PlayCircle size={15} />
                {testState.status === "running" ? t.rendering : t.renderRecent}
              </button>
              {demoMode && <div className="mt-2 text-xs text-engrave">{t.demoDisabled}</div>}
              {testState.status === "done" && <div className="mt-2 text-xs text-ok">{t.success(testState.path)}</div>}
              {testState.status === "error" && (
                <div className="mt-2 text-xs text-red-300">{testState.message}</div>
              )}
            </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Each setting of a page is a plate. */
const CARDS = "flex flex-col gap-3 [&>section]:rounded [&>section]:border [&>section]:border-rule [&>section]:bg-panel [&>section]:px-5 [&>section]:py-4 [&>section]:shadow-plate";

/** ffmpeg for the Launch Kit's 9:16 shorts: found automatically, or set here. */
function ShortsSettings() {
  const settings = useAppStore((s) => s.settings);
  const pickFfmpeg = useAppStore((s) => s.pickFfmpeg);
  const useDetectedFfmpeg = useAppStore((s) => s.useDetectedFfmpeg);
  const clearPathSetting = useAppStore((s) => s.clearPathSetting);
  const [status, setStatus] = useState<api.ShortsStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api.shortsStatus().then((s) => live && setStatus(s)).catch(() => {});
    return () => {
      live = false;
    };
  }, [settings.ffmpegPath]);

  async function browse() {
    setError(null);
    await pickFfmpeg().catch((e) => setError(errorText(e)));
  }
  async function confirmFound(found: string) {
    setError(null);
    await useDetectedFfmpeg(found).catch((e) => setError(errorText(e)));
  }
  const t = tr(T);

  return (
    <section id="ffmpeg">
      <h3 className="font-semibold text-cream">Shorts (ffmpeg)</h3>
      <p className="mt-0.5 text-[13px] leading-[18px] text-engrave">
        {t.shortsIntro}{" "}
        <code className="rounded bg-rule px-1">brew install ffmpeg</code> (Mac) {t.or}{" "}
        <code className="rounded bg-rule px-1">winget install Gyan.FFmpeg</code> (Windows).
      </p>
      <div className={`mt-3 text-xs ${status?.encoder ? "text-ok" : "text-engrave"}`}>
        {!status
          ? t.lookingFfmpeg
          : status.encoder
            ? t.found(status.path ?? "", status.encoder)
            : errorTextOr(status.error) ?? (status.found ? t.foundUnconfirmed(status.found) : t.ffmpegMissing)}
      </div>
      {status && !status.path && status.found && (
        <button onClick={() => void confirmFound(status.found!)} className={`mt-2 ${btn}`}>
          {t.useFound}
        </button>
      )}
      <div className="mt-2 flex items-center gap-2">
        <input value={settings.ffmpegPath ?? ""} readOnly placeholder={t.foundAuto} aria-label="ffmpeg" className={input} />
        <button onClick={browse} className={`shrink-0 ${btn}`}>
          {t.browse}
        </button>
        {settings.ffmpegPath && (
          <button onClick={() => void clearPathSetting("ffmpeg")} className={`shrink-0 ${btn}`}>
            {t.auto}
          </button>
        )}
      </div>
      {error && <div className="mt-2 text-xs text-red-300">{error}</div>}
    </section>
  );
}

/** The saved folders (any of `folders`) that can't be reached right now,
 * asked from Rust each time the list changes. Empty in a browser tab. */
// Linked folders that stay unreadable until a restart. Re-checked whenever
// the linked list changes, which is exactly when one can start needing it.
function useFoldersNeedingRestart(key: string): string[] {
  const [stale, setStale] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    api
      .foldersNeedingRestart()
      .then((list) => live && setStale(list))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [key]);
  return stale;
}

function useUnreachableFolders(...folders: (string[] | string | null | undefined)[]): Set<string> {
  const key = folders.flat().filter(Boolean).join("\n");
  const [missing, setMissing] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    let live = true;
    api
      .unreachableSettingFolders()
      .then((list) => live && setMissing(new Set(list)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [key]);
  return missing;
}

/** A saved folder's path, with a warning LED when it can't be reached. */
function FolderName({ folder, unreachable }: { folder: string; unreachable: boolean }) {
  const t = tr(T);
  return (
    <span className="flex min-w-0 items-center gap-2" title={unreachable ? `${folder} · ${t.notConnected}` : folder}>
      {unreachable && <StatusDot color="var(--color-warn)" size={6} />}
      <span className="truncate">{folder}</span>
      {unreachable && <span className="shrink-0 text-[11px] text-warn">{t.notConnectedShort}</span>}
    </span>
  );
}


/** Gemini key (write-only from here), model and copy language. */
function AiSettings() {
  const aiStatus = useAppStore((s) => s.aiStatus);
  const refreshAiStatus = useAppStore((s) => s.refreshAiStatus);
  const settings = useAppStore((s) => s.settings);
  const updateSettings = useAppStore((s) => s.updateSettings);
  const [key, setKey] = useState("");
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const t = tr(T);

  async function saveKey(value: string | null) {
    setMessage(null);
    try {
      await api.setAiKey(value);
      await refreshAiStatus();
      setKey("");
      setMessage({ kind: "ok", text: value ? t.keySaved : t.keyRemoved });
    } catch (e) {
      setMessage({ kind: "error", text: errorText(e) });
    }
  }

  const status = !aiStatus?.configured ? t.aiOff : aiStatus.source === "env" ? t.aiEnv : t.aiSaved;

  return (
    <section id="ai">
      <h3 className="font-semibold text-cream">{t.aiTitle}</h3>
      <p className="mt-0.5 text-[13px] leading-[18px] text-engrave">
        {t.aiIntro}{" "}
        <button onClick={() => api.openExternal("https://aistudio.google.com/apikey")} className="text-cream underline underline-offset-2 hover:text-body">
          aistudio.google.com/apikey
        </button>
        {t.aiIntroEnd}
      </p>
      <div className={`mt-3 text-xs ${aiStatus?.configured ? "text-ok" : "text-engrave"}`}>{status}</div>
      <div className="mt-2 flex items-center gap-2">
        <input
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder={aiStatus?.configured ? t.newKey : t.pasteKey}
          autoComplete="off"
          spellCheck={false}
          className={input}
        />
        <button onClick={() => saveKey(key)} disabled={!key.trim()} className={btnPrimary}>
          {t.save}
        </button>
        {aiStatus?.source === "settings" && (
          <button onClick={() => saveKey(null)} className={btn}>
            {t.remove}
          </button>
        )}
      </div>
      {message && <div className={`mt-2 text-xs ${message.kind === "ok" ? "text-ok" : "text-red-300"}`}>{message.text}</div>}
      <div className="mt-3 grid grid-cols-2 gap-3">
        <label className="text-xs text-engrave">
          {t.model}
          <input
            defaultValue={settings.aiModel ?? ""}
            onBlur={(e) => updateSettings({ aiModel: e.target.value.trim() || null })}
            placeholder={aiStatus?.defaultModel ?? "gemini-3.8-flash"}
            className={`${input} mt-1`}
          />
        </label>
        <label className="text-xs text-engrave">
          {t.captionLang}
          <select
            value={settings.captionLanguage ?? "fr"}
            onChange={(e) => updateSettings({ captionLanguage: e.target.value as CaptionLang })}
            className={`${input} mt-1`}
          >
            <option value="fr">Français</option>
            <option value="en">English</option>
          </select>
        </label>
      </div>
      <div className="mt-3 text-[13px] text-body">
        <Checkbox checked={!!settings.aiIncludeNotes} onChange={(on) => updateSettings({ aiIncludeNotes: on })}>
          {t.includeNotes}
        </Checkbox>
        <p className="mt-0.5 pl-[26px] text-xs text-engrave">{t.includeNotesHint}</p>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-engrave">
        {t.keyStays}{" "}
        {aiDisclosure(!!settings.aiIncludeNotes)}
      </p>
    </section>
  );
}

/** Where the Workers AI page offers "Use REST API": account ID + token template. */
const CF_WORKERS_AI_URL = "https://dash.cloudflare.com/?to=/:account/ai/workers-ai";

/** Cloudflare account ID + API token for FLUX cover concepts (write-only). */
function CoverSettings() {
  const coverStatus = useAppStore((s) => s.coverStatus);
  const refreshCoverStatus = useAppStore((s) => s.refreshCoverStatus);
  const [accountId, setAccountId] = useState("");
  const [token, setToken] = useState("");
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const t = tr(T);

  async function save(remove: boolean) {
    setMessage(null);
    try {
      await api.setCoverCredentials(remove ? null : accountId, remove ? null : token);
      await refreshCoverStatus();
      setAccountId("");
      setToken("");
      setMessage({ kind: "ok", text: remove ? t.cfRemoved : t.cfSaved });
    } catch (e) {
      setMessage({ kind: "error", text: errorText(e) });
    }
  }

  const status = !coverStatus?.configured ? t.cfOff : coverStatus.source === "env" ? t.cfEnv : t.cfOn;

  // Use REST API, Account ID and Create a Workers AI API Token are the
  // dashboard's own (English) labels.
  return (
    <section id="cover">
      <h3 className="font-semibold text-cream">{t.coverTitle}</h3>
      <p className="mt-1 text-xs leading-relaxed text-engrave">
        {t.coverIntro}{" "}
        <button onClick={() => api.openExternal(CF_WORKERS_AI_URL)} className="text-cream underline underline-offset-2 hover:text-body">
          {t.coverLink}
        </button>
        {t.coverPick} <span className="text-body">Use REST API</span>
        {t.coverCopy} <span className="text-body">Account ID</span>
        {t.coverThen} <span className="text-body">Create a Workers AI API Token</span>
        {t.coverTokenNote}
      </p>
      <div className={`mt-3 text-xs ${coverStatus?.configured ? "text-ok" : "text-engrave"}`}>{status}</div>
      <div className="mt-2 grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-2">
        <input
          value={accountId}
          onChange={(e) => setAccountId(e.target.value)}
          placeholder={t.accountId}
          aria-label={t.accountIdLabel}
          autoComplete="off"
          spellCheck={false}
          className={input}
        />
        <input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder={coverStatus?.configured ? t.newToken : t.apiToken}
          aria-label={t.tokenLabel}
          autoComplete="off"
          spellCheck={false}
          className={input}
        />
        <div className="flex gap-2">
          <button
            onClick={() => save(false)}
            disabled={!accountId.trim() || !token.trim()}
            className={btn}
          >
            {t.save}
          </button>
          {coverStatus?.source === "settings" && (
            <button onClick={() => save(true)} className={btn}>
              {t.remove}
            </button>
          )}
        </div>
      </div>
      {message && <div className={`mt-2 text-xs ${message.kind === "ok" ? "text-ok" : "text-red-300"}`}>{message.text}</div>}
      <p className="mt-2 text-[11px] leading-relaxed text-engrave">{t.coverPrivacy}</p>
    </section>
  );
}

const T_YT = dict(
  {
    title: "YouTube search (Digger, free)",
    intro:
      "Shows YouTube results inside the Digger. The free quota is about 100 searches a day (repeat searches are remembered for a few hours). In the",
    link: "Google Cloud console",
    steps: ", turn on YouTube Data API v3, then create an API key under Credentials. Without a key, the Digger still opens YouTube searches in your browser.",
    checking: "Checking…",
    off: "No key: searches open in your browser.",
    env: "Using YOUTUBE_API_KEY from the environment.",
    on: "Key saved. Results show inside the Digger.",
    paste: "Paste a YouTube Data API key",
    newKey: "Paste a new key to replace it",
    label: "YouTube API key",
    save: "Save",
    remove: "Remove",
    saved: "Key saved.",
    removed: "Key removed.",
    privacy:
      "The key stays on this computer (its own owner-only file in the app config folder, not settings.json) and is never shown again. Only the search words go to YouTube. Nothing is ever downloaded.",
  },
  {
    title: "Recherche YouTube (Digger, gratuit)",
    intro:
      "Affiche les résultats YouTube dans le Digger. Le quota gratuit permet environ 100 recherches par jour (une même recherche est gardée en mémoire quelques heures). Dans la",
    link: "console Google Cloud",
    steps: ", active YouTube Data API v3, puis crée une clé API dans Credentials. Sans clé, le Digger ouvre quand même les recherches YouTube dans ton navigateur.",
    checking: "Vérification…",
    off: "Pas de clé : les recherches s'ouvrent dans ton navigateur.",
    env: "Utilise YOUTUBE_API_KEY de l'environnement.",
    on: "Clé enregistrée. Les résultats s'affichent dans le Digger.",
    paste: "Colle une clé YouTube Data API",
    newKey: "Colle une nouvelle clé pour la remplacer",
    label: "Clé API YouTube",
    save: "Enregistrer",
    remove: "Retirer",
    saved: "Clé enregistrée.",
    removed: "Clé retirée.",
    privacy:
      "La clé reste sur cet ordi (dans son propre fichier, réservé à ton compte, du dossier de config de l'appli, pas dans settings.json) et ne s'affiche plus jamais. Seuls les mots de la recherche partent vers YouTube. Rien n'est jamais téléchargé.",
  },
);

const YT_CONSOLE_URL = "https://console.cloud.google.com/apis/library/youtube.googleapis.com";

/** YouTube Data API key for the Digger's search (write-only from here). */
function YoutubeSettings() {
  const [status, setStatus] = useState<YoutubeStatus | null>(null);
  const [key, setKey] = useState("");
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const t = tr(T_YT);

  useEffect(() => {
    let live = true;
    api.youtubeStatus().then((s) => live && setStatus(s)).catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  async function save(value: string | null) {
    setMessage(null);
    try {
      await api.setYoutubeKey(value);
      setStatus(await api.youtubeStatus());
      setKey("");
      setMessage({ kind: "ok", text: value ? t.saved : t.removed });
    } catch (e) {
      setMessage({ kind: "error", text: errorText(e) });
    }
  }

  const line = status === null ? t.checking : !status.configured ? t.off : status.source === "env" ? t.env : t.on;

  return (
    <section id="youtube">
      <h3 className="font-semibold text-cream">{t.title}</h3>
      <p className="mt-1 text-xs leading-relaxed text-engrave">
        {t.intro}{" "}
        <button onClick={() => api.openExternal(YT_CONSOLE_URL)} className="text-cream underline underline-offset-2 hover:text-body">
          {t.link}
        </button>
        {t.steps}
      </p>
      <div className={`mt-3 text-xs ${status?.configured ? "text-ok" : "text-engrave"}`}>{line}</div>
      <div className="mt-2 flex items-center gap-2">
        <input
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder={status?.configured ? t.newKey : t.paste}
          aria-label={t.label}
          autoComplete="off"
          spellCheck={false}
          className={input}
        />
        <button onClick={() => save(key)} disabled={!key.trim()} className={btn}>
          {t.save}
        </button>
        {status?.source === "settings" && (
          <button onClick={() => save(null)} className={btn}>
            {t.remove}
          </button>
        )}
      </div>
      {message && <div className={`mt-2 text-xs ${message.kind === "ok" ? "text-ok" : "text-red-300"}`}>{message.text}</div>}
      <p className="mt-2 text-[11px] leading-relaxed text-engrave">{t.privacy}</p>
    </section>
  );
}

const T_SPOTIFY = dict(
  {
    title: "Spotify (People, free)",
    intro: "Lets \"Look up profiles\" on a person search Spotify directly (small artists are there long before MusicBrainz) and fetch the artist picture; followers and popularity come too when Spotify shares them with your app (newer apps in development mode don't get them). Without credentials, the Spotify artist ID still comes from MusicBrainz when it has the link. In the",
    link: "Spotify developer dashboard",
    steps: ", create an app (any name, redirect URI unused) and copy its Client ID and Client secret.",
    checking: "Checking…",
    off: "No credentials: MusicBrainz only.",
    env: "Using SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET from the environment.",
    on: "Credentials saved. Lookups search Spotify too.",
    clientId: "Client ID",
    clientSecret: "Client secret",
    newPair: "Paste a new pair to replace it",
    save: "Save",
    remove: "Remove",
    saved: "Credentials saved.",
    removed: "Credentials removed.",
    privacy:
      "Stored on this computer in their own owner-only file, never shown again. Only the artist name searched goes to Spotify. Nothing is written to your Spotify account.",
  },
  {
    title: "Spotify (Personnes, gratuit)",
    intro: "Permet à « Chercher les profils » sur une personne de chercher directement sur Spotify (les petits artistes y sont bien avant MusicBrainz) et de récupérer la photo d'artiste ; abonnés et popularité viennent aussi quand Spotify les partage avec ton appli (les applis récentes en mode développement ne les ont pas). Sans identifiants, l'ID artiste Spotify vient quand même de MusicBrainz quand il a le lien. Dans le",
    link: "tableau de bord développeur Spotify",
    steps: ", crée une appli (n'importe quel nom, l'URI de redirection ne sert pas) et copie son Client ID et son Client secret.",
    checking: "Vérification…",
    off: "Pas d'identifiants : MusicBrainz seulement.",
    env: "Utilise SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET de l'environnement.",
    on: "Identifiants enregistrés. Les recherches passent aussi par Spotify.",
    clientId: "Client ID",
    clientSecret: "Client secret",
    newPair: "Colle une nouvelle paire pour la remplacer",
    save: "Enregistrer",
    remove: "Retirer",
    saved: "Identifiants enregistrés.",
    removed: "Identifiants retirés.",
    privacy:
      "Gardés sur cet ordi dans leur propre fichier réservé à ton compte, jamais réaffichés. Seul le nom d'artiste cherché part vers Spotify. Rien n'est écrit sur ton compte Spotify.",
  },
);

const SPOTIFY_DASHBOARD_URL = "https://developer.spotify.com/dashboard";

/** Spotify app credentials for People lookups (write-only from here). */
function SpotifySettings() {
  const [status, setStatus] = useState<SpotifyStatus | null>(null);
  const [clientId, setClientId] = useState("");
  const [secret, setSecret] = useState("");
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const t = tr(T_SPOTIFY);

  useEffect(() => {
    let live = true;
    api.spotifyStatus().then((s) => live && setStatus(s)).catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  async function save(clear: boolean) {
    setMessage(null);
    try {
      await api.setSpotifyCredentials(clear ? null : clientId, clear ? null : secret);
      setStatus(await api.spotifyStatus());
      setClientId("");
      setSecret("");
      setMessage({ kind: "ok", text: clear ? t.removed : t.saved });
    } catch (e) {
      setMessage({ kind: "error", text: errorText(e) });
    }
  }

  const line = status === null ? t.checking : !status.configured ? t.off : status.source === "env" ? t.env : t.on;

  return (
    <section id="spotify">
      <h3 className="font-semibold text-cream">{t.title}</h3>
      <p className="mt-1 text-xs leading-relaxed text-engrave">
        {t.intro}{" "}
        <button onClick={() => api.openExternal(SPOTIFY_DASHBOARD_URL)} className="text-cream underline underline-offset-2 hover:text-body">
          {t.link}
        </button>
        {t.steps}
      </p>
      <div className={`mt-3 text-xs ${status?.configured ? "text-ok" : "text-engrave"}`}>{line}</div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          type="password"
          value={clientId}
          onChange={(e) => setClientId(e.target.value)}
          placeholder={status?.configured ? t.newPair : t.clientId}
          aria-label={t.clientId}
          autoComplete="off"
          spellCheck={false}
          className={`${input} min-w-[200px] flex-1`}
        />
        <input
          type="password"
          value={secret}
          onChange={(e) => setSecret(e.target.value)}
          placeholder={t.clientSecret}
          aria-label={t.clientSecret}
          autoComplete="off"
          spellCheck={false}
          className={`${input} min-w-[200px] flex-1`}
        />
        <button onClick={() => save(false)} disabled={!clientId.trim() || !secret.trim()} className={btn}>
          {t.save}
        </button>
        {status?.source === "settings" && (
          <button onClick={() => save(true)} className={btn}>
            {t.remove}
          </button>
        )}
      </div>
      {message && <div className={`mt-2 text-xs ${message.kind === "ok" ? "text-ok" : "text-red-300"}`}>{message.text}</div>}
      <p className="mt-2 text-[11px] leading-relaxed text-engrave">{t.privacy}</p>
    </section>
  );
}

const T_DIGGER = dict(
  {
    title: "Digger",
    converter: "Converter link (opens in your browser)",
    placeholder: "https://example.com/convert?u={url}",
    save: "Save",
    remove: "Remove",
    saved: "Link saved. Each YouTube result in the Digger gets a Convert button, with the video address pre-filled.",
    savedPaste: "Link saved. Each YouTube result in the Digger gets a Convert button; Hivo opens the page and copies the video address for you to paste.",
    recognizedExample: "Video link found inside the address and replaced by {url}: the address will be pre-filled on the site.",
    removed: "Link removed.",
    howTo:
      "The converter page's address. Hivo can't type into another site's page, so the video address is pre-filled only when the site reads it from its own link. Easiest: paste a video link on the site once, then copy the browser's address bar here; if the video link is in it, Hivo swaps it for {url} itself. Otherwise Hivo opens the page and copies the video address for you to paste.",
    disclosure:
      "Hivo opens this link with the video address and nothing else. The site, its terms and what you do with the file are between you and it; Hivo never downloads audio.",
  },
  {
    title: "Digger",
    converter: "Lien de conversion (s'ouvre dans ton navigateur)",
    placeholder: "https://example.com/convert?u={url}",
    save: "Enregistrer",
    remove: "Retirer",
    saved: "Lien enregistré. Chaque résultat YouTube du Digger a un bouton Convertir, avec l'adresse de la vidéo pré-remplie.",
    savedPaste: "Lien enregistré. Chaque résultat YouTube du Digger a un bouton Convertir ; Hivo ouvre la page et copie l'adresse de la vidéo pour que tu la colles.",
    recognizedExample: "Lien de vidéo trouvé dans l'adresse et remplacé par {url} : l'adresse sera pré-remplie sur le site.",
    removed: "Lien retiré.",
    howTo:
      "L'adresse de la page de conversion. Hivo ne peut pas écrire dans la page d'un autre site : l'adresse de la vidéo n'est pré-remplie que si le site la lit dans son propre lien. Le plus simple : colle un lien de vidéo sur le site une fois, puis copie ici la barre d'adresse du navigateur ; si le lien de la vidéo s'y trouve, Hivo le remplace par {url} tout seul. Sinon Hivo ouvre la page et copie l'adresse de la vidéo pour que tu la colles.",
    disclosure:
      "Hivo ouvre ce lien avec l'adresse de la vidéo et rien d'autre. Le site, ses conditions et ce que tu fais du fichier, c'est entre toi et lui ; Hivo ne télécharge jamais d'audio.",
  },
);

/** Same limit as `MAX_CONVERTER_CHARS` in src-tauri/src/settings.rs. */
const MAX_CONVERTER_CHARS = 300;

/** The Digger's converter link: a user-provided https url with `{url}`
 * where the video address goes. Checked in Rust (cleared when unusable). */
function DiggerSettings() {
  const saved = useAppStore((s) => s.settings.converterUrlTemplate ?? "");
  const updateSettings = useAppStore((s) => s.updateSettings);
  const [value, setValue] = useState(saved);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const t = tr(T_DIGGER);

  useEffect(() => {
    setValue(saved);
  }, [saved]);

  async function save(next: string | null) {
    setMessage(null);
    // An example address (with a video link inside) becomes the {url}
    // template; anything else is saved as typed.
    const raw = next?.trim() ?? "";
    const pick = raw ? converterTemplateFor(raw) : null;
    const template = pick?.template ?? "";
    try {
      await updateSettings({ converterUrlTemplate: template || undefined }, { report: false });
      const text = !template
        ? t.removed
        : pick?.recognized === "example"
          ? t.recognizedExample
          : template.includes("{url}")
            ? t.saved
            : t.savedPaste;
      setMessage({ kind: "ok", text });
    } catch (e) {
      // Rust cleared it: keep the store in step, then say why.
      await updateSettings({ converterUrlTemplate: undefined }).catch(() => {});
      setMessage({ kind: "error", text: errorText(e) });
    }
  }

  return (
    <section id="digger">
      <h3 className="font-semibold text-cream">{t.title}</h3>
      <label className="mt-3 block text-xs text-body" htmlFor="converter-link">
        {t.converter}
      </label>
      <p className="mt-1 text-[11px] leading-relaxed text-engrave">{t.howTo}</p>
      <form
        className="mt-1 flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save(value);
        }}
      >
        <input
          id="converter-link"
          type="url"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={t.placeholder}
          maxLength={MAX_CONVERTER_CHARS}
          autoComplete="off"
          spellCheck={false}
          className={input}
        />
        <button type="submit" disabled={value.trim() === saved} className={btn}>
          {t.save}
        </button>
        {saved && (
          <button type="button" onClick={() => void save(null)} className={btn}>
            {t.remove}
          </button>
        )}
      </form>
      {message && <div className={`mt-2 text-xs ${message.kind === "ok" ? "text-ok" : "text-red-300"}`}>{message.text}</div>}
      <p className="mt-2 text-[11px] leading-relaxed text-engrave">{t.disclosure}</p>
    </section>
  );
}

const T_BEATS = dict(
  {
    title: "Beats folders",
    hint: "Raw beats (mp3, wav… often downloaded from YouTube), no vocals on top. They only show up in the Digger, never in your songs, stats or the crew.",
    add: "Add a beats folder",
    remove: (f: string) => `Remove ${f}`,
  },
  {
    title: "Dossiers de prods",
    hint: "Des prods brutes (mp3, wav… souvent récupérées sur YouTube), sans voix dessus. Elles n'apparaissent que dans le Digger, jamais dans tes sons, tes stats ni le crew.",
    add: "Ajouter un dossier de prods",
    remove: (f: string) => `Retirer ${f}`,
  },
);

/** Beats folders (the Digger's source), next to the project folders. */
function BeatFoldersSection() {
  const folders = useAppStore((s) => s.settings.beatFolders ?? NO_FOLDERS);
  const add = useAppStore((s) => s.addBeatFolder);
  const remove = useAppStore((s) => s.removeBeatFolder);
  const [error, setError] = useState<string | null>(null);
  const t = tr(T_BEATS);
  const unreachable = useUnreachableFolders(folders);

  function run(action: Promise<void>) {
    setError(null);
    void action.catch((e) => setError(errorText(e)));
  }

  return (
    <section id="beats">
      <h3 className="font-semibold text-cream">{t.title}</h3>
      <p className="mt-0.5 text-[13px] leading-[18px] text-engrave">{t.hint}</p>
      <div className="mt-3 flex flex-col gap-2">
        {folders.map((folder) => (
          <div key={folder} className="flex items-center justify-between gap-2 rounded border border-rule bg-raised px-3 py-2 text-sm text-body">
            <FolderName folder={folder} unreachable={unreachable.has(folder)} />
            <ConfirmButton
              label={
                <>
                  <Trash2 size={14} />
                  <span className="sr-only">{t.remove(folder)}</span>
                </>
              }
              confirmLabel={tr(C).unlink}
              onConfirm={() => run(remove(folder))}
              className="shrink-0 rounded p-1 text-engrave hover:bg-rule hover:text-missing"
            />
          </div>
        ))}
        <button
          onClick={() => run(add())}
          className={`${btnSm} self-start`}
        >
          <FolderPlus size={15} />
          {t.add}
        </button>
      </div>
      {error && <div className="mt-2 text-xs text-missing">{error}</div>}
    </section>
  );
}

const T_PLUGINS = dict(
  {
    title: "Plugin folders",
    hint: "Where your plugins are installed. The standard locations and the folders FL records are found on their own; add the rest here (an own VST drive, a shared library). Used only to tell an installed plugin from a missing one on a project — nothing in these folders is listed or opened.",
    add: "Add a plugin folder",
    remove: (f: string) => `Remove ${f}`,
    found: (n: number) => `${n} plugin${n === 1 ? "" : "s"}`,
    none: "no plugins found",
    auto: "found automatically",
  },
  {
    title: "Dossiers de plugins",
    hint: "Là où tes plugins sont installés. Les emplacements standards et les dossiers que FL enregistre sont trouvés tout seuls\u202f; ajoute le reste ici (un disque de VST à toi, une bibliothèque partagée). Sert seulement à distinguer un plugin installé d'un plugin manquant sur un projet — rien dans ces dossiers n'est listé ni ouvert.",
    add: "Ajouter un dossier de plugins",
    remove: (f: string) => `Retirer ${f}`,
    found: (n: number) => `${n} plugin${n === 1 ? "" : "s"}`,
    none: "aucun plugin trouvé",
    auto: "trouvé automatiquement",
  },
);

function PluginFoldersSection() {
  const add = useAppStore((s) => s.addPluginFolder);
  const remove = useAppStore((s) => s.removePluginFolder);
  const saved = useAppStore((s) => s.settings.pluginFolders ?? NO_FOLDERS);
  const [rows, setRows] = useState<PluginFolder[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const t = tr(T_PLUGINS);

  // Re-counted whenever the saved list changes, so adding a folder shows its
  // plugin count straight away — that count is the whole point of the
  // section: it is how the user sees the folder actually took.
  useEffect(() => {
    let live = true;
    void api
      .pluginFolders()
      .then((r) => live && setRows(r))
      .catch((e) => live && setError(errorText(e)));
    return () => {
      live = false;
    };
  }, [saved]);

  function run(action: Promise<void>) {
    setError(null);
    void action.catch((e) => setError(errorText(e)));
  }

  return (
    <section id="plugins">
      <h3 className="font-semibold text-cream">{t.title}</h3>
      <p className="mt-0.5 text-[13px] leading-[18px] text-engrave">{t.hint}</p>
      <div className="mt-3 flex flex-col gap-2">
        {(rows ?? []).map((row) => (
          <div
            key={row.path}
            className="flex items-center justify-between gap-2 rounded border border-rule bg-raised px-3 py-2 text-sm text-body"
          >
            <span className="min-w-0 flex-1 truncate" title={row.path}>
              {row.path}
            </span>
            <span className="shrink-0 text-xs text-engrave">
              {row.plugins === 0 ? t.none : t.found(row.plugins)}
              {row.auto ? ` · ${t.auto}` : ""}
            </span>
            {!row.auto && (
              <ConfirmButton
                label={
                  <>
                    <Trash2 size={14} />
                    <span className="sr-only">{t.remove(row.path)}</span>
                  </>
                }
                confirmLabel={tr(C).unlink}
                onConfirm={() => run(remove(row.path))}
                className="shrink-0 rounded p-1 text-engrave hover:bg-rule hover:text-missing"
              />
            )}
          </div>
        ))}
        <button
          onClick={() => run(add())}
          className={`${btnSm} self-start`}
        >
          <FolderPlus size={15} />
          {t.add}
        </button>
      </div>
      {error && <div className="mt-2 text-xs text-missing">{error}</div>}
    </section>
  );
}

const T_SAMPLES = dict(
  {
    title: "Sample libraries",
    hint: "Where your packs and samples live on this computer (a Splice folder, a Packs drive…). A project saved on another computer stores its own paths; a sample with the same file name found in here counts as moved instead of missing. Nothing in these folders is listed or played.",
    add: "Add a sample library",
    remove: (f: string) => `Remove ${f}`,
  },
  {
    title: "Banques de samples",
    hint: "Là où tes packs et samples sont rangés sur cet ordi (un dossier Splice, un disque de packs…). Un projet sauvé sur un autre ordi garde ses propres chemins ; un sample du même nom trouvé ici compte comme déplacé plutôt que manquant. Rien dans ces dossiers n'est listé ni joué.",
    add: "Ajouter une banque de samples",
    remove: (f: string) => `Retirer ${f}`,
  },
);

/** Sample libraries: where the scanner looks up samples a project stores
 * under another path. Adding or removing one rescans. */
function SampleFoldersSection() {
  const folders = useAppStore((s) => s.settings.sampleFolders ?? NO_FOLDERS);
  const add = useAppStore((s) => s.addSampleFolder);
  const remove = useAppStore((s) => s.removeSampleFolder);
  const [error, setError] = useState<string | null>(null);
  const t = tr(T_SAMPLES);
  const unreachable = useUnreachableFolders(folders);

  function run(action: Promise<void>) {
    setError(null);
    void action.catch((e) => setError(errorText(e)));
  }

  return (
    <section id="samples">
      <h3 className="font-semibold text-cream">{t.title}</h3>
      <p className="mt-0.5 text-[13px] leading-[18px] text-engrave">{t.hint}</p>
      <div className="mt-3 flex flex-col gap-2">
        {folders.map((folder) => (
          <div key={folder} className="flex items-center justify-between gap-2 rounded border border-rule bg-raised px-3 py-2 text-sm text-body">
            <FolderName folder={folder} unreachable={unreachable.has(folder)} />
            <ConfirmButton
              label={
                <>
                  <Trash2 size={14} />
                  <span className="sr-only">{t.remove(folder)}</span>
                </>
              }
              confirmLabel={tr(C).unlink}
              onConfirm={() => run(remove(folder))}
              className="shrink-0 rounded p-1 text-engrave hover:bg-rule hover:text-missing"
            />
          </div>
        ))}
        <button
          onClick={() => run(add())}
          className={`${btnSm} self-start`}
        >
          <FolderPlus size={15} />
          {t.add}
        </button>
      </div>
      {error && <div className="mt-2 text-xs text-missing">{error}</div>}
    </section>
  );
}

const T_UPDATES = dict(
  {
    hint: "Checked at launch, then once a day while Hivo stays open. An update downloads, installs and restarts the app in one click.",
    offline: "Couldn't reach the update server. Check your internet connection and try again.",
    failed: "The update didn't go through. Try again later.",
    check: "Check for updates",
    checking: "Checking…",
    upToDate: "You're up to date.",
    available: (v: string) => `Hivo ${v} is available.`,
    install: "Update and restart",
    downloading: (pct: number | null) => `Downloading…${pct === null ? "" : ` ${pct}%`}`,
    restarting: "Installed, restarting…",
    devBuild: "Development build: updates are off here. Install a release to test them.",
    readOnly: "Hivo is running from a read-only place (the disk image, or the copy macOS makes of a downloaded app). Move it to Applications with Finder, open it from there, and try again.",
  },
  {
    hint: "Vérifié au lancement, puis une fois par jour tant que Hivo reste ouvert. Une mise à jour se télécharge, s'installe et relance l'appli en un clic.",
    offline: "Impossible de joindre le serveur de mises à jour. Vérifie ta connexion internet et réessaie.",
    failed: "La mise à jour n'est pas passée. Réessaie plus tard.",
    devBuild: "Version de développement : les mises à jour sont désactivées ici. Installe une release pour les tester.",
    readOnly: "Hivo tourne depuis un emplacement en lecture seule (l'image disque, ou la copie que macOS fait d'une appli téléchargée). Déplace-le dans Applications avec le Finder, ouvre-le de là et réessaie.",
    check: "Vérifier les mises à jour",
    checking: "Vérification…",
    upToDate: "Tu as la dernière version.",
    available: (v: string) => `Hivo ${v} est disponible.`,
    install: "Mettre à jour et redémarrer",
    downloading: (pct: number | null) => `Téléchargement…${pct === null ? "" : ` ${pct} %`}`,
    restarting: "Installé, redémarrage…",
  },
);

/** The running version and a manual update check (the store owns the state,
 * so the strip in App.tsx and this line never disagree). */
function UpdatesSection() {
  const update = useAppStore((s) => s.update);
  const checkUpdate = useAppStore((s) => s.checkUpdate);
  const installUpdate = useAppStore((s) => s.installUpdate);
  const [version, setVersion] = useState<string | null>(null);
  // Nothing to say before the first click (the startup check is silent).
  const [checked, setChecked] = useState(false);
  const t = tr(T_UPDATES);

  useEffect(() => {
    let live = true;
    // A browser tab has no app version to show.
    getVersion().then((v) => live && setVersion(v)).catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  async function check() {
    await checkUpdate();
    setChecked(true);
  }

  const { status } = update;
  const pct = update.progress === undefined ? null : Math.round(update.progress * 100);
  const line =
    status === "available" && update.version
      ? t.available(update.version)
      : status === "downloading"
        ? t.downloading(pct)
        : status === "ready"
          ? t.restarting
          : status === "error"
            ? update.blockedBySave && update.error
              ? update.error
              : { readOnly: t.readOnly, network: t.offline, other: t.failed }[updateErrorKind(update.error)]
            : checked && status === "idle"
              ? t.upToDate
              : null;

  return (
    <section>
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="font-semibold text-cream">Hivo{version ? ` ${version}` : ""}</h3>
          <p className="mt-0.5 text-[13px] leading-[18px] text-engrave">{UPDATES_ENABLED ? t.hint : t.devBuild}</p>
        </div>
        <button
          onClick={() => void check()}
          disabled={!UPDATES_ENABLED || status === "checking" || status === "downloading" || status === "ready"}
          className={`shrink-0 ${btn}`}
        >
          {status === "checking" ? t.checking : t.check}
        </button>
      </div>
      {line !== null && (
        <div className="mt-2 flex items-center gap-3 text-xs">
          <span className={status === "error" ? "text-red-300" : status === "available" ? "text-cream" : "text-ok"} title={status === "error" ? update.error : undefined}>{line}</span>
          {status === "available" && (
            <button
              onClick={() => void installUpdate()}
              className={`shrink-0 ${btnSm}`}
            >
              {t.install}
            </button>
          )}
        </div>
      )}
    </section>
  );
}

