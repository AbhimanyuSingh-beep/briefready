import { describe, expect, it } from "vitest";
import { analyze } from "./analyzer";
import { applyAnswers, buildBrief, buildQuestions, countByStatus, questionEntries } from "./exporters";
import { parseReply } from "./merge";
import type { Change } from "./merge";
import { applyChanges, currentVersion, diffVersions, entriesForVersion, initialVersion, isDirty, planReply, restoreVersion, settledCount } from "./versions";
import type { Version } from "./versions";

const T0 = new Date("2026-12-13T10:00:00.000Z");
const T1 = new Date("2026-12-13T11:00:00.000Z");
const T2 = new Date("2026-12-13T12:00:00.000Z");
const T3 = new Date("2026-12-13T13:00:00.000Z");

const analysis = analyze("Build a modern website quickly.");
const ids = (title: string) => analysis.items.find((i) => i.title.includes(title))!.id;

const change = (itemId: string, value: string, kind: Change["kind"] = "option", sourceText = "1b"): Change => ({
  itemId,
  entryN: 1,
  value,
  kind,
  sourceText,
  confidence: "exact",
});

describe("diffVersions", () => {
  it("lists added, changed and removed answers with titles", () => {
    const prev = { answers: { [ids("Budget")]: "A price range: 2k to 3k", [ids("Number of pages")]: "1 page" } };
    const next = { answers: { [ids("Budget")]: "A fixed amount: 20k", [ids("Hosting")]: "I arrange and pay for them" } };
    const d = diffVersions(prev, next, analysis);
    expect(d).toEqual([
      { itemId: ids("Budget"), title: "Budget", from: "A price range: 2k to 3k", to: "A fixed amount: 20k" },
      { itemId: ids("Number of pages"), title: "Number of pages", from: "1 page", to: null },
      { itemId: ids("Hosting"), title: "Hosting and domain", from: null, to: "I arrange and pay for them" },
    ]);
  });

  it("ignores unchanged answers and whitespace-only differences", () => {
    const a = { answers: { i4: "20k" } };
    expect(diffVersions(a, { answers: { i4: "  20k " } })).toEqual([]);
    expect(diffVersions({ answers: {} }, { answers: { i4: "  " } })).toEqual([]);
  });

  it("falls back to the item id when no analysis is given", () => {
    expect(diffVersions({ answers: {} }, { answers: { i4: "20k" } })).toEqual([{ itemId: "i4", title: "i4", from: null, to: "20k" }]);
  });
});

describe("applyChanges", () => {
  const v1 = initialVersion({}, {}, T0);

  it("v1 is the state after analysis", () => {
    expect(v1).toMatchObject({ id: "v1", label: "v1", answers: {}, sources: {}, createdAt: T0.toISOString() });
    expect(v1.replyText).toBeUndefined();
  });

  it("writes accepted values into answers and sources and makes v2 with a what-changed list", () => {
    const accepted = [change(ids("quickly"), "Within 1 week", "option", "1b"), change(ids("Number of pages"), "about 5 pages", "free", "3: about 5 pages")];
    const r = applyChanges([v1], analysis, {}, {}, accepted, "1b\n3: about 5 pages", T1);
    expect(r.created?.label).toBe("v2");
    expect(r.versions.map((v) => v.label)).toEqual(["v1", "v2"]);
    expect(r.answers).toEqual({ [ids("quickly")]: "Within 1 week", [ids("Number of pages")]: "about 5 pages" });
    expect(r.sources).toEqual({ [ids("quickly")]: "option", [ids("Number of pages")]: "typed" });
    expect(r.created?.replyText).toBe("1b\n3: about 5 pages");
    expect(r.created?.changes).toEqual([
      { itemId: ids("quickly"), title: "“quickly” (timing)", from: null, to: "Within 1 week", clientWords: "1b" },
      { itemId: ids("Number of pages"), title: "Number of pages", from: null, to: "about 5 pages", clientWords: "3: about 5 pages" },
    ]);
  });

  it("never changes an earlier version", () => {
    const before = JSON.stringify(v1);
    const r = applyChanges([v1], analysis, {}, {}, [change(ids("Budget"), "A fixed amount: 20k")], "2a 20k", T1);
    expect(JSON.stringify(r.versions[0])).toBe(before);
    expect(v1.answers).toEqual({});
  });

  it("makes no version when nothing is accepted or nothing would change", () => {
    expect(applyChanges([v1], analysis, {}, {}, [], "x", T1).created).toBeUndefined();
    const withBudget = applyChanges([v1], analysis, {}, {}, [change(ids("Budget"), "20k", "free")], "r", T1);
    const again = applyChanges(withBudget.versions, analysis, withBudget.answers, withBudget.sources, [change(ids("Budget"), "20k", "free")], "r2", T2);
    expect(again.created).toBeUndefined();
    expect(again.versions).toHaveLength(2);
  });

  it("each applied merge makes the next version (v2, v3)", () => {
    const a = applyChanges([v1], analysis, {}, {}, [change(ids("Budget"), "20k", "free")], "r1", T1);
    const b = applyChanges(a.versions, analysis, a.answers, a.sources, [change(ids("Budget"), "A fixed amount: 25k", "option")], "r2", T2);
    expect(b.versions.map((v) => v.label)).toEqual(["v1", "v2", "v3"]);
    expect(b.created?.changes).toEqual([{ itemId: ids("Budget"), title: "Budget", from: "20k", to: "A fixed amount: 25k", clientWords: "1b" }]);
    expect(b.sources[ids("Budget")]).toBe("option");
  });
});

describe("planReply", () => {
  it("pasting the same reply twice gives no new changes, even though the numbering moved", () => {
    const views1 = applyAnswers(analysis, {}, {});
    const entries1 = questionEntries(views1, "choices");
    const reply = "1b 2a 20k 3: about 5 pages";
    const v1 = initialVersion({}, {}, T0);

    const first = planReply(reply, entries1, {}, [v1]);
    expect(first.changes).toHaveLength(3);
    const r = applyChanges([v1], analysis, {}, {}, first.changes, reply, T1);

    // the answered points have dropped out of the message, so "1b" would now mean a different question
    const entries2 = questionEntries(applyAnswers(analysis, r.answers, r.sources), "choices");
    expect(parseReply(reply, entries2).changes.map((c) => c.itemId)).not.toEqual(first.changes.map((c) => c.itemId));

    const second = planReply(reply, entries2, r.answers, r.versions);
    expect(second.changes).toEqual([]);
    expect(second.unmatched).toEqual([]);
    expect(second.alreadyApplied).toBe("v2");
    // the same reply with different spacing or case is the same reply
    expect(planReply("  1B   2A 20K\n3: ABOUT 5 PAGES ", entries2, r.answers, r.versions).changes).toEqual([]);
  });

  it("leaves out proposals that equal what the brief already says", () => {
    const entries = questionEntries(applyAnswers(analysis, {}, {}), "choices");
    const answers = { [ids("quickly")]: "Within 1 week" };
    const p = planReply("1b 3b", entries, answers, [initialVersion(answers, {}, T0)]);
    expect(p.changes.map((c) => c.value)).toEqual(["3 to 5 pages"]);
    expect(p.unchanged).toBe(1);
  });

  it("an empty reply proposes nothing", () => {
    const p = planReply("   \n", [], {}, []);
    expect(p).toEqual({ changes: [], unmatched: [], unchanged: 0 });
  });

  it("matches a late reply against the numbering of the version it answers", () => {
    const v1 = initialVersion({}, {}, T0);
    const r = applyChanges([v1], analysis, {}, {}, [change(ids("quickly"), "Within 1 week")], "1b", T1);
    const oldEntries = entriesForVersion(analysis, v1);
    const newEntries = entriesForVersion(analysis, currentVersion(r.versions)!);
    expect(oldEntries.find((e) => e.n === 3)?.itemId).toBe(ids("Number of pages"));
    expect(newEntries.find((e) => e.n === 3)?.itemId).not.toBe(ids("Number of pages"));
    const late = planReply("3b", oldEntries, r.answers, r.versions);
    expect(late.changes.map((c) => [c.itemId, c.value])).toEqual([[ids("Number of pages"), "3 to 5 pages"]]);
  });
});

describe("restoreVersion", () => {
  const build = () => {
    const v1 = initialVersion({}, {}, T0);
    const a = applyChanges([v1], analysis, {}, {}, [change(ids("Budget"), "A fixed amount: 20k")], "2a 20k", T1);
    const b = applyChanges(a.versions, analysis, a.answers, a.sources, [change(ids("Number of pages"), "1 page")], "3a", T2);
    return b;
  };

  it("restores the old answers as a NEW version and keeps the whole history", () => {
    const b = build();
    const snapshot = JSON.stringify(b.versions);
    const r = restoreVersion(b.versions, "v2", analysis, T3);
    expect(r.versions).toHaveLength(4);
    expect(JSON.stringify(r.versions.slice(0, 3))).toBe(snapshot);
    expect(r.created).toMatchObject({ id: "v4", label: "v4", restoredFrom: "v2" });
    expect(r.answers).toEqual({ [ids("Budget")]: "A fixed amount: 20k" });
    expect(r.sources).toEqual({ [ids("Budget")]: "option" });
    expect(r.created?.changes).toEqual([{ itemId: ids("Number of pages"), title: "Number of pages", from: "1 page", to: null }]);
  });

  it("can restore back to v1 (no answers) and still keep every version", () => {
    const r = restoreVersion(build().versions, "v1", analysis, T3);
    expect(r.answers).toEqual({});
    expect(r.versions.map((v) => v.label)).toEqual(["v1", "v2", "v3", "v4"]);
    expect(r.versions[1].answers).toEqual({ [ids("Budget")]: "A fixed amount: 20k" });
  });

  it("the restored answers are a copy, so later edits never reach the old version", () => {
    const r = restoreVersion(build().versions, "v2", analysis, T3);
    r.answers[ids("Budget")] = "edited";
    expect(r.versions[1].answers[ids("Budget")]).toBe("A fixed amount: 20k");
  });

  it("restoring the current version or an unknown one changes nothing", () => {
    const b = build();
    expect(restoreVersion(b.versions, "v3", analysis, T3).created).toBeUndefined();
    expect(restoreVersion(b.versions, "v9", analysis, T3).versions).toHaveLength(3);
  });
});

describe("settledCount", () => {
  it("counts settled points before and after", () => {
    const before = settledCount(analysis, {});
    const after = settledCount(analysis, { [ids("Budget")]: "20k" });
    expect(after.confirmed - before.confirmed).toBe(1);
    expect(after.total).toBe(before.total);
  });
});

describe("end to end: analyse, ask, reply, review, apply", () => {
  it("turns a client reply into brief v2 with honest wording and counts", () => {
    const a = analyze("Build a modern website quickly.");
    const views1 = applyAnswers(a, {}, {});
    const before = countByStatus(views1);
    expect(before).toEqual({ confirmed: 1, unclear: 2, missing: 12 });

    // the message the freelancer sends
    const message = buildQuestions(views1, "choices");
    expect(message).toContain("1. You said “quickly”: when do you need it by?");
    const entries = questionEntries(views1, "choices");

    // the client's reply: options, an option with a value, free text, a chatter line, and a question that does not exist
    const reply = "Hi Sam!\n1b 2a 20k\n3: about 5 pages\n6c 99b\nThanks!";
    const plan = planReply(reply, entries, {}, [initialVersion({}, {}, T0)]);
    expect(plan.changes.map((c) => [c.entryN, c.value, c.kind, c.confidence])).toEqual([
      [1, "Within 1 week", "option", "exact"],
      [2, "A fixed amount: 20k", "option", "exact"],
      [3, "about 5 pages", "free", "exact"],
      [6, "Dark and techy", "option", "exact"],
    ]);
    expect(plan.unmatched.map((u) => u.sourceText)).toEqual(["99b"]);

    // the user approves every change except the page count
    const accepted = plan.changes.filter((c) => c.entryN !== 3);
    const r = applyChanges([initialVersion({}, {}, T0)], a, {}, {}, accepted, reply, T1);
    expect(r.created?.label).toBe("v2");
    expect(r.created?.changes).toHaveLength(3);

    const views2 = applyAnswers(a, r.answers, r.sources);
    const after = countByStatus(views2);
    expect(after).toEqual({ confirmed: 4, unclear: 0, missing: 11 });

    const brief = buildBrief(a, views2, "v2");
    expect(brief).toContain("# Project brief v2 (draft)");
    expect(brief).toContain("Budget: A fixed amount: 20k (chosen by you from the options, not from the original request)");
    expect(brief).toContain("Dark and techy (chosen by you from the options, not from the original request)");
    expect(brief).toContain("Settled points: 4 of 15 (0 unclear, 11 missing)");
    expect(brief).not.toContain("about 5 pages"); // not accepted, so not in the brief
    // the client's own words are never presented as the original request
    expect(brief).not.toMatch(/client wrote .*Within 1 week/);

    // free text the user accepts later is labelled "added by you"
    const r3 = applyChanges(r.versions, a, r.answers, r.sources, plan.changes.filter((c) => c.entryN === 3), "3: about 5 pages", T2);
    expect(buildBrief(a, applyAnswers(a, r3.answers, r3.sources), "v3")).toContain("Number of pages: about 5 pages (added by you, not from the original request)");
  });
});

describe("isDirty", () => {
  it("is false when the live answers equal the version, true after a hand edit", () => {
    const v = { answers: { i4: "20k" }, sources: { i4: "typed" as const } };
    expect(isDirty(v, { i4: "20k" }, { i4: "typed" })).toBe(false);
    expect(isDirty(v, { i4: " 20k " }, { i4: "typed" })).toBe(false);
    expect(isDirty(v, { i4: "25k" }, { i4: "typed" })).toBe(true);
    expect(isDirty(v, { i4: "20k" }, { i4: "option" })).toBe(true);
    expect(isDirty(v, { i4: "20k", i5: "1 page" }, { i4: "typed", i5: "option" })).toBe(true);
    expect(isDirty(undefined, {}, {})).toBe(true);
  });
});
