// End to end against the real desktop server (src-tauri phone_sync.rs,
// `e2e_server_for_the_phone_client`, an ignored Rust test). Skipped unless
// HIVO_E2E_DIR is set; scripts/e2e-phone-sync.sh runs both sides.
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { toB64url } from "./bytes";
import { createClient, SyncError, type Transport } from "./client";
import { waitForConfirmation } from "./confirm";
import { completePairing } from "./handshake";
import { KIT_CHUNK_BYTES, fetchKits, parseKitList, type KitSink } from "./kits";
import { parsePairingUrl } from "./pairing";
import { createIdea, ideaPayload, parseIdeaResults } from "./ideas";
import { MAX_CHUNK_BYTES, parseInboxStatuses, uploadItem, type OutItem } from "./outbox";
import { applyLinkResults, linksToPush, pushLinks } from "./prodLink";

const dir = process.env.HIVO_E2E_DIR;

describe.skipIf(!dir)("phone ↔ desktop, for real", () => {
  it("pairs with the v1.2 QR, confirms the code on the desktop, pushes an idea, uploads a sketch in chunks, reads the statuses, fetches a kit", async () => {
    const d = dir as string;
    for (let i = 0; i < 600 && !existsSync(join(d, "ready")); i++) await new Promise((r) => setTimeout(r, 100));
    const port = Number(readFileSync(join(d, "ready"), "utf8"));
    const transport: Transport = (url, init) => fetch(url, init);
    const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
    let pairedId = "";
    try {
      // A phone paired before 1.2 (its key was in the old QR) still works, and gets bound answers now.
      let upgraded = false;
      const old = createClient({
        pairing: { deviceId: "e2eDevice0000000000000", key: toB64url(new Uint8Array(32).fill(9)), hosts: ["127.0.0.1"], port, desktopName: "E2E" },
        transport,
        random,
        now: Date.now,
        onBound: () => (upgraded = true),
      });
      const oldHello = (await old("/v1/hello", { phoneName: "Old phone", appVersion: "0.6.2" })) as { computerId: string };
      expect(oldHello).toMatchObject({ desktopName: "Test desk", protocol: "1.2" });
      expect(oldHello.computerId).toMatch(/^[A-Za-z0-9_-]{22}$/);
      expect(upgraded).toBe(true);

      // The v1.2 QR: a one-time token and the computer's X25519 key.
      const parsed = parsePairingUrl(readFileSync(join(d, "pair-url"), "utf8"), { loopback: true });
      if (!("offer" in parsed)) throw new Error("not a v1.2 QR: " + JSON.stringify(parsed));
      const paired = await completePairing(parsed.offer, { transport, random, now: Date.now, phoneName: "E2E phone", appVersion: "0.7.0" });
      expect(paired.pairing.scheme).toBe("1.2");
      expect(paired.desktopName).toBe("Test desk");
      // The same computer as the old pairing: same id.
      expect(paired.pairing.computerId).toBe(oldHello.computerId);
      pairedId = paired.pairing.deviceId;
      // The same QR again (a photo of it): refused.
      await expect(completePairing(parsed.offer, { transport, random, now: Date.now, phoneName: "Thief", appVersion: "0.7.0" })).rejects.toMatchObject({ code: "expired" });

      // Paired, but waiting for "Confirm" on the desktop: everything gets pending.
      expect(paired.pending).toBe(true);
      expect(paired.code).toMatch(/^\d{6}$/);
      const call = createClient({ pairing: paired.pairing, transport, random, now: Date.now });
      await expect(call("/v1/hello", {})).rejects.toMatchObject({ code: "pending" });
      await expect(call("/v1/ideas", { ideas: [] })).rejects.toMatchObject({ code: "pending" });
      // A wrong code typed back on the desktop confirms nothing.
      const wrong = paired.code === "000000" ? "000001" : "000000";
      writeFileSync(join(d, "confirm"), `${pairedId} ${wrong}`);
      for (let i = 0; i < 100 && !existsSync(join(d, "confirmed")); i++) await new Promise((r) => setTimeout(r, 50));
      expect(readFileSync(join(d, "confirmed"), "utf8")).toBe("mismatch");
      rmSync(join(d, "confirmed"));
      // The user checks the codes match and clicks Confirm (the server's test hook).
      const waited = waitForConfirmation(call, { phoneName: "E2E phone", appVersion: "0.7.0" }, {
        now: Date.now,
        sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
        startedAt: Date.now(),
        cancelled: () => false,
        pollMs: 200,
      });
      writeFileSync(join(d, "confirm"), `${pairedId} ${paired.code}`);
      const confirmed = await waited;
      expect(readFileSync(join(d, "confirmed"), "utf8")).toBe("confirmed");
      expect(confirmed).toMatchObject({ ok: true, hello: { desktopName: "Test desk", protocol: "1.2", computerId: oldHello.computerId } });
      const hello = (await call("/v1/hello", { phoneName: "E2E phone", appVersion: "0.7.0" })) as { desktopName: string; protocol: string };
      expect(hello).toMatchObject({ desktopName: "Test desk", protocol: "1.2" });

      const idea = createIdea("idea1", Date.now(), { title: "Cold room", text: "lights off", target: { kind: "beat", id: "/b.wav", title: "Dark" } });
      expect(parseIdeaResults(await call("/v1/ideas", { ideas: [ideaPayload(idea)] }))).toEqual([{ id: "idea1", status: "stored", filedTo: null }]);

      // A prod from a YouTube link: written into Saved prods (this server has a beats folder).
      const prodUrl = "https://www.youtube.com/watch?v=aBcD1234xyz";
      const links = [createIdea("prod1", Date.now(), { title: "Midnight keys type beat", text: prodUrl, link: prodUrl })];
      const pushed = await pushLinks(call, links);
      expect(pushed.outdated).toBe(false);
      expect(pushed.results).toEqual([{ id: "prod1", status: "filed", filedTo: expect.stringMatching(/^prod:[0-9a-f]+$/) }]);
      expect(linksToPush(applyLinkResults(links, pushed.sent, pushed.results))).toEqual([]);
      // The same video again under another id: already saved, not written twice.
      const again = (await call("/v1/prods", { prods: [{ id: "prod2", url: prodUrl, title: "Again" }] })) as { results: { status: string; duplicate?: boolean }[] };
      expect(again.results[0]).toMatchObject({ status: "filed", duplicate: true });
      // Anything but a canonical YouTube address is refused.
      await expect(call("/v1/prods", { prods: [{ id: "prod3", url: "https://example.com/x" }] })).rejects.toBeInstanceOf(SyncError);

      const big = Uint8Array.from({ length: MAX_CHUNK_BYTES * 2 + 123 }, (_, i) => (i * 31) % 256);
      const small = new TextEncoder().encode("stems");
      const files: Record<string, Uint8Array> = { big, small };
      const item: OutItem = {
        id: "sketch1",
        type: "sketch",
        title: "Night run",
        target: null,
        createdAt: Date.now(),
        durationMs: null,
        files: [
          { uri: "big", name: "Night Run.mp3", size: big.length, done: false },
          { uri: "small", name: "stems.zip", size: small.length, done: false },
        ],
        state: "waiting",
        error: null,
        sentBytes: 0,
        status: null,
        filedTo: null,
        sentAt: null,
      };
      const io = {
        call,
        read: async (uri: string, offset: number, length: number) => files[uri].slice(offset, offset + length),
        exists: async (uri: string) => uri in files,
        sleep: (ms: number) => new Promise<void>((r) => setTimeout(r, ms)),
        now: Date.now,
      };
      const done = await uploadItem(io, item, () => {});
      expect(done.state).toBe("sent");

      // A memo of a type the desktop refuses: failed, nothing kept.
      const refused = await uploadItem(io, { ...item, id: "bad1", type: "memo", files: [{ uri: "small", name: "notes.txt", size: small.length, done: false }] }, () => {});
      expect(refused).toMatchObject({ state: "failed", error: "type" });

      const statuses = parseInboxStatuses(await call("/v1/inbox", {}));
      expect(statuses.get("sketch1")?.status).toBe("new");
      expect(statuses.get("idea1")?.status).toBe("new");
      await expect(call("/v1/upload/chunk", { itemId: "nope", fileIndex: 0, offset: 0, data: "" })).rejects.toBeInstanceOf(SyncError);

      // "Send to phone" on the computer: nothing waits before, then one kit with a short.
      const pause = () => new Promise<void>((r) => setTimeout(r, 1100)); // the computer answers 10 requests a second per phone
      await pause();
      expect(parseKitList(await call("/v1/kits", {}))).toEqual([]);
      writeFileSync(join(d, "queue-kit"), "");
      for (let i = 0; i < 100 && !existsSync(join(d, "kit-queued")); i++) await new Promise((r) => setTimeout(r, 50));
      expect(existsSync(join(d, "kit-queued"))).toBe(true);
      const got = new Map<string, Uint8Array>();
      const sink: KitSink = {
        begin: async (k, i) => void got.set(`${k}/${i}`, new Uint8Array()),
        append: async (k, i, b) => {
          const old = got.get(`${k}/${i}`)!;
          const next = new Uint8Array(old.length + b.length);
          next.set(old);
          next.set(b, old.length);
          got.set(`${k}/${i}`, next);
        },
        uri: (k, i) => `mem:${k}/${i}`,
        remove: async (k) => void [...got.keys()].filter((x) => x.startsWith(`${k}/`)).forEach((x) => got.delete(x)),
      };
      const kitIo = { call, sink, sleep: (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), now: Date.now, live: () => true };
      const fetched = await fetchKits(kitIo, [], "Test desk");
      expect(fetched.received).toBe(1);
      expect(fetched.kits[0]).toMatchObject({ id: "00000000000000e2", title: "Velvet Bloom", from: "Test desk", captions: { announce: "Out Friday.", teaser: "Not ready for this one.", releaseDay: "" }, files: [{ index: 0, name: "Hook", size: KIT_CHUNK_BYTES + 4321 }] });
      // The exact bytes of the computer's file, read in two sealed chunks and checked against its SHA-256.
      expect(got.get("00000000000000e2/0")).toEqual(Uint8Array.from({ length: KIT_CHUNK_BYTES + 4321 }, (_, i) => (i * 7) % 256));
      await pause();
      // Acknowledged: it no longer waits for this phone, and still does for the other one.
      expect(parseKitList(await call("/v1/kits", {}))).toEqual([]);
      expect(parseKitList(await old("/v1/kits", {}))?.map((k) => k.id)).toEqual(["00000000000000e2"]);
      // A kit that isn't there, a read past the end: refused.
      await expect(call("/v1/kits/chunk", { kitId: "00000000000000e2", fileIndex: 0, offset: 0 })).rejects.toBeInstanceOf(SyncError);
      await expect(old("/v1/kits/chunk", { kitId: "00000000000000e2", fileIndex: 0, offset: KIT_CHUNK_BYTES * 9 })).rejects.toBeInstanceOf(SyncError);
    } finally {
      writeFileSync(join(d, "stop"), "");
    }
    // What the desktop kept: the exact bytes.
    for (let i = 0; i < 50 && !existsSync(join(d, "result.json")); i++) await new Promise((r) => setTimeout(r, 100));
    const list = JSON.parse(readFileSync(join(d, "result.json"), "utf8")) as { itemId: string; files: { path: string; name: string }[] }[];
    const sketch = list.find((x) => x.itemId === "sketch1");
    expect(sketch?.files.map((f) => f.name)).toEqual(["Night Run.mp3", "stems.zip"]);
    expect(new Uint8Array(readFileSync(sketch!.files[0].path))).toEqual(Uint8Array.from({ length: MAX_CHUNK_BYTES * 2 + 123 }, (_, i) => (i * 31) % 256));
    expect(list.some((x) => x.itemId === "idea1")).toBe(true);
    // The link became one lead file in the beats folder, with the phone's title.
    const prod = list.find((x) => x.itemId === "prod1") as unknown as { status: string; copiedTo: string; link: string };
    expect(prod).toMatchObject({ status: "filed", link: "https://www.youtube.com/watch?v=aBcD1234xyz" });
    expect(readFileSync(prod.copiedTo, "utf8")).toContain("Midnight keys type beat");
    expect(list.some((x) => x.itemId === "prod2" || x.itemId === "prod3")).toBe(false);
    // The computer stored the new phone with its derived key, the thief not at all.
    const devices = JSON.parse(readFileSync(join(d, "devices.json"), "utf8")) as { id: string; derived: boolean; name: string | null }[];
    expect(devices.find((x) => x.id === pairedId)).toMatchObject({ derived: true, name: "E2E phone" });
    expect(devices.find((x) => x.id === "e2eDevice0000000000000")).toMatchObject({ derived: false });
    expect(devices).toHaveLength(2);
  }, 60_000);
});
