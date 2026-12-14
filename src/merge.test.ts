import { describe, expect, it } from "vitest";
import type { QuestionEntry } from "./exporters";
import { parseReply } from "./merge";
import { OPTION_SETS } from "./picker";

const entry = (n: number, key: string | null): QuestionEntry => ({
  n,
  itemId: `item-${n}`,
  priority: 1,
  text: `Question ${n}`,
  options: key ? OPTION_SETS[key].options : null,
});

/**
 * 1 pages      a) 1 page  b) 3 to 5 pages  c) 6 to 10 pages  d) More than 10 pages  e) Something else
 * 2 revisions  a) 2 rounds  b) 3 rounds  c) 5 rounds  d) Something else
 * 3 deadline   a) Within 48 hours  b) Within 1 week  c) Within 2 weeks  d) Within 1 month  e) A specific date: ____  f) Something else
 * 4 budget     a) A fixed amount: ____  b) A price range: ____  c) Send me a quote and I will decide  d) Hourly rate: ____  e) Something else
 * 5 (no options, a plain question)
 * 6 content    a) I provide everything  b) ...  c) ...  d) I will list who does what: ____  e) Something else
 */
const ENTRIES = [entry(1, "pages"), entry(2, "revisions"), entry(3, "deadline"), entry(4, "budget"), entry(5, null), entry(6, "content")];

const vals = (r: ReturnType<typeof parseReply>) => r.changes.map((c) => [c.entryN, c.value]);

describe("parseReply: reply styles", () => {
  it("reads compact letters: 1b 2a 3c", () => {
    const r = parseReply("1b 2a 3c", ENTRIES);
    expect(vals(r)).toEqual([
      [1, "3 to 5 pages"],
      [2, "2 rounds"],
      [3, "Within 2 weeks"],
    ]);
    expect(r.unmatched).toEqual([]);
    for (const c of r.changes) {
      expect(c.kind).toBe("option");
      expect(c.confidence).toBe("exact");
    }
  });

  it("reads separators: 1-b, 2) a", () => {
    const r = parseReply("1-b, 2) a", ENTRIES);
    expect(vals(r)).toEqual([
      [1, "3 to 5 pages"],
      [2, "2 rounds"],
    ]);
    expect(r.changes.map((c) => c.sourceText)).toEqual(["1-b", "2) a"]);
    expect(r.unmatched).toEqual([]);
  });

  it("reads Q1: b and is case-insensitive", () => {
    expect(vals(parseReply("Q1: b", ENTRIES))).toEqual([[1, "3 to 5 pages"]]);
    expect(vals(parseReply("1B 2A", ENTRIES))).toEqual([
      [1, "3 to 5 pages"],
      [2, "2 rounds"],
    ]);
    expect(vals(parseReply("q3 - c", ENTRIES))).toEqual([[3, "Within 2 weeks"]]);
  });

  it("reads free text after a colon: 1b 2a 3: 15 Dec", () => {
    const r = parseReply("1b 2a 3: 15 Dec", ENTRIES);
    expect(vals(r)).toEqual([
      [1, "3 to 5 pages"],
      [2, "2 rounds"],
      [3, "15 Dec"],
    ]);
    const free = r.changes[2];
    expect(free.kind).toBe("free");
    expect(free.sourceText).toBe("3: 15 Dec");
    expect(free.confidence).toBe("exact");
  });

  it("reads free text after a dash: 3 - about 5 pages", () => {
    const r = parseReply("5 - about 5 pages", ENTRIES);
    expect(vals(r)).toEqual([[5, "about 5 pages"]]);
    expect(r.changes[0].kind).toBe("free");
    expect(parseReply("1 - about 5 pages", ENTRIES).changes[0].value).toBe("about 5 pages");
  });

  it("keeps the client's own words, trimmed, with no format guessing", () => {
    const r = parseReply("3:   ~15th Dec, if possible!   ", ENTRIES);
    expect(r.changes[0].value).toBe("~15th Dec, if possible!");
    expect(parseReply("3: 12/15", ENTRIES).changes[0].value).toBe("12/15");
    expect(parseReply("3: tomorrow-ish", ENTRIES).changes[0].value).toBe("tomorrow-ish");
  });

  it("reads an option with a blank: 4a 20k", () => {
    const r = parseReply("4a 20k", ENTRIES);
    expect(r.changes).toHaveLength(1);
    expect(r.changes[0]).toMatchObject({ entryN: 4, value: "A fixed amount: 20k", kind: "option", confidence: "exact", sourceText: "4a 20k" });
    expect(vals(parseReply("4d: 45 per hour", ENTRIES))).toEqual([[4, "Hourly rate: 45 per hour"]]);
    expect(vals(parseReply("3e 15 Dec", ENTRIES))).toEqual([[3, "A specific date: 15 Dec"]]);
  });

  it("an option with a blank ends at the next answer: 1b 4a 20k 6a", () => {
    const r = parseReply("1b 4a 20k 6a", ENTRIES);
    expect(vals(r)).toEqual([
      [1, "3 to 5 pages"],
      [4, "A fixed amount: 20k"],
      [6, "I provide everything"],
    ]);
  });

  it("a later answer written as N: ends an open value: 2d x 3: y", () => {
    const r = parseReply("1b 4a 20k 5: call me first", ENTRIES);
    expect(vals(r)).toEqual([
      [1, "3 to 5 pages"],
      [4, "A fixed amount: 20k"],
      [5, "call me first"],
    ]);
    // a range inside the text is not a new answer
    expect(vals(parseReply("4a 4 - 6k", ENTRIES))).toEqual([[4, "A fixed amount: 4 - 6k"]]);
  });

  it("reads the something-else letter followed by text", () => {
    const r = parseReply("3f after the holidays\n2d: 4 rounds", ENTRIES);
    expect(vals(r)).toEqual([
      [3, "after the holidays"],
      [2, "4 rounds"],
    ]);
    for (const c of r.changes) expect(c.kind).toBe("free");
  });

  it("reads option labels written out", () => {
    const exact = parseReply("1. 1 page", ENTRIES);
    expect(exact.changes[0]).toMatchObject({ value: "1 page", kind: "option", confidence: "exact" });
    expect(parseReply("3) within 2 weeks", ENTRIES).changes[0]).toMatchObject({ value: "Within 2 weeks", confidence: "exact" });
    expect(parseReply("4: A price range: 2k to 3k", ENTRIES).changes[0]).toMatchObject({ value: "A price range: 2k to 3k", kind: "option" });
  });

  it("a written-out fragment of one label is an option, but marked check", () => {
    const r = parseReply("3. 1 week", ENTRIES);
    expect(r.changes[0]).toMatchObject({ entryN: 3, value: "Within 1 week", kind: "option", confidence: "check" });
    expect(r.changes[0].note).toBeTruthy();
  });

  it("works across lines, with bullets", () => {
    const r = parseReply("1b\n- 2a\n* 3: 15 Dec", ENTRIES);
    expect(vals(r)).toEqual([
      [1, "3 to 5 pages"],
      [2, "2 rounds"],
      [3, "15 Dec"],
    ]);
  });

  it("sourceText is always the exact slice of the reply", () => {
    const reply = "Hi!\n1-b, 2) a;  3: 15 Dec\r\n4a 20k - thanks";
    const r = parseReply(reply, ENTRIES);
    expect(r.changes.length).toBeGreaterThan(0);
    for (const c of r.changes) expect(reply.includes(c.sourceText), c.sourceText).toBe(true);
    for (const u of r.unmatched) expect(reply.includes(u.sourceText), u.sourceText).toBe(true);
  });
});

describe("parseReply: never invent an answer", () => {
  it("a letter that is not an option goes to unmatched", () => {
    const r = parseReply("2g", ENTRIES);
    expect(r.changes).toEqual([]);
    expect(r.unmatched).toHaveLength(1);
    expect(r.unmatched[0]).toMatchObject({ sourceText: "2g", entryN: 2 });
    expect(r.unmatched[0].reason).toMatch(/no option/i);
    // letter beyond the "something else" letter
    expect(parseReply("2e", ENTRIES).unmatched).toHaveLength(1);
    expect(parseReply("2d", ENTRIES).unmatched).toHaveLength(1); // d is "something else" with no text
  });

  it("a number that is not a question goes to unmatched", () => {
    const r = parseReply("9b 1a", ENTRIES);
    expect(vals(r)).toEqual([[1, "1 page"]]);
    expect(r.unmatched).toHaveLength(1);
    expect(r.unmatched[0]).toMatchObject({ sourceText: "9b" });
    expect(r.unmatched[0].reason).toMatch(/no question 9/i);
    expect(parseReply("9: 15 Dec", ENTRIES).unmatched[0].reason).toMatch(/no question 9/i);
  });

  it("a letter on a question that has no letters goes to unmatched", () => {
    const r = parseReply("5b", ENTRIES);
    expect(r.changes).toEqual([]);
    expect(r.unmatched).toHaveLength(1);
  });

  it("a choice with a blank but no value goes to unmatched", () => {
    const r = parseReply("4a\n3e", ENTRIES);
    expect(r.changes).toEqual([]);
    expect(r.unmatched).toHaveLength(2);
    expect(r.unmatched[0].reason).toMatch(/needs a value/i);
  });

  it("something else with no text goes to unmatched", () => {
    const r = parseReply("3f", ENTRIES);
    expect(r.changes).toEqual([]);
    expect(r.unmatched[0].reason).toMatch(/something else/i);
  });

  it("a number with no answer goes to unmatched", () => {
    expect(parseReply("3:", ENTRIES).unmatched).toHaveLength(1);
    expect(parseReply("3", ENTRIES).unmatched).toHaveLength(1);
  });

  it("an ambiguous letter is not applied: 3: a few weeks", () => {
    const r = parseReply("3: a few weeks", ENTRIES);
    expect(r.changes).toEqual([]);
    expect(r.unmatched).toHaveLength(1);
    expect(r.unmatched[0].sourceText).toBe("3: a few weeks");
    expect(r.unmatched[0].reason).toMatch(/option a/i);
  });

  it("a written answer that fits several options is not applied", () => {
    const r = parseReply("2: rounds", ENTRIES);
    expect(r.changes).toEqual([]);
    expect(r.unmatched[0].reason).toMatch(/more than one option/i);
  });

  it("a lone letter on a plain question with words after it is just free text", () => {
    expect(vals(parseReply("5: a few pages", ENTRIES))).toEqual([[5, "a few pages"]]);
  });

  it("a line that starts with a number but is not an answer is listed, not dropped", () => {
    const r = parseReply("10:30 works for me", ENTRIES);
    expect(r.changes).toEqual([]);
    expect(r.unmatched).toHaveLength(1);
    expect(r.unmatched[0].sourceText).toBe("10:30 works for me");
  });

  it("an empty reply gives nothing", () => {
    expect(parseReply("", ENTRIES)).toEqual({ changes: [], unmatched: [] });
    expect(parseReply("  \n\n \t ", ENTRIES)).toEqual({ changes: [], unmatched: [] });
  });

  it("no questions means everything is unmatched", () => {
    const r = parseReply("1b", []);
    expect(r.changes).toEqual([]);
    expect(r.unmatched).toHaveLength(1);
  });
});

describe("parseReply: chatter and duplicates", () => {
  it("ignores greetings and sign-offs", () => {
    const r = parseReply("Hi Sam,\nThanks for the questions!\n1b 2a\nTalk soon,\nPriya", ENTRIES);
    expect(vals(r)).toEqual([
      [1, "3 to 5 pages"],
      [2, "2 rounds"],
    ]);
    expect(r.unmatched).toEqual([]);
    for (const c of r.changes) expect(c.confidence).toBe("exact");
  });

  it("ignores words after an answer: 1b thanks!", () => {
    const r = parseReply("1b thanks! 2a sounds good", ENTRIES);
    expect(vals(r)).toEqual([
      [1, "3 to 5 pages"],
      [2, "2 rounds"],
    ]);
    expect(r.changes[0].sourceText).toBe("1b");
  });

  it("an answer found inside a sentence is marked check", () => {
    const r = parseReply("I would go with 1b I think", ENTRIES);
    expect(vals(r)).toEqual([[1, "3 to 5 pages"]]);
    expect(r.changes[0].confidence).toBe("check");
  });

  it("text that contains 3D or a time does not split the answer", () => {
    expect(vals(parseReply("5: I want 3D models by 10:30", ENTRIES))).toEqual([[5, "I want 3D models by 10:30"]]);
  });

  it("a duplicate answer keeps the last one, marked check", () => {
    const r = parseReply("1a 2b 1c", ENTRIES);
    expect(vals(r)).toEqual([
      [2, "3 rounds"],
      [1, "6 to 10 pages"],
    ]);
    const dup = r.changes.find((c) => c.entryN === 1)!;
    expect(dup.confidence).toBe("check");
    expect(dup.note).toMatch(/twice/i);
    expect(r.changes.find((c) => c.entryN === 2)!.confidence).toBe("exact");
  });

  it("a duplicate with the same value is still marked check", () => {
    const r = parseReply("1b\n1b", ENTRIES);
    expect(r.changes).toHaveLength(1);
    expect(r.changes[0].confidence).toBe("check");
  });
});
