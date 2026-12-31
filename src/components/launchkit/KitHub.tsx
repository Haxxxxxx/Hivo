import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Plus, Search } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import { releaseOverview } from "../../lib/home";
import { kitCell } from "../../lib/kitState";
import { statusInfo } from "../../lib/songs";
import type { ProjectInfo } from "../../types";
import { useVisibleSongs } from "../LibraryView";
import { CoverTile, Progress, releaseLine } from "../releases/shared";
import { KitText, MixdownText, Modal, PageHeader, StatusDot, btnPrimary, btnSm } from "../../ui";
import { dict, plural, tr } from "../../i18n";
import { useGivenTo } from "./assign";

const T = dict(
  {
    title: "Launch Kit",
    newKit: "New kit for any song",
    empty: "Link a project folder (or load sample data) to build a launch kit.",
    kitsAccepted: "Kits accepted",
    shared: (n: number) => `Release date, type, title, label and ℗ line are set once on the release and shared by ${n === 1 ? "its kit" : `all ${n} kits`}. Each track only asks for what is its own.`,
    noKitStarted: "No kit started.",
    showTracks: (n: number) => `Show its ${n} track${plural(n, "", "s")}`,
    hideTracks: "Hide its tracks",
    openRelease: (title: string) => `Open the release ${title}`,
    colSong: "Song",
    colStage: "Stage",
    colMixdown: "Mixdown",
    colKit: "Kit",
    start: "Start",
    continue: "Continue",
    open: "Open",
    kitOf: (action: string, name: string) => `${action}: ${name}`,
    noRelease: "Songs without a release",
    noReleaseSub: (n: number) => `${n} song${plural(n, "", "s")}. A kit works for a single, with no release and no crew.`,
    pickSong: "Pick a song",
    pickTitle: "Open the kit of a song",
    search: "Search songs",
    nothing: "No song by that name",
  },
  {
    title: "Launch Kit",
    newKit: "Nouveau kit pour un son",
    empty: "Lie un dossier de projets (ou charge les données d'exemple) pour monter un launch kit.",
    kitsAccepted: "Kits acceptés",
    shared: (n: number) => `La date de sortie, le type, le titre, le label et la ligne ℗ sont réglés une fois sur la sortie et repris par ${n === 1 ? "son kit" : `les ${n} kits`}. Chaque morceau ne demande que ce qui lui est propre.`,
    noKitStarted: "Aucun kit commencé.",
    showTracks: (n: number) => `Voir ${n === 1 ? "son morceau" : `ses ${n} morceaux`}`,
    hideTracks: "Masquer ses morceaux",
    openRelease: (title: string) => `Ouvrir la sortie ${title}`,
    colSong: "Son",
    colStage: "Étape",
    colMixdown: "Mixdown",
    colKit: "Kit",
    start: "Commencer",
    continue: "Continuer",
    open: "Ouvrir",
    kitOf: (action: string, name: string) => `${action} : ${name}`,
    noRelease: "Sons sans sortie",
    noReleaseSub: (n: number) => `${n} son${plural(n, "", "s")}. Un kit marche pour un single, sans sortie et sans crew.`,
    pickSong: "Choisir un son",
    pickTitle: "Ouvrir le kit d'un son",
    search: "Chercher un son",
    nothing: "Aucun son à ce nom",
  },
);

const H2 = "truncate font-display text-[28px] font-semibold uppercase leading-[30px] tracking-[0.01em] text-cream";
const TH = "border-b border-rule-strong px-2.5 py-2.5 text-left font-mono text-[10.5px] font-normal uppercase tracking-[0.14em] text-engrave";
const TD = "border-b border-rule px-2.5 align-middle";

/** Every kit, by release: where each one stands and the way into it. */
export function KitHub() {
  const songs = useVisibleSongs();
  const workspace = useAppStore((s) => s.workspace);
  const openLaunchKit = useAppStore((s) => s.openLaunchKit);
  const givenTo = useGivenTo();
  const openAlbum = useAppStore((s) => s.openAlbum);
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [picking, setPicking] = useState<"all" | "loose" | null>(null);
  const t = tr(T);

  const releases = useMemo(() => workspace.albums.map((a) => releaseOverview(a, songs, workspace)).filter((r) => r.tracks.length > 0), [workspace, songs]);
  const onRelease = useMemo(() => new Set(workspace.albums.flatMap((a) => a.trackPaths)), [workspace.albums]);
  const loose = useMemo(() => songs.filter((p) => !onRelease.has(p.path)), [songs, onRelease]);
  const started = (p: ProjectInfo) => {
    const kit = workspace.songs[p.path]?.launchKit;
    return !!kit && Object.keys(kit).length > 0;
  };
  const looseStarted = loose.filter(started);
  const noneStarted = !releases.some((r) => r.tracks.some(started));

  const table = (tracks: ProjectInfo[]) => (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] table-fixed border-separate border-spacing-0 text-sm">
        <thead>
          <tr>
            <th scope="col" className={`${TH} w-[34%]`}>
              {t.colSong}
            </th>
            <th scope="col" className={`${TH} w-[19%]`}>
              {t.colStage}
            </th>
            <th scope="col" className={`${TH} w-[17%]`}>
              {t.colMixdown}
            </th>
            <th scope="col" className={TH}>
              {t.colKit}
            </th>
            <th className={`${TH} w-[130px]`} />
          </tr>
        </thead>
        <tbody>
          {tracks.map((p) => {
            const meta = workspace.songs[p.path];
            const stage = statusInfo(meta?.status);
            const state = (started(p) ? kitCell(p, meta, workspace.albums) : null) ?? "notStarted";
            const action = state === "notStarted" ? t.start : state === "needsYou" ? t.continue : t.open;
            return (
              <tr key={p.path} className="h-[43px] hover:bg-row-hover">
                <th scope="row" className={`${TD} truncate text-left font-semibold text-cream`}>
                  {p.name}
                </th>
                <td className={TD}>
                  <span className="flex items-center gap-2 text-[13px] text-body">
                    <StatusDot color={stage.color} size={7} glow={false} /> {stage.label}
                  </span>
                </td>
                <td className={TD}>
                  <MixdownText project={p} />
                </td>
                <td className={TD}>
                  <KitText state={state} />
                  {givenTo(meta) && <span className="ml-2 text-[13px] text-engrave">{givenTo(meta)}</span>}
                </td>
                <td className={`${TD} text-right`}>
                  <button onClick={() => openLaunchKit(p.path)} aria-label={t.kitOf(action, p.name)} className={btnSm}>
                    {action}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-6 overflow-y-auto pb-8 pl-6 pr-12 pt-8">
      <PageHeader
        title={t.title}
        actions={
          <button onClick={() => setPicking("all")} disabled={songs.length === 0} className={btnPrimary}>
            <Plus size={15} aria-hidden /> {t.newKit}
          </button>
        }
      />

      {songs.length === 0 && <p className="text-sm text-engrave">{t.empty}</p>}

      {releases.map((r, i) => {
        const anyStarted = r.tracks.some(started);
        // Open: the releases with a kit under way, or the first one when none is.
        const open = shown[r.album.id] ?? (anyStarted || (i === 0 && noneStarted));
        return (
          <section key={r.album.id} className="flex shrink-0 flex-col gap-3 border-b border-rule pb-5 last:border-b-0">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <button onClick={() => openAlbum(r.album.id)} aria-label={t.openRelease(r.album.title)} className="flex min-w-[240px] flex-1 items-center gap-4 rounded text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream">
                <CoverTile album={r.album} size={52} />
                <span className="min-w-0">
                  <span className={`block ${H2} hover:underline`}>{r.album.title}</span>
                  <span className="block text-sm text-body">
                    {releaseLine(r)} {!anyStarted && t.noKitStarted}
                  </span>
                </span>
              </button>
              {anyStarted && (
                <div className="w-[220px]">
                  <Progress label={t.kitsAccepted} value={r.kitsAccepted} total={r.album.trackPaths.length} />
                </div>
              )}
              <button onClick={() => setShown({ ...shown, [r.album.id]: !open })} aria-expanded={open} className={btnSm}>
                {open ? t.hideTracks : t.showTracks(r.tracks.length)} <ChevronDown size={15} aria-hidden className={open ? "rotate-180" : ""} />
              </button>
            </div>
            {open && (
              <>
                <p className="text-[13px] leading-[18px] text-engrave">{t.shared(r.tracks.length)}</p>
                {table(r.tracks)}
              </>
            )}
          </section>
        );
      })}

      {loose.length > 0 && (
        <section className="flex shrink-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-[22px] font-semibold uppercase leading-[26px] tracking-[0.01em] text-cream">{t.noRelease}</h2>
              <p className="text-sm text-body">{t.noReleaseSub(loose.length)}</p>
            </div>
            <button onClick={() => setPicking("loose")} className={btnSm}>
              {t.pickSong} <ChevronRight size={15} aria-hidden />
            </button>
          </div>
          {looseStarted.length > 0 && table(looseStarted)}
        </section>
      )}

      {picking && <KitSongPicker songs={picking === "loose" ? loose : songs} onClose={() => setPicking(null)} />}
    </div>
  );
}

function KitSongPicker({ songs, onClose }: { songs: ProjectInfo[]; onClose: () => void }) {
  const workspace = useAppStore((s) => s.workspace);
  const openLaunchKit = useAppStore((s) => s.openLaunchKit);
  const [query, setQuery] = useState("");
  const t = tr(T);
  const q = query.trim().toLowerCase();
  const list = songs.filter((p) => !q || p.name.toLowerCase().includes(q));
  return (
    <Modal title={t.pickTitle} onClose={onClose}>
      <label className="flex h-10 items-center gap-2.5 rounded border border-rule bg-well px-3 text-engrave focus-within:border-cream">
        <Search size={14} aria-hidden />
        <input autoFocus type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.search} aria-label={t.search} className="min-w-0 flex-1 bg-transparent text-sm text-cream placeholder:text-engrave focus:outline-none" />
      </label>
      <ul className="mt-3 max-h-80 overflow-auto">
        {list.map((p) => {
          const stage = statusInfo(workspace.songs[p.path]?.status);
          return (
            <li key={p.path}>
              <button
                onClick={() => {
                  onClose();
                  openLaunchKit(p.path);
                }}
                className="flex w-full items-center gap-3 rounded px-2.5 py-2 text-left hover:bg-row-hover focus-visible:outline-2 focus-visible:outline-cream"
              >
                <span className="min-w-0 flex-1 truncate text-cream">{p.name}</span>
                <span className="flex shrink-0 items-center gap-1.5 text-[13px] text-engrave">
                  <StatusDot color={stage.color} size={6} glow={false} /> {stage.label}
                </span>
              </button>
            </li>
          );
        })}
        {list.length === 0 && <li className="py-6 text-center text-sm text-engrave">{t.nothing}</li>}
      </ul>
    </Modal>
  );
}
