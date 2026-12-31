import { describe, expect, it } from "vitest";
import { SyncError } from "./client";
import { applyIdeaResults, createIdea, ideasToPush, editIdea, MAX_TITLE_CHARS, parseIdea, type Idea } from "./ideas";
import { applyLinkResults, findLink, linkPayload, linksToPush, linkState, MAX_PROD_URL_CHARS, MAX_PRODS_PER_PUSH, parseLinkResults, pushLinks, shownLink, titleFromSubject } from "./prodLink";
import { captureRows } from "./captures";

const URL_A = "https://www.youtube.com/watch?v=aBcD1234xyz";
const link = (id: string, url = URL_A, title = ""): Idea => createIdea(id, 100, { title, text: url, link: url });

describe("findLink", () => {
  it("reads a watch, youtu.be or Shorts link into one canonical address", () => {
    for (const text of [
      "https://www.youtube.com/watch?v=aBcD1234xyz&t=42s",
      "https://youtu.be/aBcD1234xyz?si=tracking",
      "https://m.youtube.com/shorts/aBcD1234xyz",
      "youtu.be/aBcD1234xyz",
      "www.youtube.com/watch?v=aBcD1234xyz",
      "http://youtube.com/watch?v=aBcD1234xyz",
      "Check this beat\nhttps://youtu.be/aBcD1234xyz.",
      "(https://youtu.be/aBcD1234xyz)",
    ]) {
      expect(findLink(text), text).toEqual({ url: URL_A, videoId: "aBcD1234xyz" });
    }
  });
  it("refuses everything else", () => {
    for (const text of ["", "   ", "a beat idea", "https://example.com/watch?v=aBcD1234xyz", "https://www.youtube.com/@channel", "https://www.youtube.com/playlist?list=PL123", "https://youtu.be/short", "https://youtube.com.example.com/watch?v=aBcD1234xyz", "https://soundcloud.com/x/y"]) {
      expect(findLink(text), text).toBeNull();
    }
  });
  it("always fits the limit the computer checks", () => {
    expect(URL_A.length).toBeLessThanOrEqual(MAX_PROD_URL_CHARS);
  });
});

describe("linkState: the four states of the screen", () => {
  const prods = [{ id: "h1", title: "Midnight keys type beat", url: "https://youtu.be/aBcD1234xyz" }, { id: "h2", title: "Other", url: null }];
  it("empty until something is typed", () => {
    expect(linkState("", prods, [])).toEqual({ kind: "empty" });
    expect(linkState(null, prods, [])).toEqual({ kind: "empty" });
  });
  it("not recognised", () => {
    expect(linkState("https://example.com/a", prods, [])).toEqual({ kind: "bad" });
    expect(linkState("just words", prods, [])).toEqual({ kind: "bad" });
  });
  it("already saved: the canonical address matches a saved prod of the library", () => {
    expect(linkState("https://www.youtube.com/watch?v=aBcD1234xyz&feature=share", prods, [])).toEqual({ kind: "saved", url: URL_A, videoId: "aBcD1234xyz", prod: prods[0] });
  });
  it("already added on this phone and still waiting", () => {
    expect(linkState(URL_A, [], [link("p1")])).toMatchObject({ kind: "queued", url: URL_A });
    expect(linkState(URL_A, [], [{ ...link("p1"), deleted: true }])).toMatchObject({ kind: "ok" });
    expect(linkState(URL_A, [], [{ ...link("p1"), status: "dismissed" }])).toMatchObject({ kind: "ok" });
  });
  it("a new video", () => {
    expect(linkState("https://youtu.be/zzzzzzzzzzz", prods, [link("p1")])).toEqual({ kind: "ok", url: "https://www.youtube.com/watch?v=zzzzzzzzzzz", videoId: "zzzzzzzzzzz" });
  });
});

describe("titleFromSubject", () => {
  it("takes the title out of what YouTube sends", () => {
    expect(titleFromSubject('Watch "Midnight keys type beat" on YouTube')).toBe("Midnight keys type beat");
    expect(titleFromSubject("Regardez « Nuit blanche » sur YouTube")).toBe("Nuit blanche");
    expect(titleFromSubject("  Plain   title ")).toBe("Plain title");
  });
  it("is empty without a subject, and never a link", () => {
    expect(titleFromSubject(null)).toBe("");
    expect(titleFromSubject("")).toBe("");
    expect(titleFromSubject("https://youtu.be/aBcD1234xyz")).toBe("");
  });
  it("is cut to the title limit", () => {
    expect(titleFromSubject("x".repeat(500)).length).toBeLessThanOrEqual(MAX_TITLE_CHARS);
  });
});

describe("a link among the ideas", () => {
  it("is kept with its link through a save and a reload, and is never edited", () => {
    const l = link("p1", URL_A, "Keys");
    expect(parseIdea(JSON.parse(JSON.stringify(l)))).toEqual(l);
    expect(parseIdea({ ...l, link: "https://example.com/x" })?.link).toBeNull();
    expect(parseIdea({ ...l, link: undefined })?.link).toBeNull();
    expect(editIdea([l], "p1", { text: "changed" }, 200)).toEqual([l]);
    expect(createIdea("i1", 1).link).toBeNull();
  });
  it("goes through /v1/prods only; its delete goes through /v1/ideas", () => {
    const l = link("p1");
    const idea = createIdea("i1", 100, { text: "words" });
    expect(ideasToPush([l, idea]).map((i) => i.id)).toEqual(["i1"]);
    expect(linksToPush([l, idea]).map((i) => i.id)).toEqual(["p1"]);
    const deleted = { ...l, deleted: true, updatedAt: 300 };
    expect(ideasToPush([deleted]).map((i) => i.id)).toEqual(["p1"]);
    expect(linksToPush([deleted])).toEqual([]);
    expect(linkPayload(link("p1", URL_A, "Keys"))).toEqual({ id: "p1", url: URL_A, title: "Keys", createdAt: 100 });
  });
  it("sends at most the limit at once, and never a link that isn't canonical", () => {
    const many = Array.from({ length: MAX_PRODS_PER_PUSH + 5 }, (_, i) => link(`p${i}`));
    expect(linksToPush(many)).toHaveLength(MAX_PRODS_PER_PUSH);
    expect(linksToPush([{ ...link("p1"), link: "https://youtu.be/aBcD1234xyz" }])).toEqual([]);
  });
  it("shows in Capture as waiting, then as on the computer", () => {
    const conn = { paired: true, error: null, held: null, sending: null };
    expect(captureRows([link("p1")], [], conn)[0]).toMatchObject({ group: "waiting", rows: [{ status: { kind: "waiting", reason: "next-sync" } }] });
    const done = applyLinkResults([link("p1")], [link("p1")], [{ id: "p1", status: "filed", filedTo: "prod:abc" }]);
    expect(captureRows(done, [], conn)[0]).toMatchObject({ group: "done", rows: [{ status: { kind: "filed", filedTo: "prod:abc" } }] });
  });
  it("reads the computer's answer", () => {
    expect(parseLinkResults({ results: [{ id: "p1", status: "filed", filedTo: "prod:abc", duplicate: true }, { id: "p2", status: "stored", filedTo: null }, { id: 3 }, { id: "p4", status: "weird" }] })).toEqual([
      { id: "p1", status: "filed", filedTo: "prod:abc" },
      { id: "p2", status: "stored", filedTo: null },
    ]);
    expect(parseLinkResults({})).toBeNull();
    expect(parseLinkResults(null)).toBeNull();
    const after = applyLinkResults([link("p1"), link("p2"), link("p3")], [link("p1"), link("p2")], [{ id: "p1", status: "filed", filedTo: "prod:abc" }, { id: "p2", status: "stored", filedTo: null }]);
    expect(after.map((i) => [i.sentAt, i.status, i.filedTo])).toEqual([[100, "filed", "prod:abc"], [100, "stored", null], [null, null, null]]);
    expect(linksToPush(after).map((i) => i.id)).toEqual(["p3"]);
    // An idea answer for a deleted link drops it like any idea.
    expect(applyIdeaResults([{ ...link("p1"), deleted: true }], [{ ...link("p1"), deleted: true }], [{ id: "p1", status: "deleted", filedTo: null }])).toEqual([]);
  });
});

describe("pushLinks", () => {
  it("sends the waiting links and returns the answers", async () => {
    const calls: [string, unknown][] = [];
    const out = await pushLinks(async (path, body) => {
      calls.push([path, body]);
      return { results: [{ id: "p1", status: "filed", filedTo: "prod:abc" }] };
    }, [link("p1", URL_A, "Keys"), createIdea("i1", 1, { text: "words" })]);
    expect(calls).toEqual([["/v1/prods", { prods: [{ id: "p1", url: URL_A, title: "Keys", createdAt: 100 }] }]]);
    expect(out).toMatchObject({ outdated: false, results: [{ id: "p1", status: "filed" }] });
  });
  it("calls nothing when no link waits", async () => {
    const out = await pushLinks(async () => {
      throw new Error("never");
    }, [createIdea("i1", 1, { text: "words" })]);
    expect(out).toEqual({ sent: [], results: [], outdated: false });
  });
  it("keeps every link queued when the computer's Hivo is older (404 → outdated)", async () => {
    const ideas = [link("p1"), link("p2", "https://www.youtube.com/watch?v=zzzzzzzzzzz")];
    const out = await pushLinks(async () => {
      throw new SyncError("outdated", "no such path");
    }, ideas);
    expect(out).toEqual({ sent: [], results: [], outdated: true });
    // Nothing was marked: the same two go again once the computer is updated.
    const after = applyLinkResults(ideas, out.sent, out.results);
    expect(after).toEqual(ideas);
    expect(linksToPush(after).map((i) => i.id)).toEqual(["p1", "p2"]);
    const later = await pushLinks(async () => ({ results: [{ id: "p1", status: "filed", filedTo: "prod:a" }, { id: "p2", status: "stored", filedTo: null }] }), after);
    expect(linksToPush(applyLinkResults(after, later.sent, later.results))).toEqual([]);
  });
  it("an answer that isn't one is an older computer too; other failures are thrown", async () => {
    expect((await pushLinks(async () => ({ nope: true }), [link("p1")])).outdated).toBe(true);
    await expect(pushLinks(async () => { throw new SyncError("offline", "x"); }, [link("p1")])).rejects.toMatchObject({ code: "offline" });
    await expect(pushLinks(async () => { throw new SyncError("demo", "x"); }, [link("p1")])).rejects.toMatchObject({ code: "demo" });
  });
});

describe("shownLink", () => {
  it("drops the scheme", () => expect(shownLink(URL_A)).toBe("youtube.com/watch?v=aBcD1234xyz"));
});
