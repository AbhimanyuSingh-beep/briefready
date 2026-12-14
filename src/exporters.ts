import type { Analysis, Category, Item, Status } from "./types";
import { PRIORITY_LABEL } from "./analyzer";
import { letterFor, pickerFor, pickerQuestion } from "./picker";
import type { PickerOption } from "./picker";

export type Answers = Record<string, string>;
/** Where an answer came from: typed by the user, or picked from the option chips */
export type AnswerSources = Record<string, "typed" | "option">;
export interface View extends Item {
  /** Effective status: an answer added by the user counts as confirmed */
  eff: Status;
  answer?: string;
  answerSource?: "typed" | "option";
}

export function applyAnswers(a: Analysis, answers: Answers, sources: AnswerSources = {}): View[] {
  return a.items.map((i) => {
    const answer = answers[i.id]?.trim();
    return {
      ...i,
      eff: answer ? "confirmed" : i.status,
      answer: answer || undefined,
      answerSource: answer ? sources[i.id] ?? "typed" : undefined,
    };
  });
}

export const countByStatus = (views: View[]) => ({
  confirmed: views.filter((v) => v.eff === "confirmed").length,
  unclear: views.filter((v) => v.eff === "unclear").length,
  missing: views.filter((v) => v.eff === "missing").length,
});

const SECTIONS: { cat: Category; heading: string }[] = [
  { cat: "Deliverable", heading: "Deliverables" },
  { cat: "Feature", heading: "Features" },
  { cat: "Timeline", heading: "Timeline" },
  { cat: "Budget", heading: "Budget" },
  { cat: "Responsibility", heading: "Responsibilities" },
  { cat: "Constraint", heading: "Constraints" },
  { cat: "Decision", heading: "Decisions" },
  { cat: "Wording", heading: "Wording to clarify" },
];
const TBC = "To be confirmed";
const order: Record<Status, number> = { confirmed: 0, unclear: 1, missing: 2 };

function line(v: View): string {
  if (v.answer) {
    const how = v.answerSource === "option" ? "chosen by you from the options" : "added by you";
    return `- ${v.title}: ${v.answer} (${how}, not from the original request)`;
  }
  const q = v.quotes.map((x) => `“${x.text}”`).join(" and ");
  if (v.eff === "confirmed") {
    const value = v.value && !q.includes(v.value) ? `: ${v.value}` : "";
    return `- ${v.title}${value} (client wrote ${q})`;
  }
  if (v.eff === "unclear") return `- ${v.title}: ${TBC}. Client wrote ${q}, which is unclear`;
  return `- ${v.title}: ${TBC}`;
}

/** `versionLabel` (for example "v2") is added to the title when the brief belongs to a saved version. */
export function buildBrief(a: Analysis, views: View[], versionLabel?: string): string {
  const c = countByStatus(views);
  const total = views.length;
  const out: string[] = [];
  out.push(versionLabel ? `# Project brief ${versionLabel} (draft)` : "# Project brief (draft)", "");
  out.push(`_Built only from what the client wrote. Anything marked "${TBC}" still needs the client's answer._`, "");
  out.push("## Original request", "", ...a.text.trim().split("\n").map((l) => `> ${l}`), "");
  out.push("## Summary", "");
  out.push(`- Project type: ${a.projectType === "Not stated" ? TBC : a.projectType}`);
  out.push(`- Settled points: ${c.confirmed} of ${total} (${c.unclear} unclear, ${c.missing} missing)`, "");
  for (const s of SECTIONS) {
    const rows = views.filter((v) => v.category === s.cat).sort((x, y) => order[x.eff] - order[y.eff]);
    if (!rows.length) continue;
    out.push(`## ${s.heading}`, "", ...rows.map(line), "");
  }
  return out.join("\n").trimEnd() + "\n";
}

export function buildChecklist(a: Analysis, views: View[]): string {
  const out: string[] = ["# Deliverables checklist", ""];
  const todo = views.filter((v) => v.eff === "confirmed" && (v.category === "Deliverable" || v.category === "Feature"));
  out.push("## To deliver (confirmed)", "");
  if (todo.length) {
    for (const v of todo) out.push(`- [ ] ${v.title}${v.answer ? `: ${v.answer} (added by you)` : v.value ? `: ${v.value}` : ""}`);
  } else out.push(`- [ ] ${TBC}`);
  out.push("");
  const agreed = views.filter((v) => v.eff === "confirmed" && !["Deliverable", "Feature"].includes(v.category));
  if (agreed.length) {
    out.push("## Agreed details", "");
    for (const v of agreed) out.push(`- ${v.title}: ${v.answer ? `${v.answer} (added by you)` : v.value ?? v.quotes[0]?.text ?? ""}`);
    out.push("");
  }
  const open = views.filter((v) => v.eff !== "confirmed").sort((x, y) => x.priority - y.priority);
  out.push(`## Waiting on the client (${TBC})`, "");
  if (open.length) for (const v of open) out.push(`- [ ] ${v.title}: ${TBC}`);
  else out.push("- Nothing open. Every point is confirmed.");
  return out.join("\n") + "\n";
}

export interface QuestionEntry {
  /** Number shown to the client (1, 2, 3 ...) */
  n: number;
  itemId: string;
  priority: 1 | 2 | 3;
  /** The question text */
  text: string;
  /** Concrete options the client can choose from, when the point has them */
  options: PickerOption[] | null;
}

/** The numbered questions for every point that is still open. */
export function questionEntries(views: View[], mode: "choices" | "plain" = "choices"): QuestionEntry[] {
  const open = views.filter((v) => v.eff !== "confirmed" && v.question);
  const seen = new Set<string>();
  const out: QuestionEntry[] = [];
  let n = 1;
  for (const p of [1, 2, 3] as const) {
    for (const v of open.filter((x) => x.priority === p)) {
      const set = mode === "choices" ? pickerFor(v) : null;
      const text = set ? pickerQuestion(v, set) : v.question!;
      if (seen.has(text)) continue;
      seen.add(text);
      out.push({ n: n++, itemId: v.id, priority: p, text, options: set ? set.options : null });
    }
  }
  return out;
}

export function buildQuestions(views: View[], mode: "choices" | "plain" = "choices"): string {
  const entries = questionEntries(views, mode);
  if (!entries.length) return "Nothing left to ask. Every point is confirmed.\n";
  const out: string[] = ["Hi! Thanks for your request. Before I start, could you help me with a few quick questions?", ""];
  let last = 0;
  for (const e of entries) {
    if (e.priority !== last) {
      if (last) out.push("");
      out.push(`${PRIORITY_LABEL[e.priority]}:`);
      last = e.priority;
    }
    out.push(`${e.n}. ${e.text}`);
    if (e.options) {
      e.options.forEach((opt, i) => out.push(`   ${letterFor(i)}) ${opt.label}${opt.needsValue ? ": ____" : ""}`));
      out.push(`   ${letterFor(e.options.length)}) Something else: ____`);
    }
  }
  out.push("");
  if (entries.some((e) => e.options)) {
    out.push("To save time, you can reply with just the number and letter, for example: 1b 2a. If you pick a choice with a blank, add your answer after it, for example: 3e 15 Dec.");
  }
  out.push("Thanks! Once I have these answers I can confirm the scope and timeline.");
  return out.join("\n") + "\n";
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
