import { sha256 } from "@noble/hashes/sha2.js";
import { describe, expect, it } from "vitest";
import { toB64url } from "./bytes";
import { SyncError } from "./client";
import { KIT_CHUNK_BYTES, KitError, MAX_KIT_FILES, MAX_PHONE_KITS, downloadKit, fetchKits, kitCaptionList, kitDuration, parseKitList, parseStoredKits, withKit, type KitIO, type KitOffer, type PhoneKit } from "./kits";

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const bytesOf = (n: number, mul = 7) => Uint8Array.from({ length: n }, (_, i) => (i * mul) % 256);
const ID = "00000000000000a1";

function offerOf(files: Uint8Array[], id = ID, song = "song-a"): KitOffer {
  return {
    id,
    song,
    title: "Velvet Bloom",
    queuedAt: 1,
    captions: { announce: "Out Friday.", teaser: "", releaseDay: "" },
    files: files.map((b, index) => ({ index, name: `Short ${index}`, size: b.length, sha256: hex(sha256(b)), durationMs: 15_000 })),
  };
}

/** A computer holding `kits`, and a phone's storage in memory. */
function world(kits: { offer: KitOffer; files: Uint8Array[] }[], opts: { corrupt?: boolean; busyOnce?: boolean; listError?: SyncError } = {}) {
  const stored = new Map<string, Uint8Array>();
  const acked: string[] = [];
  const calls: string[] = [];
  let busy = !!opts.busyOnce;
  const io: KitIO = {
    call: async (path, payload) => {
      calls.push(path);
      const p = payload as { kitId?: string; fileIndex?: number; offset?: number };
      if (path === "/v1/kits") {
        if (opts.listError) throw opts.listError;
        return { kits: kits.map((k) => k.offer) };
      }
      if (path === "/v1/kits/chunk") {
        if (busy) {
          busy = false;
          throw new SyncError("busy");
        }
        const kit = kits.find((k) => k.offer.id === p.kitId);
        if (!kit) throw new SyncError("server", "unknown kit");
        const all = kit.files[p.fileIndex!];
        const part = all.slice(p.offset!, p.offset! + KIT_CHUNK_BYTES);
        const sent = opts.corrupt ? part.map((b) => b ^ 1) : part;
        return { data: toB64url(sent), offset: p.offset! + part.length, size: all.length };
      }
      if (path === "/v1/kits/ack") {
        acked.push(p.kitId!);
        return {};
      }
      throw new SyncError("outdated");
    },
    sink: {
      begin: async (k, i) => void stored.set(`${k}/${i}`, new Uint8Array()),
      append: async (k, i, b) => {
        const old = stored.get(`${k}/${i}`)!;
        const next = new Uint8Array(old.length + b.length);
        next.set(old);
        next.set(b, old.length);
        stored.set(`${k}/${i}`, next);
      },
      uri: (k, i) => `file:///kits/${k}/${i}.mp4`,
      remove: async (k) => {
        for (const key of [...stored.keys()]) if (key.startsWith(`${k}/`)) stored.delete(key);
      },
    },
    sleep: async () => {},
    now: () => 5000,
    live: () => true,
  };
  return { io, stored, acked, calls };
}

describe("kits from the computer", () => {
  it("takes only well-formed kits from a list", () => {
    const good = offerOf([bytesOf(10)]);
    expect(parseKitList({ kits: [good] })).toEqual([good]);
    expect(parseKitList({ kits: "no" })).toBeNull();
    expect(parseKitList(null)).toBeNull();
    const bad = [
      { ...good, id: "../../x" },
      { ...good, files: [{ ...good.files[0], index: 3 }] },
      { ...good, files: [{ ...good.files[0], size: -1 }] },
      { ...good, files: [{ ...good.files[0], sha256: "abc" }] },
      { ...good, files: Array.from({ length: MAX_KIT_FILES + 1 }, (_, i) => ({ ...good.files[0], index: i })) },
    ];
    expect(parseKitList({ kits: bad })).toEqual([]);
    // Texts are clipped, never trusted for length.
    const long = parseKitList({ kits: [{ ...good, title: "x".repeat(500), captions: { announce: "y".repeat(5000) } }] })!;
    expect(long[0].title).toHaveLength(120);
    expect(long[0].captions).toEqual({ announce: "y".repeat(2200), teaser: "", releaseDay: "" });
  });

  it("reads a short in chunks and checks its length and hash", async () => {
    const file = bytesOf(KIT_CHUNK_BYTES * 2 + 77);
    const w = world([{ offer: offerOf([file, bytesOf(5, 3)]), files: [file, bytesOf(5, 3)] }], { busyOnce: true });
    const seen: number[] = [];
    const kit = await downloadKit(w.io, offerOf([file, bytesOf(5, 3)]), "Studio Mac", (d) => seen.push(d));
    expect(w.stored.get(`${ID}/0`)).toEqual(file);
    expect(w.stored.get(`${ID}/1`)).toEqual(bytesOf(5, 3));
    expect(kit).toMatchObject({ id: ID, from: "Studio Mac", receivedAt: 5000, files: [{ uri: `file:///kits/${ID}/0.mp4`, size: file.length }, { index: 1 }] });
    expect(seen.at(-1)).toBe(file.length + 5);
  });

  it("drops a kit whose bytes are not the announced ones", async () => {
    const file = bytesOf(100);
    const w = world([{ offer: offerOf([file]), files: [file] }], { corrupt: true });
    await expect(downloadKit(w.io, offerOf([file]), "Mac")).rejects.toMatchObject({ reason: "hash" });
    expect(w.stored.size).toBe(0);
    // A longer file than announced is refused before it is written past the end.
    const short = world([{ offer: offerOf([file]), files: [bytesOf(300)] }]);
    await expect(downloadKit(short.io, { ...offerOf([file]), files: [{ ...offerOf([file]).files[0], size: 50 }] }, "Mac")).rejects.toBeInstanceOf(KitError);
    expect(short.stored.size).toBe(0);
  });

  it("fetches what waits, acknowledges it, and skips a kit it already has", async () => {
    const a = bytesOf(40);
    const b = bytesOf(60, 11);
    const second = offerOf([b], "00000000000000b2", "song-b");
    const w = world([
      { offer: offerOf([a]), files: [a] },
      { offer: second, files: [b] },
    ]);
    const have: PhoneKit[] = [{ id: ID, song: "song-a", title: "Velvet Bloom", from: "Mac", receivedAt: 1, captions: { announce: "", teaser: "", releaseDay: "" }, files: [] }];
    const out = await fetchKits(w.io, have, "Mac");
    expect(out.received).toBe(1);
    expect(out.kits.map((k) => k.id)).toEqual(["00000000000000b2", ID]);
    // The one it had is acknowledged again (the first ack was lost), not fetched again.
    expect(w.acked).toEqual([ID, "00000000000000b2"]);
    expect(w.calls.filter((c) => c === "/v1/kits/chunk")).toHaveLength(1);
  });

  it("means no kits on an older computer, on sample data, and skips a bad kit", async () => {
    const have: PhoneKit[] = [];
    for (const code of ["outdated", "demo"] as const) {
      const w = world([], { listError: new SyncError(code) });
      expect(await fetchKits(w.io, have, "Mac")).toEqual({ kits: [], received: 0 });
    }
    await expect(fetchKits(world([], { listError: new SyncError("offline") }).io, have, "Mac")).rejects.toMatchObject({ code: "offline" });
    const file = bytesOf(30);
    const bad = world([{ offer: offerOf([file]), files: [file] }], { corrupt: true });
    expect(await fetchKits(bad.io, have, "Mac")).toEqual({ kits: [], received: 0 });
    expect(bad.acked).toEqual([]);
  });

  it("keeps the newest kits and one per song", () => {
    const kit = (id: string, song: string, receivedAt: number): PhoneKit => ({ id, song, title: id, from: "Mac", receivedAt, captions: { announce: "", teaser: "", releaseDay: "" }, files: [] });
    const old = Array.from({ length: MAX_PHONE_KITS }, (_, i) => kit(`k${i}`, `s${i}`, i + 1));
    const added = withKit(old, kit("new", "s-new", 100));
    expect(added.keep.map((k) => k.id)).toEqual(["new", "k4", "k3", "k2", "k1"]);
    expect(added.drop.map((k) => k.id)).toEqual(["k0"]);
    // The same song again replaces its older kit, whatever its age.
    const replaced = withKit(old, kit("again", "s4", 100));
    expect(replaced.keep.map((k) => k.id)).toEqual(["again", "k3", "k2", "k1", "k0"]);
    expect(replaced.drop.map((k) => k.id)).toEqual(["k4"]);
  });

  it("reads its own stored list back carefully, and words a kit", () => {
    const kit: PhoneKit = { id: ID, song: "s", title: "T", from: "Mac", receivedAt: 3, captions: { announce: "a", teaser: "", releaseDay: "r" }, files: [{ index: 0, name: "Hook", size: 9, durationMs: 15_400, uri: "file:///x" }] };
    expect(parseStoredKits(JSON.stringify([kit, { id: "nope" }, 4]))).toEqual([kit]);
    expect(parseStoredKits("{broken")).toEqual([]);
    expect(parseStoredKits(null)).toEqual([]);
    expect(kitCaptionList(kit.captions).map((c) => c.id)).toEqual(["announce", "releaseDay"]);
    expect(kitDuration(15_400)).toBe("15 s");
    expect(kitDuration(65_000)).toBe("1:05");
    expect(kitDuration(null)).toBeNull();
  });
});
