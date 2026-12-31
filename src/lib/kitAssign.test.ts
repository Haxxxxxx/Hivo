import { describe, expect, it } from "vitest";
import { assigneesPayload, cleanAssignees, givenSteps, sameAssignees, withAssignee } from "./kitAssign";

const A = "a0000000-0000-0000-0000-000000000001";
const B = "b0000000-0000-0000-0000-000000000002";
const GONE = "c0000000-0000-0000-0000-000000000003";

describe("kit step assignees", () => {
  it("keeps known steps with a user id and drops the rest", () => {
    expect(cleanAssignees({ cover: B, captions: B.toUpperCase(), nope: B, shorts: "Milo", export: 3 })).toEqual({ cover: B, captions: B });
    expect(cleanAssignees(null)).toEqual({});
    expect(cleanAssignees([B])).toEqual({});
    expect(cleanAssignees("cover")).toEqual({});
  });

  it("sends null when nobody was given anything", () => {
    expect(assigneesPayload(undefined)).toBeNull();
    expect(assigneesPayload({ nope: B })).toBeNull();
    expect(assigneesPayload({ cover: B })).toEqual({ cover: B });
  });

  it("compares what matters only", () => {
    expect(sameAssignees(null, {})).toBe(true);
    expect(sameAssignees({ cover: B }, { cover: B.toUpperCase(), junk: 1 })).toBe(true);
    expect(sameAssignees({ cover: B }, { cover: A })).toBe(false);
    expect(sameAssignees({ cover: B }, null)).toBe(false);
  });

  it("gives a step and takes it back", () => {
    const one = withAssignee(undefined, "cover", B);
    expect(one).toEqual({ cover: B });
    expect(withAssignee(one, "captions", A)).toEqual({ cover: B, captions: A });
    expect(withAssignee(one, "cover", null)).toBeUndefined();
    expect(withAssignee(one, "cover", "not an id")).toBeUndefined();
  });

  it("lists the steps of current members, by person, in step order", () => {
    const raw = { captions: B, cover: B, shorts: GONE, metadata: A };
    expect(givenSteps(raw, new Set([A, B]))).toEqual([
      { userId: A, steps: ["metadata"] },
      { userId: B, steps: ["cover", "captions"] },
    ]);
    expect(givenSteps(raw, new Set([A, B]), A)).toEqual([{ userId: B, steps: ["cover", "captions"] }]);
    expect(givenSteps(raw, new Set())).toEqual([]);
  });
});
