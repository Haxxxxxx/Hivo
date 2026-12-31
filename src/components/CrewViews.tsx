import { useEffect, useState, type ReactNode } from "react";
import { Check, ClipboardCopy, List, Plus, RefreshCw, Search, SquareKanban, Table2 } from "lucide-react";
import { type View, useAppStore } from "../store/useAppStore";
import { useCrewStore, useInCrew } from "../store/useCrewStore";
import { usePipelineView, type PipelineViewKind } from "../store/usePipelineView";
import { PipelineBoard } from "./pipeline/PipelineBoard";
import { PipelineList } from "./pipeline/PipelineList";
import { PipelineTable } from "./pipeline/PipelineTable";
import { AddColumn, T_PIPELINE } from "./pipeline/shared";
import { PipelineSourceProvider } from "./pipeline/source";
import { useCrewSource } from "./pipeline/crew";
import { CreateOrJoin, LeaveCrewButton, MAX_CREWS, MyServerShares, T_CREW_PANEL, useAction } from "./CrewPanel";
import { DeleteCrew } from "./DeleteCrew";
import { CoverTile, Progress, T_RELEASE, kindLabel } from "./releases/shared";
import { myServerShares, orphanedShares, pushLimitNote, releaseTracks, sharedHere, sortCrewReleases, syncNote } from "../lib/crewSync";
import { STALLED_DAYS, crewStalledWeeks } from "../lib/crew";
import { inviteMessage } from "../lib/crewMessages";
import { crewTabs } from "../lib/sections";
import { formatRelative } from "../lib/format";
import { isFinished, statusInfo } from "../lib/songs";
import { localDay } from "../lib/crewStats";
import { ConfirmButton, PageHeader, StatusDot, Tabs, ViewSwitch, btnDangerSm, btnQuietSm, btnSm, input } from "../ui";
import { dict, locale, plural, tr } from "../i18n";

// The four crew pages: one frame (title, the crew and its sync light, tabs),
// then Songs (the crew's board / list / table), Releases, and for the owner
// Members and Crew settings.

const T = dict(
  {
    title: "Crew",
    members: (n: number) => `${n} member${plural(n, "", "s")}`,
    crewBoard: "Songs",
    crewReleases: "Releases",
    crewMembers: "Members",
    crewSettings: "Crew settings",
    pages: "Crew pages",
    activeCrew: "Active crew",
    syncProblem: "Sync problem",
    synced: "Synced",
    notSynced: "Not synced yet",
    notInCrew: "You're not in a crew. Sign in and join one in Settings → Crew.",
    ownerOnly: "Only the crew's owner manages this.",
    view: "View",
    board: "Board",
    list: "List",
    table: "Table",
    onRelease: (title: string) => `On ${title}`,
    onReleaseOut: (title: string, date: string) => `On ${title}, out ${date}`,
    stalled: (n: number, weeks: number) => `${n} stalled for ${weeks} weeks or more`,
    anyoneYou: "Anyone can move a card. You edit the columns.",
    anyoneOwner: "Anyone can move a card. The owner edits the columns.",
    you: "you",
    formerMember: "a former member",
    releasesIntro: "Releases shared with the crew. Share yours from its page in Releases.",
    noReleases: 'No releases shared yet. Open one of yours in Releases and click "Share with the crew".',
    sharedBy: (kind: string, who: string) => `${kind}, shared by ${who}.`,
    outPast: (date: string) => `Out since ${date}.`,
    number: "#",
    song: "Song",
    stage: "Stage",
    noTracks: "None of its tracks are shared yet.",
    membersHead: "Members",
    roleOwnerYou: "Owner, you",
    roleOwner: "Owner",
    roleMemberYou: "Member, you",
    roleMember: "Member",
    membersNote:
      "Removing someone takes their shared songs off the crew board. Making someone the owner hands them invites, columns and the crew settings; you become a member. Both ask you to confirm.",
    invitesHead: "Open invite codes",
    noInvites: "No open invite code. A new one is valid 7 days, for up to 10 people.",
    inviteLine: (uses: number, max: number, date: string) => `${uses} of ${max} used, expires ${date}`,
    invitesNote:
      "Valid 7 days, up to 10 people. They also need their email added to the crew's sign-in list first (Supabase dashboard, Authentication, Users).",
    youShare: (n: number) => `You share ${n} song${plural(n, "", "s")}`,
    shareLine: (role: string, sync: string) => `${role}, ${sync}. Share more by selecting songs in Songs.`,
    syncedLower: (when: string) => `synced ${when}`,
    syncingLower: "syncing",
    notSyncedLower: "not synced yet",
    syncFailed: "sync failed",
    showSongs: (n: number) => `Show the ${n} song${plural(n, "", "s")}`,
    hideSongs: "Hide the songs",
    account: "Account",
    signedIn: "Signed in on this computer.",
    addCrew: "Add a crew",
    anotherSub: "With an invite code, or a new crew of your own.",
    leaveOrDelete: "Leave or delete",
    leaveTitle: "Leave this crew",
    leaveSub: "Your shared songs come off its board. Your own library is untouched.",
  },
  {
    title: "Crew",
    members: (n: number) => `${n} membre${plural(n, "", "s")}`,
    crewBoard: "Sons",
    crewReleases: "Sorties",
    crewMembers: "Membres",
    crewSettings: "Réglages du crew",
    pages: "Pages du crew",
    activeCrew: "Crew actif",
    syncProblem: "Problème de synchro",
    synced: "Synchronisé",
    notSynced: "Pas encore synchronisé",
    notInCrew: "Tu n'es dans aucun crew. Connecte-toi et rejoins-en un dans Réglages → Crew.",
    ownerOnly: "C'est la personne propriétaire du crew qui gère ça.",
    view: "Vue",
    board: "Tableau",
    list: "Liste",
    table: "Table",
    onRelease: (title: string) => `Sur ${title}`,
    onReleaseOut: (title: string, date: string) => `Sur ${title}, sortie le ${date}`,
    stalled: (n: number, weeks: number) => `${n} à l'arrêt depuis ${weeks} semaines ou plus`,
    anyoneYou: "Tout le monde peut déplacer une carte. C'est toi qui modifies les colonnes.",
    anyoneOwner: "Tout le monde peut déplacer une carte. La personne propriétaire modifie les colonnes.",
    you: "toi",
    formerMember: "un ancien membre",
    releasesIntro: "Les sorties partagées avec le crew. Partage les tiennes depuis leur page dans Sorties.",
    noReleases: "Aucune sortie partagée pour l'instant. Ouvre une des tiennes dans Sorties et clique sur «\u202fPartager avec\u202f» ton crew.",
    sharedBy: (kind: string, who: string) => `${kind}, partagé par ${who}.`,
    outPast: (date: string) => `Sortie depuis le ${date}.`,
    number: "N°",
    song: "Son",
    stage: "Étape",
    noTracks: "Aucun de ses morceaux n'est encore partagé.",
    membersHead: "Membres",
    roleOwnerYou: "Propriétaire, toi",
    roleOwner: "Propriétaire",
    roleMemberYou: "Membre, toi",
    roleMember: "Membre",
    membersNote:
      "Retirer quelqu'un enlève ses sons partagés du tableau du crew. Passer la propriété à quelqu'un lui donne les invitations, les colonnes et les réglages du crew ; tu deviens membre. Les deux demandent une confirmation.",
    invitesHead: "Codes d'invitation ouverts",
    noInvites: "Aucun code d'invitation ouvert. Un nouveau code est valable 7 jours, pour 10 personnes au plus.",
    inviteLine: (uses: number, max: number, date: string) => `${uses} sur ${max} utilisé${plural(uses, "", "s")}, expire le ${date}`,
    invitesNote:
      "Valable 7 jours, 10 personnes au plus. Il faut aussi que leur email soit d'abord ajouté à la liste de connexion du crew (tableau de bord Supabase, Authentication, Users).",
    youShare: (n: number) => `Tu partages ${n} son${plural(n, "", "s")}`,
    shareLine: (role: string, sync: string) => `${role}, ${sync}. Partages-en d'autres en les sélectionnant dans Sons.`,
    syncedLower: (when: string) => `synchronisé ${when}`,
    syncingLower: "synchro en cours",
    notSyncedLower: "pas encore synchronisé",
    syncFailed: "la synchro a échoué",
    showSongs: (n: number) => `Voir ${plural(n, "le son", `les ${n} sons`)}`,
    hideSongs: "Masquer les sons",
    account: "Compte",
    signedIn: "Connecté sur cet ordi.",
    addCrew: "Ajouter un crew",
    anotherSub: "Avec un code d'invitation, ou un nouveau crew à toi.",
    leaveOrDelete: "Quitter ou supprimer",
    leaveTitle: "Quitter ce crew",
    leaveSub: "Tes sons partagés quittent son tableau. Ta bibliothèque n'est pas touchée.",
  },
);

type CrewView = "crewBoard" | "crewReleases" | "crewMembers" | "crewSettings";

const CARD = "rounded border border-rule bg-panel shadow-plate";
const H2 = "font-display text-[22px] font-semibold uppercase leading-[26px] tracking-[0.01em] text-cream";
const NOTE = "text-[13px] leading-5 text-engrave";
const ERROR = "rounded border border-missing/40 bg-missing/10 px-3 py-2 text-[13px] text-red-300";

export function useIsCrewOwner(): boolean {
  return useCrewStore((s) => s.crews.find((c) => c.id === s.activeCrewId)?.role === "owner");
}

/** "Feb 5", with the year when it isn't this one. */
function shortDate(ms: number): string {
  const d = new Date(ms);
  return d.toLocaleDateString(locale(), { month: "short", day: "numeric", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
}

/** A release's day (YYYY-MM-DD) as local midnight. */
const dayMs = (day: string) => new Date(`${day}T00:00:00`).getTime();

/** The frame of every crew page: "Crew", which crew this is (a switch when
 * you are in several), how many members, its sync light and, for a member,
 * the way out; then the pages as tabs under the header. `fill`: the page
 * scrolls inside itself (the board) instead of as a whole. */
function CrewFrame({ actions, fill = false, children }: { actions?: ReactNode; fill?: boolean; children: ReactNode }) {
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  const inCrew = useInCrew();
  const owner = useIsCrewOwner();
  const crews = useCrewStore((s) => s.crews);
  const activeCrewId = useCrewStore((s) => s.activeCrewId);
  const selectCrew = useCrewStore((s) => s.selectCrew);
  const members = useCrewStore((s) => s.members.length);
  const sync = useCrewStore((s) => s.sync.kind);
  const t = tr(T);
  const active = crews.find((c) => c.id === activeCrewId);
  const shell = `flex min-w-0 flex-1 flex-col pl-6 pr-12 pt-8 ${fill ? "gap-4 overflow-hidden pb-4" : "gap-6 overflow-y-auto pb-8"}`;
  if (!inCrew || !active) {
    return (
      <div className={shell}>
        <PageHeader title={t.title} />
        <p className="text-sm text-engrave">{t.notInCrew}</p>
      </div>
    );
  }
  const light = sync === "error" ? "var(--color-missing)" : sync === "synced" ? "var(--color-ok)" : "var(--color-engrave)";
  const state = sync === "error" ? t.syncProblem : sync === "synced" ? t.synced : t.notSynced;
  const count = members > 0 ? t.members(members) : "";
  const tabs = crewTabs(view, owner) as CrewView[];
  return (
    <div className={shell}>
      <div className="flex shrink-0 flex-col gap-6">
        <PageHeader
          title={t.title}
          sub={
            <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              {crews.length > 1 ? (
                <span className="flex items-center gap-2">
                  <select
                    value={active.id}
                    onChange={(e) => void selectCrew(e.target.value)}
                    aria-label={t.activeCrew}
                    className="max-w-[220px] truncate rounded border border-rule-strong bg-well px-2 py-1 text-[13px] text-cream"
                  >
                    {crews.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  {count}
                </span>
              ) : (
                <span>{[active.name, count].filter(Boolean).join(", ")}</span>
              )}
              <span className="inline-flex items-center gap-1.5 text-[13px] text-engrave">
                <StatusDot color={light} size={7} />
                {state}
              </span>
              {!owner && <LeaveCrewButton className="text-[13px] text-engrave underline underline-offset-2 hover:text-cream" />}
            </span>
          }
          actions={actions}
        />
        <Tabs label={t.pages} value={view as CrewView} onChange={(id) => setView(id as View)} tabs={tabs.map((id) => ({ id, label: t[id] }))} />
      </div>
      {children}
    </div>
  );
}

function OwnerOnly() {
  return <p className="text-sm text-engrave">{tr(T).ownerOnly}</p>;
}

/** The crew's songs: the same board / list / table as yours, over what the
 * crew shares, in the crew's columns. The owner edits columns; anyone moves
 * cards. */
export function CrewBoardView() {
  const inCrew = useInCrew();
  const owner = useIsCrewOwner();
  const source = useCrewSource();
  const view = usePipelineView((s) => s.view.crew);
  const setView = usePipelineView((s) => s.setView);
  const setQuery = usePipelineView((s) => s.setQuery);
  const songs = useCrewStore((s) => s.songs);
  const releases = useCrewStore((s) => s.releases);
  const t = tr(T);
  const p = tr(T_PIPELINE);
  if (!inCrew) return <CrewFrame>{null}</CrewFrame>;
  const onBoard = new Set(songs.map((s) => s.id));
  const legend = sortCrewReleases(releases, localDay(Date.now()))
    .filter((r) => r.song_ids.some((id) => onBoard.has(id)))
    .slice(0, 3);
  const stalled = songs.filter((s) => crewStalledWeeks(s) !== null).length;
  return (
    <CrewFrame
      fill
      actions={
        <>
          <label className="flex h-9 w-56 items-center gap-2 rounded border border-rule bg-well px-2.5 text-engrave focus-within:border-cream">
            <Search size={13} aria-hidden />
            <input
              type="search"
              value={source.query}
              onChange={(e) => setQuery("crew", e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setQuery("crew", "")}
              placeholder={p.filterPlaceholder}
              aria-label={p.filterLabel}
              className="min-w-0 flex-1 bg-transparent text-[13px] text-cream placeholder:text-engrave focus:outline-none"
            />
          </label>
          <ViewSwitch<PipelineViewKind>
            label={t.view}
            value={view}
            onChange={(v) => setView("crew", v)}
            options={[
              { id: "board", label: t.board, icon: <SquareKanban size={14} aria-hidden /> },
              { id: "list", label: t.list, icon: <List size={14} aria-hidden /> },
              { id: "table", label: t.table, icon: <Table2 size={14} aria-hidden /> },
            ]}
          />
        </>
      }
    >
      <PipelineSourceProvider value={source}>
        <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-body">
          {legend.map((r) => (
            <span key={r.id} className="flex min-w-0 items-center gap-2">
              <CoverTile album={{ title: r.title, color: r.color ?? "var(--color-engrave)" }} size={20} />
              <span className="truncate">{r.release_date ? t.onReleaseOut(r.title, shortDate(dayMs(r.release_date))) : t.onRelease(r.title)}</span>
            </span>
          ))}
          {stalled > 0 && (
            <span className="flex items-center gap-2">
              <StatusDot color="var(--color-warn)" size={7} glow={false} />
              {t.stalled(stalled, Math.floor(STALLED_DAYS / 7))}
            </span>
          )}
          <span className="ml-auto flex flex-wrap items-center gap-3">
            <span className="text-engrave">{owner ? t.anyoneYou : t.anyoneOwner}</span>
            <AddColumn plain />
          </span>
        </div>
        {source.scoped && (
          <div className="flex shrink-0 items-center gap-2 text-[13px] text-engrave">
            <span className="text-cream">{source.scoped.label}</span>
            <button type="button" onClick={source.scoped.clear} className="underline underline-offset-2 hover:text-cream">
              {p.showAll}
            </button>
          </div>
        )}
        {source.query && (
          <div className="flex shrink-0 items-center gap-2 text-[13px] text-engrave">
            <span>{p.matching(source.shown, source.total)}</span>
            <button type="button" onClick={() => setQuery("crew", "")} className="underline underline-offset-2 hover:text-cream">
              {p.clear}
            </button>
          </div>
        )}
        {view === "table" ? <PipelineTable /> : <div className="flex min-h-0 flex-1 flex-col">{view === "list" ? <PipelineList /> : <PipelineBoard />}</div>}
      </PipelineSourceProvider>
    </CrewFrame>
  );
}

const TH = "border-b border-rule-strong px-2.5 py-2.5 text-left font-mono text-[10.5px] font-normal uppercase tracking-[0.14em] text-engrave";
const TD = "border-b border-rule px-2.5 py-2.5 align-middle";

/** Releases the crew shares: everyone sees them, only their owner edits them (in the app's Releases). */
export function CrewReleasesView() {
  const inCrew = useInCrew();
  const releases = useCrewStore((s) => s.releases);
  const songs = useCrewStore((s) => s.songs);
  const members = useCrewStore((s) => s.members);
  const userId = useCrewStore((s) => s.userId);
  if (!inCrew) return <CrewFrame>{null}</CrewFrame>;
  const t = tr(T);
  const r = tr(T_RELEASE);
  const who = (id: string) => (id === userId ? t.you : (members.find((m) => m.user_id === id)?.display_name ?? t.formerMember));
  const today = localDay(Date.now());
  const list = sortCrewReleases(releases, today);
  const when = (day: string | null) => {
    if (!day) return r.noDate;
    const ms = dayMs(day);
    const date = new Date(ms).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });
    const away = Math.round((ms - dayMs(today)) / 864e5);
    return away < 0 ? t.outPast(date) : r.outOn(date, r.inDays(away));
  };
  return (
    <CrewFrame>
      <p className="text-sm text-body">{list.length === 0 ? t.noReleases : t.releasesIntro}</p>
      {list.map((rel) => {
        const tracks = releaseTracks(rel, songs);
        const done = tracks.filter((s) => isFinished(s.stage ?? undefined)).length;
        return (
          <section key={rel.id} aria-label={rel.title} className="flex max-w-3xl flex-col gap-4">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <CoverTile album={{ title: rel.title, color: rel.color ?? "var(--color-engrave)" }} size={56} />
              <div className="min-w-0 flex-1 basis-64">
                <h2 className={`${H2} truncate`}>{rel.title}</h2>
                <div className="text-sm text-body">
                  {t.sharedBy(kindLabel(rel.kind), who(rel.owner_id))} {when(rel.release_date)}
                </div>
              </div>
              <div className="w-56 shrink-0">
                <Progress label={r.tracksFinished} value={done} total={tracks.length} />
              </div>
            </div>
            {tracks.length === 0 ? (
              <p className={NOTE}>{t.noTracks}</p>
            ) : (
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr>
                    <th className={`${TH} w-14`}>{t.number}</th>
                    <th className={TH}>{t.song}</th>
                    <th className={`${TH} w-48`}>{t.stage}</th>
                  </tr>
                </thead>
                <tbody>
                  {tracks.map((s, i) => {
                    const stage = statusInfo(s.stage ?? undefined);
                    return (
                      <tr key={s.id}>
                        <td className={`${TD} font-mono text-xs text-engrave`}>{i + 1}</td>
                        <td className={`${TD} font-semibold text-cream`}>{s.title}</td>
                        <td className={`${TD} text-[13px] text-body`}>
                          <span className="flex items-center gap-2">
                            <StatusDot color={stage.color} size={7} glow={false} />
                            {stage.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        );
      })}
    </CrewFrame>
  );
}

/** A card's heading with its count: "MEMBERS 2". */
function CardHead({ title, count, children }: { title: string; count?: number; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-5 py-3.5">
      <h2 className={H2}>
        {title}
        {count !== undefined && <span className="ml-2.5 font-mono text-xs font-normal tracking-normal text-engrave">{count}</span>}
      </h2>
      {children}
    </div>
  );
}

/** One line of a settings card: what it is on the left, its action on the right. */
function Row({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule px-5 py-4 last:border-b-0">
      <div className="min-w-0 flex-1 basis-64">
        <div className="truncate text-sm font-medium text-cream">{title}</div>
        {sub && <div className="mt-0.5 text-[13px] text-body">{sub}</div>}
      </div>
      {children}
    </div>
  );
}

/** Owner: who is in the crew (hand it over, remove someone) and its open invite codes. */
export function CrewMembersView() {
  const inCrew = useInCrew();
  const owner = useIsCrewOwner();
  if (!inCrew) return <CrewFrame>{null}</CrewFrame>;
  return <CrewFrame>{owner ? <MembersAndInvites /> : <OwnerOnly />}</CrewFrame>;
}

function MembersAndInvites() {
  const members = useCrewStore((s) => s.members);
  const userId = useCrewStore((s) => s.userId);
  const crewId = useCrewStore((s) => s.activeCrewId);
  const crewName = useCrewStore((s) => s.crews.find((c) => c.id === s.activeCrewId)?.name ?? "");
  const invites = useCrewStore((s) => s.invites);
  const transferOwnership = useCrewStore((s) => s.transferOwnership);
  const removeMember = useCrewStore((s) => s.removeMember);
  const loadInvites = useCrewStore((s) => s.loadInvites);
  const createInvite = useCrewStore((s) => s.createInvite);
  const revokeInvite = useCrewStore((s) => s.revokeInvite);
  const people = useAction();
  const codes = useAction();
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    void loadInvites().catch(() => {});
  }, [crewId, loadInvites]);
  const t = tr(T);
  const c = tr(T_CREW_PANEL);
  const copy = (code: string) =>
    void navigator.clipboard?.writeText(inviteMessage(code, crewName)).then(() => {
      setCopied(code);
      setTimeout(() => setCopied(null), 1200);
    });
  // A new code joins the list: createInvite reloads it.
  const create = () => void codes.run(createInvite);
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-3">
        <section className={CARD}>
          <CardHead title={t.membersHead} count={members.length} />
          {members.map((m) => {
            const me = m.user_id === userId;
            const role = m.role === "owner" ? (me ? t.roleOwnerYou : t.roleOwner) : me ? t.roleMemberYou : t.roleMember;
            return (
              <Row key={m.user_id} title={m.display_name} sub={role}>
                {!me && (
                  <>
                    <ConfirmButton
                      label={c.makeOwner}
                      confirmLabel={c.makeOwnerConfirm(m.display_name)}
                      onConfirm={() => void people.run(() => transferOwnership(m.user_id))}
                      disabled={people.busy}
                      className={`${btnSm} disabled:opacity-40`}
                    />
                    <ConfirmButton
                      label={c.remove}
                      confirmLabel={c.removeConfirm(m.display_name)}
                      onConfirm={() => void people.run(() => removeMember(m.user_id))}
                      disabled={people.busy}
                      className={`${btnDangerSm} disabled:opacity-40`}
                    />
                  </>
                )}
              </Row>
            );
          })}
        </section>
        {people.error && (
          <div role="alert" className={ERROR}>
            {people.error}
          </div>
        )}
        <p className={NOTE}>{t.membersNote}</p>
      </div>

      <div className="flex flex-col gap-3">
        <section className={CARD}>
          <CardHead title={t.invitesHead} count={invites.length}>
            <button onClick={create} disabled={codes.busy} className={`${btnSm} gap-1.5 disabled:opacity-40`}>
              <Plus size={13} aria-hidden /> {c.newInvite}
            </button>
          </CardHead>
          {invites.length === 0 && <p className="px-5 py-4 text-[13px] text-engrave">{t.noInvites}</p>}
          {invites.map((i) => (
            <div key={i.code} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule px-5 py-4 last:border-b-0">
              <code className="font-mono text-sm tracking-[0.18em] text-cream">{i.code}</code>
              <span className="min-w-0 flex-1 basis-48 text-[13px] text-body">{t.inviteLine(i.uses, i.max_uses, shortDate(Date.parse(i.expires_at)))}</span>
              <button onClick={() => copy(i.code)} className={`${btnSm} gap-1.5`}>
                {copied === i.code ? <Check size={13} aria-hidden /> : <ClipboardCopy size={13} aria-hidden />}
                {copied === i.code ? c.messageCopied : c.copyMessage}
              </button>
              <ConfirmButton
                label={c.revoke}
                confirmLabel={c.revokeConfirm}
                onConfirm={() => void codes.run(() => revokeInvite(i.code))}
                disabled={codes.busy}
                className={`${btnDangerSm} disabled:opacity-40`}
              />
            </div>
          ))}
        </section>
        {codes.error && (
          <div role="alert" className={ERROR}>
            {codes.error}
          </div>
        )}
        <p className={NOTE}>{t.invitesNote}</p>
      </div>
    </div>
  );
}

/** Owner: what you share, the crew's name and yours in it, your account, the way out. */
export function CrewSettingsView() {
  const inCrew = useInCrew();
  const owner = useIsCrewOwner();
  if (!inCrew) return <CrewFrame>{null}</CrewFrame>;
  return (
    <CrewFrame>
      {owner ? (
        <div className="flex max-w-3xl flex-col gap-6">
          <Sharing />
          <Names />
          <Account />
          <section className="flex flex-col gap-3">
            <h2 className={H2}>{tr(T).leaveOrDelete}</h2>
            <div className={CARD}>
              <Row title={tr(T).leaveTitle} sub={tr(T).leaveSub}>
                <LeaveCrewButton className={btnDangerSm} />
              </Row>
              <DeleteCrew />
            </div>
          </section>
        </div>
      ) : (
        <OwnerOnly />
      )}
    </CrewFrame>
  );
}

/** How many songs you share here, the sync state (and why nothing syncs), your rows on the server. */
function Sharing() {
  const crewId = useCrewStore((s) => s.activeCrewId);
  const userId = useCrewStore((s) => s.userId);
  const role = useCrewStore((s) => s.crews.find((c) => c.id === s.activeCrewId)?.role);
  const sync = useCrewStore((s) => s.sync);
  const songs = useCrewStore((s) => s.songs);
  const syncNow = useCrewStore((s) => s.syncNow);
  const setShared = useCrewStore((s) => s.setShared);
  const projects = useAppStore((s) => s.projects);
  const workspace = useAppStore((s) => s.workspace);
  const scanning = useAppStore((s) => s.scanning);
  const demoMode = useAppStore((s) => s.demoMode);
  const workspaceWritable = useAppStore((s) => s.workspaceWritable);
  const hasFolders = useAppStore((s) => s.settings.watchedFolders.length > 0);
  const [shown, setShown] = useState(false);
  const { busy, error, run } = useAction();
  const t = tr(T);
  const c = tr(T_CREW_PANEL);
  const scope = crewId && userId ? { crewId, userId } : null;
  const sharedCount = scope ? Object.values(workspace.songs).filter((m) => sharedHere(m, scope)).length : 0;
  const note = syncNote({ demoMode, workspaceWritable, hasFolders, sharedCount });
  // Only meaningful once a scan has found something (an empty list could be a failed scan).
  const orphans = scope && projects.length > 0 && !scanning ? orphanedShares(projects, workspace, scope) : [];
  // On sample data the workspace isn't yours: every row would look unknown.
  const rows = scope && !demoMode ? myServerShares(songs, workspace, scope).length : 0;
  // Within the day, formatRelative says "today": say "just now".
  const syncLine =
    sync.kind === "syncing"
      ? t.syncingLower
      : sync.kind === "synced"
        ? t.syncedLower(formatRelative(sync.atMs) === formatRelative(Date.now()) ? c.justNow : formatRelative(sync.atMs))
        : sync.kind === "error"
          ? t.syncFailed
          : t.notSyncedLower;
  const extra = sync.kind === "synced" ? (sync.skipped ? c.refused(sync.skipped).replace(/^ · /, "") : "") + pushLimitNote(sync.overLimit, sync.releasesOverLimit) : "";
  return (
    <section className={`${CARD} flex flex-col gap-3 px-5 py-4`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-w-0 flex-1 basis-72">
          <h2 className={H2}>{t.youShare(sharedCount)}</h2>
          <p className="mt-1 text-[13px] text-body">{t.shareLine(role === "owner" ? c.owner : c.member, syncLine)}</p>
        </div>
        <button onClick={() => void run(syncNow)} disabled={busy || demoMode} title={c.syncNow} aria-label={c.syncNow} className={`${btnQuietSm} disabled:opacity-40`}>
          <RefreshCw size={14} aria-hidden className={sync.kind === "syncing" ? "motion-safe:animate-spin" : ""} />
        </button>
        {rows > 0 && (
          <button onClick={() => setShown(!shown)} aria-expanded={shown} className={btnSm}>
            {shown ? t.hideSongs : t.showSongs(rows)}
          </button>
        )}
      </div>
      {sync.kind === "error" && (
        <div role="alert" className={ERROR}>
          {sync.message}
        </div>
      )}
      {extra && <p className="text-[13px] text-body">{extra}</p>}
      {note && (
        <div role="status" className="flex items-center gap-2.5 rounded border border-rule bg-well px-3 py-2 text-[13px] text-body">
          <StatusDot color="var(--color-warn)" size={7} glow={false} />
          <span className="min-w-0 flex-1">{note}</span>
        </div>
      )}
      {orphans.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 rounded border border-rule bg-well px-3 py-2 text-[13px] text-body">
          <StatusDot color="var(--color-warn)" size={7} glow={false} />
          <span className="min-w-0 flex-1 basis-64">{c.orphans(orphans.length)}</span>
          <button onClick={() => setShared(orphans, false)} className={btnSm}>
            {c.stopSharingThem(orphans.length)}
          </button>
        </div>
      )}
      <MyServerShares shown={shown} />
      {error && (
        <div role="alert" className={ERROR}>
          {error}
        </div>
      )}
    </section>
  );
}

/** The crew's name (owner) and my name in it. */
function Names() {
  const active = useCrewStore((s) => s.crews.find((c) => c.id === s.activeCrewId));
  const renameCrew = useCrewStore((s) => s.renameCrew);
  const setDisplayName = useCrewStore((s) => s.setDisplayName);
  const [crewName, setCrewName] = useState(active?.name ?? "");
  const [myName, setMyName] = useState(active?.displayName ?? "");
  const { busy, error, run } = useAction();
  useEffect(() => setCrewName(active?.name ?? ""), [active?.name]);
  useEffect(() => setMyName(active?.displayName ?? ""), [active?.displayName]);
  if (!active) return null;
  const c = tr(T_CREW_PANEL);
  const row = (label: string, value: string, set: (v: string) => void, max: number, current: string, save: (v: string) => Promise<void>) => {
    const changed = !!value.trim() && value.trim() !== current;
    return (
      <form
        className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-rule px-5 py-4 last:border-b-0"
        onSubmit={(e) => {
          e.preventDefault();
          if (changed) void run(() => save(value));
        }}
      >
        <span className="w-48 shrink-0 text-sm text-body">{label}</span>
        <input value={value} onChange={(e) => set(e.target.value)} maxLength={max} aria-label={label} className={`${input} min-w-0 flex-1 basis-56`} />
        <button type="submit" disabled={!changed || busy} className={`${btnSm} disabled:opacity-40`}>
          {c.save}
        </button>
      </form>
    );
  };
  return (
    <div className="flex flex-col gap-3">
      <section className={CARD}>
        {active.role === "owner" && row(c.crewNameLabel, crewName, setCrewName, 80, active.name, renameCrew)}
        {row(c.yourNameLabel, myName, setMyName, 60, active.displayName, setDisplayName)}
      </section>
      {error && (
        <div role="alert" className={ERROR}>
          {error}
        </div>
      )}
    </div>
  );
}

/** Your email and Sign out; join or create another crew. */
function Account() {
  const email = useCrewStore((s) => s.email);
  const signOut = useCrewStore((s) => s.signOut);
  const full = useCrewStore((s) => s.crews.length >= MAX_CREWS);
  const [adding, setAdding] = useState(false);
  const t = tr(T);
  const c = tr(T_CREW_PANEL);
  return (
    <section className="flex flex-col gap-3">
      <h2 className={H2}>{t.account}</h2>
      <div className={CARD}>
        <Row title={email ?? ""} sub={t.signedIn}>
          <button onClick={() => void signOut()} className={btnSm}>
            {c.signOut}
          </button>
        </Row>
        <Row title={c.another} sub={full ? c.maxCrews : t.anotherSub}>
          <button onClick={() => setAdding(!adding)} disabled={full} aria-expanded={adding} className={`${btnSm} disabled:opacity-40`}>
            {adding ? c.cancel : t.addCrew}
          </button>
        </Row>
        {adding && (
          <div className="border-t border-rule px-5 py-4">
            <CreateOrJoin another onDone={() => setAdding(false)} />
          </div>
        )}
      </div>
    </section>
  );
}
