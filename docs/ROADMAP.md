# Hivo (formerly FL Manager): Roadmap and status

> Status as of **1 December 2026** (v0.8.3 released; next steps in section 8). Hard rules for any work: [GUARDRAILS.md](GUARDRAILS.md). This replaces the original vision document: the vision and principles are kept, and every feature now says where it stands. Written to be read aloud or pasted into a chat.

---

## 1. Where we are, in one minute

- **What it is.** A desktop app (Mac and Windows) that watches the crew's music project folders and follows every song from the first session to release and promotion, with a web dashboard for the crew and an Android phone app for notes, lyrics, ideas and voice memos.
- **Releases.** **v0.8.3** is the latest (2026-11-29). Two releases shipped after 0.8.1: **0.8.2** (2026-11-26: Windows detection of FL, plugins and project folders outside the defaults; a plugin-folders section in Settings; folders whose projects are nested deeper than four levels; network shares pointed at the mapped drive; linking a DAW folder by hand when detection finds nothing) and **0.8.3** (separate pipelines, per-card colours, deleting a song, the Duplicates and Leftovers screens, tags across a selection, draggable side panels, and a crewmate's move no longer refiling your own board). Installers: Mac universal .dmg, Windows setup .exe and the Android APK from the website, and the Android app on **Google Play (Production since 2026-11-12)**. Installed apps update themselves (signed updates from the Supabase `releases` bucket); website APKs show an update banner; Play installs update through Play. A version tag builds everything on the self-hosted Mac; the release job can also upload the AAB to Play as an internal-testing draft once the service account is set up (`docs/PLAY-CONSOLE.md` §4).
- **Release cadence:** no release per small fix. Fixes wait on `main` and ship together when a step is done; a patch release only for something that breaks installed apps.
- **Phases.** Phase 0, 1a, 1b, 1c and 1d are built (checklist in section 7). One human item remains: the crew pitch (in progress, outside the repo).
- **What's next: section 8.** The November 2026 plan (`docs/NOVEMBER-PLAN.md`, now in git history) is finished except two backlog items:
  - **Parts A, A2 and B** are done (the mobile companion shipped through 0.7.x).
  - **Part C:** C1 (delete a crew, owner tools on the website), C4 (stage log and the Pace block) and C5 ("In your prods" in Downloads and AIFF) shipped. Left: **C2** (a guided stems export) and **C3** (per-distributor formats, waiting on the list of distributors the crew uses).
  - **Review round 4** (`docs/REVIEW-2026-11.md`): the BREAKS items and the most useful leftovers are fixed; what is still open is listed there (the full review is in git history).
- **On `main`, not released yet (2026-12-01):** three fixes to the same assumption — that a library is a flat `Projects/<Song>/` folder.
  - **#250:** the scan no longer loses songs in a nested tree. A folder named `Backup`, `User Library` or `Templates` ANYWHERE above a song used to take it out of the library without a word; FL, Ableton and REAPER mixdowns in a `Rendered/` folder now count; the export folder is read six levels deep instead of three; samples are looked for five levels inside the song's folder instead of three.
  - **#251:** the Leftovers screen finds orphaned folders below the first level. It could only ever see direct children of a linked folder, so it found nothing for anyone whose folders are nested — the case it exists for. A security review of the fix caught it offering a LIVE song's vocal takes for deletion when the project sat in a subfolder; that and three more holes are closed, each with a test.
  - **#252:** `.mcp.json` pins the Supabase MCP server to Hivo's own project.
- **On `main`, not released yet (2026-12-31): the V2 redesign** (#284-#296, from the Claude Design handoff; nothing tagged). Every screen was rebuilt on the same model and the same data:
  - **A new menu** (Home, Songs, Releases, Launch Kit, Crew; then Inbox, Digger, People, Cleanup, Insights; then Settings, Feedback) with one search field for songs, releases and people. The shared tab bar is gone.
  - **Home** says what needs you for the next dated release first; **Songs** is one page with List / Board / Table, one row of filters, a drawer and a full song page; **Releases** has List / Dates and a release page with Tracks, a run sheet of four posts and Details; **Launch Kit** is a hub and a kit in seven steps; **Settings** is six pages; **Crew** is one frame for its four pages; the **phone app** has Capture / Library and a bottom dock.
  - **New with it:** attach the final cover (checked: JPG or PNG, RGB, square, 3000 px or more), who does each kit step in a crew (shown on the crew card; migration `20261231000000_kit_assignees.sql` pushed 2026-12-31), a prod added on the phone from a YouTube link, and "Send to phone" for a kit's shorts and captions (shared from the phone through Android's share sheet; Hivo still never posts).
  - **Checked by tests and builds only** (desktop, website, phone, Rust, database, the phone-sync end-to-end script). Not yet seen: the app inside Tauri (the cover picker, real folders, a render), the French on screen, the phone app on a device (share sheet, a YouTube link shared from YouTube), two real crew accounts. Do that pass before tagging.
  - The design system artifact was re-synced from `main@d524a62`.
- **Owner actions outstanding:**
  - the 0.8.3 AAB has to be uploaded to Google Play by hand (the workflow only drafts internal-testing uploads);
  - **`VITE_OPERATOR_NAME`** (and optionally `VITE_OPERATOR_ADDRESS`) and **`VITE_CONTACT_EMAIL`** in Vercel. The privacy policy falls back to "made and run by its developer, an individual", so an unset value looks fine on the page and cannot be checked from the repo. It is a GDPR obligation;
  - recheck Play's Data safety answers for the phone mini player (an embedded third-party player).
  - **redeploy the website** before the next release: the live privacy policy does not yet say what "Send to phone" copies to the phone or that kit step assignments are shared with the crew (checked on the live page 2026-12-31; the text is on `main` in `web/src/privacyCopy.ts`);
  - a device pass of the V2 redesign (list above) before any tag.

---

## 2. State of the codebase

- **Main branch** is green. Everything below marked "ready" is merged.
- **Stack:**
  - desktop: Tauri 2 (Rust backend) with React 19, TypeScript, Zustand and Tailwind;
  - web dashboard: Vite on Vercel;
  - phone app: Expo / React Native (Android), syncing with the desktop over the local Wi-Fi only;
  - crew backend: Supabase in the EU (Ireland).
- **Tests** (as of 2026-12-01, measured on `main`):
  - 527 unit tests for the app logic;
  - 361 Rust tests (scanning, files, audio, AI, Digger, leads, lookups, phone sync);
  - 326 phone app tests (pairing, encryption, sync, notes, build plugins);
  - 227 database tests covering crew rules, privacy, limits, stage versions, crew columns, the releases bucket and the feedback form.
  - Both builds are clean; CI runs all of it on every PR, plus npm and cargo audits.
- **Pull requests:** 239 merged, none open. The BandLab sketch import draft (#143) was closed: its desktop receiving side shipped in phase B step 4 (0.7.0).
- **Live:**
  - crew website: https://www.hi-vo.fr, with `/download/mac`, `/download/windows`, `/download/android` and the privacy policy (`/en/privacy`, `/fr/privacy`);
  - Google Play: app "Hi-Vo" (`fr.hivo.mobile`) live in **Production** since 2026-11-12; each new version is promoted by hand;
  - installers and update manifest: the public Supabase `releases` bucket, plus GitHub releases (public repo);
  - sign-in emails: sent through Brevo from the hi-vo.fr domain (Supabase custom SMTP);
  - Claude Design project "fl-Manager": holds the synced components, in the Hivo / System 02 look.
- **Free stack, by choice:**
  - Gemini free tier for AI text;
  - Cloudflare Workers AI (free) for cover concepts;
  - YouTube Data API (free quota) for the Digger; Spotify Web API (free app credentials) and keyless MusicBrainz, Deezer and iTunes for People profiles;
  - ffmpeg on your own computer for video;
  - Supabase and Vercel free tiers;
  - no paid APIs.

---

## 3. Features: what's ready, what's in progress, what's blocked, what's only an idea

### Ready to use (merged)

**Your songs, from any DAW**
- Scans your project folders for FL Studio, Ableton Live, REAPER and Studio One, and reads tempo, plugins, samples and track names from inside them. Pro Tools, Cubase and Bitwig projects are listed and tracked, but their files are closed formats, so nothing is read from inside.
- Groups everything that belongs to a song: backups, mixdowns, recorded takes and stems.
- If you rename or move a project, the song keeps its stage, notes and credits.
- **Library:** a folder tree on the left (your linked folders and the folders holding several songs) scopes the table, with a breadcrumb. Flags that match what's on disk: "last saved" counts FL's autosaves, the mixdown light compares to that, missing samples are looked up in **Settings → Sample libraries** before being called missing, unreadable projects are flagged.
- **The folder tree works at any depth:** the scan has never had a depth limit, and since #250 nothing about a folder's NAME removes a song from the library either.
- **Housekeeping, evidence only:** **Duplicates** groups songs saved several times over the same material (shared distinctive samples, or the same file saved twice) and shows what they share and how they differ — it never says which to keep and deletes nothing. **Leftovers** lists folders whose song is gone but whose takes and mixdowns are still there, and offers to send them to the Recycle Bin.
- **Delete a song** from the library or its drawer: to the Recycle Bin, never permanently on a drive that has no Recycle Bin, with the folder it leaves behind offered afterwards.
- **Tags across a selection:** add and remove tags on several songs at once.
- Sample data mode, to demo the app without real projects.
- English and French.

**The song panel**
- Stage, key, tags, notes, releases, credits and who it was pitched to.
- A Files view showing where everything lives: project, backups, takes, stems, mixdowns and the Launch Kit folder.
- **Actions:**
  - Open in the right DAW, or reveal in the folder.
  - Save as a new version.
  - Restore a backup.
  - Safely clean old backups (it can only delete files the scan listed as backups).
- **FL Studio only:** render a mixdown from the app, and package a project with all its samples into a zip.

**Seeing the whole picture**
- **Several pipelines**, each with its own columns and colours: tabs switch between them, a card can be dragged from one to another, and hovering a tab mid-drag opens it so the card can be dropped in a chosen column. Each card can be given its own colour and shade, with a legend for what the dots on a card mean.
- **Pipeline** in three views over one model: board, list and table. Rename, add, remove and reorder columns; each column sits on a stage (Creation, Production, Prep, Release, Promotion), so the crew always sees the stage. Hand-sorted cards, one shared filter; the table sorts on its own without touching the board.
- **Dashboard:** a customizable bento (reorder, hide, add, resize; two views per block): song counts, studio activity, stalled songs (no save in 21+ days), the next release, who's on what (in a crew), a health check (missing plugins or samples), a Me / Crew switch. Six optional "tendency" blocks (tempo & key, working hours, your sound, collaborators, song shape, pace), personal only.
- Releases (EPs, albums) with their track lists, and a release calendar with readiness checks.
- **People:** credits, splits and pitches; **Look up profiles** finds a person's Spotify, Apple Music, Deezer, YouTube, socials… with the IDs distributors ask for (MusicBrainz, Deezer, iTunes; Spotify with free app credentials). Stored locally, never shared.

**The Digger (creation stage)**
- Your raw beats (Settings → Beats folders): pick up to 5, Gemini describes what they share (optionally listening to 30 s of each) and finds similar beats on YouTube and the web; "Go deeper" rounds seeded by the picks you like.
- YouTube results play in the app (the official player, framed through the website so it works in the signed app).
- **Saved prods:** "Save to Prods" keeps a link and its facts as a small file in the beats folder; a tab lists them, plays them, matches them to beats you downloaded. An optional converter link opens in your browser. Hivo itself never downloads audio.

**The Launch Kit (the deal-breaker)**
- Fills in the release metadata by itself:
  - title, artists, producers, genre, BPM;
  - key (from the project, or estimated from the mixdown), duration;
  - songwriters and splits from the credits.
- Every field shows where it came from: Detected, Suggested, AI draft, Edited, or Needs you.
- Checks the master against distributor specs (WAV, 44.1 kHz, no clipping).
- Suggests a release date: the first Friday at least 28 days out that doesn't clash with the crew's other drops.
- Finds the hook in the mixdown (the part that comes back most, not just the loudest) and cuts snippets for reels and stories: the hook, a 30 s teaser that builds into it, and an alternate cut. Each says why it was picked ("comes back 3 times").
- Snippet editor: drag a snippet on the waveform, click to place it, type a start time, pick a length (7, 15, 30 or 60 seconds), with a playhead while it plays.
- Renders 9:16 shorts locally with ffmpeg, free, no upload.
- Writes a cover art brief and generates cover concepts with FLUX (free tier).
- **AI layer (optional, Gemini free tier):**
  - drafts captions;
  - reviews every field with a verdict and a confidence score.
  - It never overrides measured values like BPM or duration.
  - Built to stay inside the free tier: when one Gemini model hits its limit or is too slow, it switches to the backup model; a used-up daily quota is skipped; calls are spaced out; and it doesn't re-check a kit that hasn't changed.
- Accept all, edit any field, reset, or do it all by hand.
- Exports a ready folder: metadata (JSON and CSV), a sheet to paste into your distributor, the cover brief, captions, a checklist, the snippets, the shorts and the chosen cover. Opt-in **"Include artist IDs"** adds the credited people's platform IDs.

**The crew (shared, EU-hosted)**
- Sign in with an email code; no passwords.
- Create a crew, invite with a code, join, leave. You can be in up to 10 crews.
- Owners can revoke invite codes and remove members.
- Each song is shared only if you choose to. Only facts travel: title (editable for the crew), stage, BPM, key, tags, credits, dates, "has a mixdown", "kit accepted" and the last save date. Audio, file paths, samples, notes and track names never leave your computer through sharing.
- The optional AI features are the one exception, and say so where they're switched on: the song name, tags, tempo, key, credits and kit text go to Google Gemini (notes only if you turn that on), and a cover prompt goes to Cloudflare.
- Live updates for everyone, including when a song is unshared or someone leaves.
- A crew section in the menu: Crew board and Crew releases for everyone; Members & invites and Crew settings for the owner. A "Join your crew" entry point when you're not in one.
- The crew board is the same board / list / table as yours, in the crew's own columns: the owner renames, adds, removes and reorders them; anyone moves cards. The website shows the same columns and order.
- Share a whole release (and its tracks) at once; the crew sees it in Crew releases and on the website's Releases tab.
- Solo mode: until you're in a crew, crew features stay hidden; the Launch Kit is always there.
- Stage moves never trust anyone's clock: the server keeps a version, and a real clash asks you to choose.
- A song only disappears from the crew when you unshare it, never because a scan missed it.

**The crew website**
- A landing page (what it is, privacy, sign in, download for Mac and Windows), in French and English.
- Once signed in: the crew board (change a stage by dragging), the calendar, and the crew page. Works on a phone.

**Feedback and updates**
- A feedback form in the app (bug / idea / question) that reaches you directly, rate-limited; the red error banner's "Report this" prefills it with paths removed.
- In-app updates (checked at launch and from Settings), with a clear fix when the app runs from a read-only place.

**Design**
- "System 02, built like a rack unit": solid warm greys, engraved labels, LED status lights, one hot orange, condensed caps for titles and buttons.
- Designed in Claude Design and applied across the app and the website.
- The component library is synced back to Claude Design, so new designs there use the real components.

**Brand and installers**
- Hivo name and hive-cell logo everywhere: the app, its icons, the website, the link preview, the sign-in emails.
- Mac (universal) and Windows installers on the website and GitHub. The Mac app isn't notarized, so expect a one-time "Open Anyway" on first launch.

**Notes and lyrics (desktop)**
- Notes on every saved prod, beat and song, in a side panel in the Digger with a preview, section headers (`[Verse 1]`, `[Hook]`) and a syllable count per line. Stored in the workspace, never shared with the crew or sent to the server.

**The phone app (Android)**
- Settings → Phone sync on the desktop (off by default) shows a pairing QR code; the phone scans it once (or the phone's camera opens the pairing link).
- The phone lists your saved prods, beats and songs, and you write notes and lyrics on any of them, offline. They sync with the desktop over the same Wi-Fi, encrypted with the pairing key; a note changed on both sides keeps both copies to merge by hand.
- A saved prod's YouTube link plays in a small player docked above its note ("Play here"), so you can write while it plays; "Open in YouTube" hands it to the YouTube app. YouTube's own embed on its privacy-enhanced host, play only, nothing downloaded.
- Nothing written on the phone goes through Hivo's server.
- APK on the website with an update banner; **live on Google Play in Production since 2026-11-12**. No iOS release for now (tested in the Simulator).

### In progress

- **The crew pitch (Phase 0).** Being written with Claude on the web, outside this repo: what problem it solves for the crew, what it looks like in six months, what you need from them, and the label questions to bring as questions, not answers.
- ✅ **Google Play.** Live in Production (0.8.0, 2026-11-12). Data safety and the foreground-service (microphone) form filled; Play's edge-to-edge warning comes from React Native/AndroidX (recheck at the next Expo upgrade).
- ✅ **Phase B step 4** shipped in 0.7.0: BandLab exports shared to Hivo on the phone, sketch → FL, voice memos, ideas inbox on both sides, the session view.
- ✅ **Launch Kit, the rest of audit §3** (A5-A6, B1-B13: readiness per release, undated releases, modal stack, drawer kept across views, demo strip), closed 2026-10-27.

### Later, on purpose

- ✅ **The Windows installer on a real PC:** used on the owner's PC since 0.7.x; phone pairing there needed the Windows Firewall "Fix it" (0.7.1).

### Decisions waiting on you

- **Apple Developer account (99 USD a year):** would remove the Mac warning (notarization) and is required for TestFlight when the iOS app comes. Not done: free stack.

### Backlog (part C of the November plan, added 2026-10-27)

- ✅ **Deleting a crew** and **owner actions on the website** (C1, 0.7.0).
- **Exporting stems (C2).** FL's command line renders the master only, so the plan is a guided export: the drawer opens the project and shows FL's "Split mixer tracks" steps; Hivo then detects the stems.
- **Distributor-specific export formats (C3).** Waiting on which distributors the crew uses.
- ✅ **The Pace tendency block (C4, 0.8.0):** days per stage from the stage log, where songs stall, what's running long.
- ✅ **"In your prods" for every prod (C5, 0.8.0):** AIFF in beats folders and, as an option, the Downloads folder, with "Move to beats folder".

### Thought about, not built

- **Logic Pro.** Not readable today. The link-preview design mentioned it, so the rendered image lists FL Studio, Ableton Live, REAPER and Pro Tools instead.
- **Render and package for DAWs other than FL Studio.** Today the app tells you where to export in your DAW instead.
- **Phase 2, in full:**
  - **Plugin recommendations:** suggest plugins by stage, knowing what's installed. Today the app knows which plugins each song uses and whether this computer has them.
  - **Hardware awareness:** identify connected interfaces, controllers and synths (USB IDs, MIDI and audio device names).
  - **A "confirm once" studio profile** for what can't be detected (cloud plugins, analog gear).
  - ~~Social publishing straight from the Launch Kit~~: rejected. Posting is a human hand-off (guardrail 2).
  - **Distributor integrations** (push metadata and files instead of re-typing; many distributors only allow manual upload).
- **Money (splits, contracts, rights registration).** Not before the crew actually releases through Hivo (guardrail 4).
- **Release stats** (streams, listeners, revenue): blocked, no free API gives real numbers (guardrail 6). People profiles show Spotify followers only when Spotify shares them with the app.

---

## 4. Vision (unchanged)

- **The crew:** five friends making rap music; three already release on Spotify and Deezer. You run operations: everything around a release that isn't the music itself. The classic killer of small crews is losing track of half-finished songs.
- **The gap:** distributors only touch the finished file. Hivo is plugged into the project while it's being made, so the gap between "song is finished" and "the world hears it" can be one click.
- **The deal-breaker:** the one-click Launch Kit. The project file is the single source of truth that drives everything downstream.

## 5. Product principles (unchanged)

1. Fast by default, never a black box.
2. Every generated field is checked by an AI pass, with visible confidence.
3. Fully editable and fully optional: accept all, edit any field, or do it by hand.
4. Detect what you can, ask once for the rest.
5. Design matters: it should look like it belongs to artists.
6. Focus beats breadth.
7. Learn what's painful before building it.

## 6. Song lifecycle

Every song is in exactly one stage: **Creation** (rough beat and lyrics), **Production** (recording, mixing, mastering), **Prep** (cover, metadata, date, distributor), **Release** (release day), **Promotion** (posts, reels, follow-up). Songs nobody has placed yet are **Unsorted**.

---

## 7. Phase checklist

**Phase 0: stabilize and demo-ready**
- [x] Review the code, fix fragile parts
- [x] Runs cleanly on a fresh machine
- [x] Project folders are configurable, no hardcoded paths
- [x] Repo clean enough to be public (history rewritten 2026-10-25: real names replaced by placeholders, personal email replaced by the GitHub no-reply address, every branch and tag)
- [x] Setup guide
- [x] Polished demo stats
- [ ] Crew pitch (in progress, with Claude on the web, outside this repo)

**Phase 1a: shared crew dashboard**
- [x] Each member's songs visible to the group (opt-in, metadata only, EU)
- [x] Board by stage
- [x] Who's on what, stalled songs (who's on what: counts by name that open the member's songs; no ranking or last-activity times since 2026-11-02, guardrail 3)
- [x] Group stats vs personal stats (Me / Crew switch)
- [x] Release calendar
- [x] Where each song's files live
- [x] **Verified end to end by a human with several accounts** (2026-10-25; guardrail 4.1 lifted)

**Phase 1b: Launch Kit**
- [x] Extract everything possible from the project and the mixdown
- [x] Generate metadata, snippets, release timing, cover brief, captions (plus shorts and cover concepts)
- [x] AI verification on every field, with confidence
- [x] Full edit UI: accept all, edit per field, or manual
- [x] Export a distributor-ready kit (one universal format; per-distributor formats not built)
- [x] **Hand-off into Release** (date saved on accept/export, stage control and "Move to Release" in the kit, relink-safe; audit §3 A1-A4)
- [x] Tested on real songs (hook detection works, 2026-10-25)
- [x] The rest of audit §3 (readiness, undated releases, modals, drawer, demo mode; 2026-10-27)

**Phase 1c: design identity**
- [x] A visual identity for the crew (System 02, Hivo brand)
- [x] Applied across the app and the website
- [x] V2 redesign from the Claude Design handoff: all ten areas (#284-#291) and four of its new features (#292-#295), on `main` 2026-12-31, not released

**Phase 1d: shipping**
- [x] Signed in-app updates, website downloads
- [x] Feedback form
- [x] Android phone app: APK on the website, signed AAB for Google Play (0.6.0)
- [x] Google Play listing live (0.8.0 in Production 2026-11-12, after open testing; Data safety and the foreground-service form filled)
- [x] Windows installer run on a real PC (0.7.x on the owner's PC, 2026-11-09; phone pairing there needed the firewall fix, 0.7.1)

**Mobile companion** (part B of the November 2026 plan)
- [x] Desktop notes on saved prods, beats and songs (step 1)
- [x] Phone sync over the local Wi-Fi, encrypted, nothing on the server (step 2)
- [x] Android app: pairing, lists, offline notes, sync; pairing tested on a real phone (step 3)
- [x] BandLab exports from the phone, sketch → FL, voice memos, ideas inbox, session view (step 4, built 2026-10-27, ships as 0.7.0)

**Phase 2: ecosystem**: not started (see "Thought about, not built").

---

## 8. Next steps

What's left of the November 2026 plan (the plan itself is in git history; parts A, A2, B and C1, C4, C5 are done). Update this list as items close, and tick section 7.

| Item | Size | What it is | Done when |
|---|---|---|---|
| **C2 stems, guided** | S | FL's command line renders the master only (checked), so Hivo can't export stems itself. Instead: an "Export stems" helper in the drawer opens the project and shows the 4 clicks in FL (File → Export → Split mixer tracks) with the song's stems folder ready; Hivo then detects the stems as it does today. | The helper gets a song from "no stems" to stems detected without leaving Hivo's instructions. |
| **C3 per-distributor formats** | M per distributor | `src/lib/distributors.ts`: per distributor the fields, order, limits (title length, genres list, ISRC/UPC rules) and the file layout; the Launch Kit export gets a distributor picker; checks warn on a field that breaks a limit. Generic stays the default. | Needs the owner's answer first (below). |

**Open question:** which distributors does the crew actually use (DistroKid, TuneCore, CD Baby, Amuse, Spinnup, Believe, Ditto, other)? Nothing starts on C3 before the list.

**Left from the V2 redesign handoff (2026-12-31):**
- **A pass on real hardware before tagging**: the desktop app inside Tauri, French on screen, the phone app on a device, two crew accounts. Everything so far was checked by tests and builds.
- **Drawn in the handoff, not built:** the distributor package on the Export step (it is C3, waiting on the distributor list); "Start the 8 others" on the Launch Kit hub; "Start a song" from a saved prod with no matching beat on this computer.
- **The website** has to be redeployed for the privacy text (owner action, section 1).

**Left from the December 2026 cleanup:**
- **Three moderate advisories stay in the phone app's build tooling** (`minimatch` 10, through `@expo/fingerprint`): npm's only fix is Expo 52, a downgrade. They go when Expo moves to `minimatch` 11.0.8 or later. CI now audits `mobile/` at the same level as the desktop and the website (high and above).
- **Expo went from 58.0.19 to 58.0.26** with that audit fix (the phone's type check and tests pass). No Android build was made since: try the APK from the next release on a phone before the Play rollout.
- **Database tests (pgTAP) were only run by CI** during the cleanup: running them on a computer needs Docker and the Supabase CLI.

## 9. Notes for Claude Code

- Read [GUARDRAILS.md](GUARDRAILS.md) and `CLAUDE.md` first: the hard rules, then the commands, rules and where each feature lives.
- Keep paths, credentials and keys out of the code. Only the public Supabase key ships in apps.
- Free stack only; ask before adding anything paid.
- Never change the app identifier (`com.theiaweb.flstudiomanager`): it's where everyone's data lives.
