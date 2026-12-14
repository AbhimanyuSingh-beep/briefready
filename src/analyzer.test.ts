import { describe, expect, it } from "vitest";
import { analyze, verifyQuotes } from "./analyzer";
import { applyAnswers, buildBrief, buildChecklist, buildQuestions } from "./exporters";
import { SAMPLES } from "./samples";
import type { Item } from "./types";

const find = (items: Item[], status: string, re: RegExp) => items.find((i) => i.status === status && re.test(i.title));

describe("core example: 'Build a modern website quickly.'", () => {
  const a = analyze("Build a modern website quickly.");

  it("confirms only the website", () => {
    const c = a.items.filter((i) => i.status === "confirmed");
    expect(c.map((i) => i.title)).toEqual(["Website"]);
    expect(c[0].quotes[0].text).toBe("website");
  });
  it("flags 'modern' and 'quickly' as unclear with quotes", () => {
    expect(find(a.items, "unclear", /modern/)?.quotes[0].text).toBe("modern");
    expect(find(a.items, "unclear", /quickly/)?.quotes[0].text).toBe("quickly");
  });
  it("lists pages, features, content, budget and definition of done as missing", () => {
    for (const re of [/Number of pages/, /features/, /provides content/, /^Budget$/, /Definition of done/]) {
      expect(find(a.items, "missing", re), String(re)).toBeTruthy();
    }
  });
  it("does not add a missing deadline when urgency is already flagged as unclear", () => {
    expect(find(a.items, "missing", /Deadline/)).toBeUndefined();
  });
  it("never leaves a confirmed or unclear item without a quote", () => {
    for (const i of a.items) if (i.status !== "missing") expect(i.quotes.length).toBeGreaterThan(0);
  });
  it("gives every unclear and missing item a question", () => {
    for (const i of a.items) if (i.status !== "confirmed") expect(i.question, i.title).toBeTruthy();
  });
});

describe("detailed request", () => {
  const a = analyze(SAMPLES[1].text);
  it("confirms pages, budget, date, content owner and features", () => {
    expect(find(a.items, "confirmed", /Number of pages/)?.value).toBe("5");
    expect(find(a.items, "confirmed", /Budget/)?.quotes[0].text).toContain("25,000");
    expect(find(a.items, "confirmed", /Deadline/)?.quotes[0].text).toBe("by 20 December");
    expect(find(a.items, "confirmed", /Who does what/)?.quotes[0].text).toMatch(/send the photos and text/);
    expect(find(a.items, "confirmed", /Online ordering/)).toBeTruthy();
  });
  it("flags the 'like Zomato' reference and 'clean'/'simple' as unclear", () => {
    expect(find(a.items, "unclear", /reference/)?.quotes[0].text).toMatch(/like Zomato/);
    expect(find(a.items, "unclear", /clean/)).toBeTruthy();
  });
  it("does not ask for things already stated", () => {
    expect(find(a.items, "missing", /^Budget$/)).toBeUndefined();
    expect(find(a.items, "missing", /Number of pages/)).toBeUndefined();
    expect(find(a.items, "missing", /provides content/)).toBeUndefined();
  });
});

describe("other samples", () => {
  it("logo request: urgency, taste words, unlimited revisions and payment terms flagged", () => {
    const a = analyze(SAMPLES[2].text);
    expect(a.projectType).toBe("Logo / branding");
    for (const re of [/ASAP/, /creative/, /premium/, /Unlimited revisions|unlimited revisions/, /pay after/, /like Apple/]) {
      expect(find(a.items, "unclear", re), String(re)).toBeTruthy();
    }
    expect(find(a.items, "unclear", /Possible conflict/)).toBeUndefined();
  });
  it("app request: 'etc.' is open-ended scope and 'before the new year' is a relative date", () => {
    const a = analyze(SAMPLES[3].text);
    expect(a.projectType).toBe("App");
    expect(find(a.items, "unclear", /etc/)).toBeTruthy();
    expect(find(a.items, "confirmed", /Deadline/)?.detail).toMatch(/relative/);
    expect(find(a.items, "missing", /platforms/)).toBeTruthy();
  });
  it("detects conflicts", () => {
    const a = analyze("I want a simple website but with advanced features, cheap but premium.");
    expect(a.items.filter((i) => i.title.startsWith("Possible conflict")).length).toBe(2);
  });
  it("handles text with no recognisable deliverable", () => {
    const a = analyze("Hi, can you help me with my project?");
    expect(a.projectType).toBe("Not stated");
    expect(find(a.items, "missing", /What exactly is to be delivered/)).toBeTruthy();
  });
  it("does not treat 'quick question' as urgency", () => {
    const a = analyze("I have a quick question about a website.");
    expect(find(a.items, "unclear", /quick/)).toBeUndefined();
  });
});

describe("quote verification", () => {
  it("passes for every generated quote", () => {
    for (const s of SAMPLES) {
      const a = analyze(s.text);
      expect(a.quoteCheck.dropped).toBe(0);
      expect(a.quoteCheck.passed).toBe(a.quoteCheck.checked);
      for (const i of a.items) for (const q of i.quotes) expect(a.text.slice(q.start, q.end)).toBe(q.text);
    }
  });
  it("drops an item whose quote is not in the text", () => {
    const a = analyze("Build a website.");
    const fake: Item = {
      id: "fake", status: "confirmed", category: "Feature", title: "Invented", detail: "", priority: 3,
      quotes: [{ start: 0, end: 7, text: "payment" }],
    };
    const v = verifyQuotes({ ...a, items: [...a.items, fake] });
    expect(v.items.find((i) => i.id === "fake")).toBeUndefined();
    expect(v.quoteCheck.dropped).toBe(1);
  });
});

describe("exports", () => {
  const a = analyze("Build a modern website quickly.");
  const views = applyAnswers(a, {});
  it("brief marks unresolved fields as To be confirmed and quotes the request", () => {
    const b = buildBrief(a, views);
    expect(b).toContain("> Build a modern website quickly.");
    expect(b).toContain("Number of pages: To be confirmed");
    expect(b).toContain("Budget: To be confirmed");
  });
  it("brief does not invent a page count or deadline", () => {
    const b = buildBrief(a, views);
    expect(b).not.toMatch(/Number of pages: \d/);
    expect(b).not.toMatch(/Deadline: (?!To be confirmed)/);
  });
  it("checklist lists confirmed deliverables and open items", () => {
    const c = buildChecklist(a, views);
    expect(c).toContain("- [ ] Website");
    expect(c).toContain("Waiting on the client");
  });
  it("questions are grouped by priority and numbered", () => {
    const q = buildQuestions(views);
    expect(q).toContain("Before I can quote:");
    expect(q).toMatch(/^1\. /m);
  });
  it("a user answer moves a point to confirmed, labelled as added by you", () => {
    const pages = a.items.find((i) => i.title === "Number of pages")!;
    const v = applyAnswers(a, { [pages.id]: "6 pages" });
    expect(v.find((x) => x.id === pages.id)?.eff).toBe("confirmed");
    expect(buildBrief(a, v)).toContain("Number of pages: 6 pages (added by you");
    expect(buildQuestions(v)).not.toContain("How many pages");
  });
});

describe("never over-confirm (regression)", () => {
  const confirmedTitles = (t: string) =>
    analyze(t).items.filter((i) => i.status === "confirmed").map((i) => i.title);

  it("does not treat a business or brand name as the audience", () => {
    expect(confirmedTitles("I need a website for my colour brand.")).not.toContain("Purpose and audience");
    expect(confirmedTitles("Need a logo for my bakery.")).not.toContain("Purpose and audience");
  });
  it("still confirms an audience that is clearly stated", () => {
    expect(confirmedTitles("Build an app for my clients to book appointments.")).toContain("Purpose and audience");
    expect(confirmedTitles("We want an app for our gym members.")).toContain("Purpose and audience");
  });
  it("does not treat a mentioned person as the approver", () => {
    expect(confirmedTitles("Write a report for my boss on sales, 10 pages.")).not.toContain("Who approves the work");
  });
  it("does not treat the word server as a hosting decision", () => {
    expect(confirmedTitles("Build a web app. The server team will handle the API.")).not.toContain("Hosting and domain");
  });
  it("does not treat bare delivery or size as settled", () => {
    expect(confirmedTitles("Make an online store. Delivery in 3 days.")).not.toContain("Shipping and delivery");
    expect(confirmedTitles("Design a poster, the size is up to you.")).not.toContain("Size and format");
  });
  it("does not treat the word data as a named source", () => {
    expect(confirmedTitles("Write a report on sales data, 10 pages.")).not.toContain("Sources and data");
  });
  it("every confirmed quote really appears in the text", () => {
    const t = "Build an online store, delivery across India. I will send the product photos.";
    for (const i of analyze(t).items.filter((x) => x.status !== "missing"))
      for (const q of i.quotes) expect(t.slice(q.start, q.end)).toBe(q.text);
  });
});

describe("bare budget amounts", () => {
  it("confirms 'budget is 200' and asks for the currency instead of marking budget missing", () => {
    const a = analyze("Build website for client within 10 hours budget is 200");
    const b = a.items.find((i) => i.status === "confirmed" && i.category === "Budget");
    expect(b?.quotes[0].text.toLowerCase()).toBe("budget is 200");
    expect(find(a.items, "missing", /^Budget$/)).toBeUndefined();
    expect(find(a.items, "missing", /Budget currency/)).toBeTruthy();
  });
  it("handles other orderings and punctuation", () => {
    for (const x of ["My budget: 500", "budget of about 1,500", "we have a 300 budget"]) {
      const a = analyze(`Need a logo. ${x}`);
      expect(a.items.some((i) => i.status === "confirmed" && i.category === "Budget"), x).toBe(true);
    }
  });
  it("does not confirm a budget when none is stated", () => {
    const a = analyze("Build a website. No budget yet, budget is flexible.");
    expect(a.items.some((i) => i.status === "confirmed" && i.category === "Budget")).toBe(false);
  });
  it("does not treat '$200' as currency-less", () => {
    const a = analyze("Build a website, budget is $200");
    expect(find(a.items, "missing", /Budget currency/)).toBeUndefined();
  });
});
