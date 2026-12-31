// Kits from the computer ("Send to phone" on a Launch Kit, docs/PHONE-SYNC.md
// "Kits for the phone"): the shorts and the caption texts of one song, so
// they can be posted from the phone. The phone asks at each sync what waits
// for it (/v1/kits), reads each short in chunks (/v1/kits/chunk), checks its
// length and SHA-256, then says it has the kit (/v1/kits/ack). Everything
// here is pure: the calls and the file writes are injected.
import { sha256 } from "@noble/hashes/sha2.js";
import { fromB64url } from "./bytes";
import { CancelledError, SyncError } from "./client";

// ---- Limits (paired with src-tauri/src/phone_kits.rs) ----
export const MAX_KIT_FILES = 12;
export const MAX_KIT_FILE_BYTES = 200 * 1024 * 1024;
export const MAX_CAPTION_CHARS = 2200;
export const MAX_KIT_NAME_CHARS = 120;
/** Bytes of a file in one answer (the upload chunk size, the other way). */
export const KIT_CHUNK_BYTES = 393_216;
/** Kits kept on the phone; the oldest goes when a newer one arrives. */
export const MAX_PHONE_KITS = 5;
/** Kits fetched in one sync (the computer holds 10 at most). */
const MAX_KITS_PER_SYNC = 10;

export type KitCaptions = { announce: string; teaser: string; releaseDay: string };

export type KitOfferFile = { index: number; name: string; size: number; sha256: string; durationMs: number | null };

/** A kit waiting on the computer, as listed by /v1/kits. */
export type KitOffer = { id: string; song: string; title: string; queuedAt: number; captions: KitCaptions; files: KitOfferFile[] };

export type PhoneKitFile = { index: number; name: string; size: number; durationMs: number | null; uri: string };

/** A kit on the phone: its shorts in the app's own storage, its captions. */
export type PhoneKit = { id: string; song: string; title: string; from: string; receivedAt: number; captions: KitCaptions; files: PhoneKitFile[] };

const KIT_ID = /^[0-9a-f]{16}$/;
const SHA = /^[0-9a-f]{64}$/;

const line = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const text = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const count = (v: unknown, max: number): number | null => (typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= max ? v : null);

function parseCaptions(v: unknown): KitCaptions {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return { announce: text(o.announce, MAX_CAPTION_CHARS), teaser: text(o.teaser, MAX_CAPTION_CHARS), releaseDay: text(o.releaseDay, MAX_CAPTION_CHARS) };
}

function parseOffer(v: unknown): KitOffer | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.id !== "string" || !KIT_ID.test(o.id) || !Array.isArray(o.files) || o.files.length > MAX_KIT_FILES) return null;
  const files: KitOfferFile[] = [];
  for (const [i, raw] of o.files.entries()) {
    const f = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const size = count(f.size, MAX_KIT_FILE_BYTES);
    // Files are numbered 0…n-1 in order: the index names the file on both sides.
    if (f.index !== i || size === null || typeof f.sha256 !== "string" || !SHA.test(f.sha256)) return null;
    files.push({ index: i, name: line(f.name, MAX_KIT_NAME_CHARS), size, sha256: f.sha256, durationMs: count(f.durationMs, 24 * 3600 * 1000) });
  }
  return {
    id: o.id,
    song: line(o.song, 80),
    title: line(o.title, MAX_KIT_NAME_CHARS),
    queuedAt: count(o.queuedAt, Number.MAX_SAFE_INTEGER) ?? 0,
    captions: parseCaptions(o.captions),
    files,
  };
}

/** The kits in a /v1/kits answer, each one checked; a malformed kit is left
 * out, a malformed answer is null. */
export function parseKitList(raw: unknown): KitOffer[] | null {
  const list = (raw as { kits?: unknown } | null)?.kits;
  if (!Array.isArray(list)) return null;
  return list.slice(0, MAX_KITS_PER_SYNC).flatMap((k) => parseOffer(k) ?? []);
}

/** What was stored on the phone (kits.json), read back the same careful way. */
export function parseStoredKits(raw: string | null): PhoneKit[] {
  if (!raw) return [];
  let list: unknown;
  try {
    list = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  return list.flatMap((v): PhoneKit[] => {
    const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
    if (typeof o.id !== "string" || !KIT_ID.test(o.id) || !Array.isArray(o.files) || o.files.length > MAX_KIT_FILES) return [];
    const files: PhoneKitFile[] = [];
    for (const [i, rawFile] of o.files.entries()) {
      const f = (rawFile && typeof rawFile === "object" ? rawFile : {}) as Record<string, unknown>;
      const size = count(f.size, MAX_KIT_FILE_BYTES);
      if (f.index !== i || size === null || typeof f.uri !== "string") return [];
      files.push({ index: i, name: line(f.name, MAX_KIT_NAME_CHARS), size, durationMs: count(f.durationMs, 24 * 3600 * 1000), uri: f.uri });
    }
    return [
      {
        id: o.id,
        song: line(o.song, 80),
        title: line(o.title, MAX_KIT_NAME_CHARS),
        from: line(o.from, 80),
        receivedAt: count(o.receivedAt, Number.MAX_SAFE_INTEGER) ?? 0,
        captions: parseCaptions(o.captions),
        files,
      },
    ];
  });
}

/** Where the files of a kit go on the phone. */
export type KitSink = {
  /** A new, empty file for this short (an older try is replaced). */
  begin(kitId: string, index: number): Promise<void>;
  append(kitId: string, index: number, bytes: Uint8Array): Promise<void>;
  /** The finished file's address. */
  uri(kitId: string, index: number): string;
  /** Everything of this kit, gone. */
  remove(kitId: string): Promise<void>;
};

export type KitIO = {
  call: (path: string, payload: unknown) => Promise<unknown>;
  sink: KitSink;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
  /** False once the sync was cancelled: stop quietly. */
  live: () => boolean;
  /** Is there room on the phone for this many bytes? (Absent: yes.) */
  room?: (bytes: number) => boolean;
};

/** A file that did not arrive as announced. */
export class KitError extends Error {
  constructor(public reason: "size" | "hash" | "answer") {
    super(reason);
    this.name = "KitError";
  }
}

const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/** One chunk; "busy" (the computer's rate limit) waits a second, a few times. */
async function chunk(io: KitIO, payload: unknown): Promise<unknown> {
  for (let tries = 0; ; tries++) {
    try {
      return await io.call("/v1/kits/chunk", payload);
    } catch (e) {
      if (!(e instanceof SyncError) || e.code !== "busy" || tries >= 5) throw e;
      await io.sleep(1100);
    }
  }
}

/**
 * Reads every short of one kit into the sink, from the first byte (a try cut
 * short starts that file again), and checks each one: the announced length,
 * then its SHA-256. Throws KitError when a file isn't what was announced
 * (the kit's files are removed), SyncError when the computer stops answering.
 */
export async function downloadKit(io: KitIO, offer: KitOffer, from: string, onProgress?: (done: number, total: number) => void): Promise<PhoneKit> {
  const total = offer.files.reduce((n, f) => n + f.size, 0);
  let done = 0;
  try {
    for (const file of offer.files) {
      await io.sink.begin(offer.id, file.index);
      const hash = sha256.create();
      let offset = 0;
      while (offset < file.size) {
        const res = (await chunk(io, { kitId: offer.id, fileIndex: file.index, offset })) as { data?: unknown; offset?: unknown } | null;
        if (!io.live()) throw new CancelledError();
        const bytes = typeof res?.data === "string" ? fromB64url(res.data) : null;
        if (!bytes || bytes.length === 0 || bytes.length > KIT_CHUNK_BYTES || res?.offset !== offset + bytes.length) throw new KitError("answer");
        if (offset + bytes.length > file.size) throw new KitError("size");
        hash.update(bytes);
        await io.sink.append(offer.id, file.index, bytes);
        offset += bytes.length;
        done += bytes.length;
        onProgress?.(done, total);
      }
      if (hex(hash.digest()) !== file.sha256) throw new KitError("hash");
    }
  } catch (e) {
    await io.sink.remove(offer.id).catch(() => {});
    throw e;
  }
  return {
    id: offer.id,
    song: offer.song,
    title: offer.title,
    from,
    receivedAt: io.now(),
    captions: offer.captions,
    files: offer.files.map((f) => ({ index: f.index, name: f.name, size: f.size, durationMs: f.durationMs, uri: io.sink.uri(offer.id, f.index) })),
  };
}

/** Adds a kit that just arrived: it replaces an older kit of the same song,
 * and only the newest `max` stay. `drop`: the kits whose files can go. */
export function withKit(kits: PhoneKit[], kit: PhoneKit, max = MAX_PHONE_KITS): { keep: PhoneKit[]; drop: PhoneKit[] } {
  const same = (k: PhoneKit) => k.id === kit.id || (!!kit.song && k.song === kit.song);
  const rest = kits.filter((k) => !same(k)).sort((a, b) => b.receivedAt - a.receivedAt);
  const keep = [kit, ...rest].slice(0, Math.max(1, max));
  const kept = new Set(keep.map((k) => k.id));
  return { keep, drop: kits.filter((k) => !kept.has(k.id)) };
}

/**
 * The kits part of a sync: lists what waits, fetches each kit the phone
 * doesn't have, acknowledges it. A computer from before kits ("outdated"),
 * sample data on it ("demo") or a malformed list simply mean "no kits". A
 * kit that arrives wrong, that the computer no longer has, or that the phone
 * has no room for is skipped (it stays on the computer for the next sync);
 * the connection dropping throws, like the rest of a sync.
 * Returns the kits the phone now holds and how many arrived.
 */
export async function fetchKits(
  io: KitIO,
  have: PhoneKit[],
  from: string,
  on: { kit?: (kits: PhoneKit[]) => void; progress?: (kitId: string, done: number, total: number) => void } = {},
): Promise<{ kits: PhoneKit[]; received: number }> {
  let kits = have;
  let received = 0;
  let offers: KitOffer[] | null;
  try {
    offers = parseKitList(await io.call("/v1/kits", {}));
  } catch (e) {
    if (e instanceof SyncError && (e.code === "outdated" || e.code === "demo")) return { kits, received };
    throw e;
  }
  for (const offer of offers ?? []) {
    if (!io.live()) break;
    if (!kits.some((k) => k.id === offer.id)) {
      if (io.room && !io.room(offer.files.reduce((n, f) => n + f.size, 0))) continue;
      let kit: PhoneKit;
      try {
        kit = await downloadKit(io, offer, from, (d, t) => on.progress?.(offer.id, d, t));
      } catch (e) {
        // Wrong bytes, or a kit the computer replaced meanwhile: the next sync lists what waits.
        if (e instanceof KitError || (e instanceof SyncError && (e.code === "server" || e.code === "outdated"))) continue;
        throw e;
      }
      if (!io.live()) {
        await io.sink.remove(offer.id).catch(() => {});
        break;
      }
      const next = withKit(kits, kit);
      for (const gone of next.drop) await io.sink.remove(gone.id).catch(() => {});
      kits = next.keep;
      received++;
      on.kit?.(kits);
    }
    // Have it (now, or from a sync whose ack was lost): the computer can drop it.
    await io.call("/v1/kits/ack", { kitId: offer.id }).catch((e) => {
      if (!(e instanceof SyncError && e.code === "server")) throw e;
    });
  }
  return { kits, received };
}

/** "15 s", "1:05". */
export function kitDuration(ms: number | null): string | null {
  if (ms === null || ms <= 0) return null;
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** The captions a kit has, in posting order. */
export function kitCaptionList(c: KitCaptions): { id: keyof KitCaptions; text: string }[] {
  return (["announce", "teaser", "releaseDay"] as const).flatMap((id) => (c[id] ? [{ id, text: c[id] }] : []));
}
