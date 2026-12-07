import type { Analysis, Category, Item, Status } from "./types";
import { PRIORITY_LABEL } from "./analyzer";

export type Answers = Record<string, string>;
export interface View extends Item {
  /** Effective status: an answer added by the user counts as confirmed */
  eff: Status;
  answer?: string;
}

export function applyAnswers(a: Analysis, answers: Answers): View[] {
  return a.items.map((i) => {
    const answer = answers[i.id]?.trim();
    return { ...i, eff: answer ? "confirmed" : i.status, answer: answer || undefined };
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
  if (v.answer) return `- ${v.title}: ${v.answer} (added by you, not from the original request)`;
  const q = v.quotes.map((x) => `“${x.text}”`).join(" and ");
  if (v.eff === "confirmed") {
    const value = v.value && !q.includes(v.value) ? `: ${v.value}` : "";
    return `- ${v.title}${value} (client wrote ${q})`;
  }
  if (v.eff === "unclear") return `- ${v.title}: ${TBC}. Client wrote ${q}, which is unclear`;
  return `- ${v.title}: ${TBC}`;
}

export function buildBrief(a: Analysis, views: View[]): string {
  const c = countByStatus(views);
  const total = views.length;
  const out: string[] = [];
  out.push("# Project brief (draft)", "");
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

export function buildQuestions(views: View[]): string {
  const open = views.filter((v) => v.eff !== "confirmed" && v.question);
  if (!open.length) return "Nothing left to ask. Every point is confirmed.\n";
  const seen = new Set<string>();
  const out: string[] = ["Hi! Thanks for your request. Before I start, could you help me with a few quick questions?", ""];
  let n = 1;
  for (const p of [1, 2, 3] as const) {
    const group = open.filter((v) => v.priority === p && !seen.has(v.question!));
    if (!group.length) continue;
    out.push(`${PRIORITY_LABEL[p]}:`);
    for (const v of group) {
      seen.add(v.question!);
      out.push(`${n++}. ${v.question}`);
    }
    out.push("");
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
