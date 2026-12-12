import { describe, expect, it } from "vitest";
import { analyze } from "./analyzer";
import { applyAnswers, buildBrief, buildQuestions, questionEntries } from "./exporters";
import { OPTION_SETS, pickerFor } from "./picker";

const PROBES = [
  "Build a website ASAP.",
  "I want a cheap website.",
  "A modern website please.",
  "A simple, clean website.",
  "I want a beautiful website.",
  "It must look professional and premium.",
  "It should be user-friendly.",
  "Make it fast.",
  "It has to be secure and scalable.",
  "A website with login, payments, etc.",
  "Unlimited revisions please.",
  "I will pay you later.",
  "A few pages for my shop.",
  "I need some images designed.",
  "Make a site like Airbnb.",
  "I want something simple but with advanced features.",
  "I want a cheap but premium website.",
  "Urgent: website with login, payments, blog, search, gallery and booking.",
];

describe("vague-word picker: every unclear point has concrete options", () => {
  for (const text of PROBES) {
    it(`options for: ${text}`, () => {
      const a = analyze(text);
      const unclear = a.items.filter((i) => i.status === "unclear");
      expect(unclear.length, "probe should produce an unclear point").toBeGreaterThan(0);
      for (const item of unclear) {
        const set = pickerFor(item);
        expect(set, `no options for "${item.title}" (${item.optionKey})`).not.toBeNull();
        expect(set!.options.length).toBeGreaterThanOrEqual(2);
      }
    });
  }

  it("option labels are short and unique inside each set", () => {
    for (const [key, set] of Object.entries(OPTION_SETS)) {
      const labels = set.options.map((o) => o.label);
      expect(new Set(labels).size, key).toBe(labels.length);
      for (const l of labels) expect(l.length, `${key}: ${l}`).toBeLessThanOrEqual(60);
      expect(set.options.length, key).toBeLessThanOrEqual(5);
    }
  });

  it("common missing decisions also get options (deadline, budget, pages, content)", () => {
    const a = analyze("Build a website.");
    for (const title of ["Deadline", "Budget", "Number of pages", "Who provides content and assets"]) {
      const item = a.items.find((i) => i.status === "missing" && i.title === title);
      expect(item, title).toBeTruthy();
      expect(pickerFor(item!), title).not.toBeNull();
    }
  });

  it("confirmed points never offer options", () => {
    const a = analyze("Build a website with a contact form by 20 December.");
    for (const i of a.items.filter((x) => x.status === "confirmed")) expect(pickerFor(i)).toBeNull();
  });
});

describe("picking an option", () => {
  const a = analyze("Build a modern website quickly.");
  const quickly = a.items.find((i) => i.title.includes("quickly"))!;

  it("settles the point and labels it as chosen by the user", () => {
    const views = applyAnswers(a, { [quickly.id]: "Within 1 week" }, { [quickly.id]: "option" });
    const v = views.find((x) => x.id === quickly.id)!;
    expect(v.eff).toBe("confirmed");
    expect(v.answerSource).toBe("option");
    const brief = buildBrief(a, views);
    expect(brief).toContain("Within 1 week (chosen by you from the options, not from the original request)");
  });

  it("removes the settled point from the client questions", () => {
    const before = buildQuestions(applyAnswers(a, {}));
    const after = buildQuestions(applyAnswers(a, { [quickly.id]: "Within 1 week" }, { [quickly.id]: "option" }));
    expect(before).toContain("quickly");
    expect(after).not.toContain("You said “quickly”");
  });

  it("a typed answer keeps the 'added by you' wording", () => {
    const views = applyAnswers(a, { [quickly.id]: "By 20 Dec" });
    expect(buildBrief(a, views)).toContain("By 20 Dec (added by you, not from the original request)");
  });
});

describe("multiple-choice client message", () => {
  const views = applyAnswers(analyze("Build a modern website quickly."), {});
  const text = buildQuestions(views, "choices");

  it("lists lettered options and a 'something else' choice", () => {
    expect(text).toContain("You said “quickly”: when do you need it by?");
    expect(text).toContain("a) Within 48 hours");
    expect(text).toContain("b) Within 1 week");
    expect(text).toMatch(/e\) A specific date: ____/);
    expect(text).toMatch(/f\) Something else: ____/);
  });

  it("explains the short reply format", () => {
    expect(text).toContain("reply with just the number and letter");
  });

  it("numbers questions 1..N without gaps, and entries match the text", () => {
    const entries = questionEntries(views, "choices");
    expect(entries.map((e) => e.n)).toEqual(entries.map((_, i) => i + 1));
    for (const e of entries) expect(text).toContain(`${e.n}. ${e.text}`);
  });

  it("plain mode has no lettered options", () => {
    const plain = buildQuestions(views, "plain");
    expect(plain).not.toMatch(/^\s+a\) /m);
    expect(plain).not.toContain("reply with just the number and letter");
  });

  it("asks a question only once", () => {
    const texts = questionEntries(views).map((e) => e.text);
    expect(new Set(texts).size).toBe(texts.length);
  });
});
