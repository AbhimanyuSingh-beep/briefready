import type { Analysis } from "./types";
import { applyAnswers, countByStatus, questionEntries } from "./exporters";
import type { AnswerSources, Answers, QuestionEntry } from "./exporters";
import { normalizeReply, parseReply } from "./merge";
import type { Change, Unmatched } from "./merge";

/**
 * Version history. v1 is the state right after the analysis; every approved
 * merge (or restore) adds the next version. Old versions are never changed or
 * removed, so the history is a complete record of what the brief said and why.
 */

export interface DiffEntry {
  itemId: string;
  /** Title of the point, e.g. "Deadline" */
  title: string;
  /** Answer in the earlier version, or null when the point had none */
  from: string | null;
  /** Answer in the later version, or null when the answer was removed */
  to: string | null;
  /** The client's exact words, when the change came from a pasted reply */
  clientWords?: string;
}

export interface Version {
  id: string;
  /** "v1", "v2", ... */
  label: string;
  /** ISO time the version was made */
  createdAt: string;
  answers: Answers;
  sources: AnswerSources;
  /** The pasted client reply this version was made from */
  replyText?: string;
  /** What changed compared with the version before it */
  changes?: DiffEntry[];
  /** Set when this version was made by restoring an older one */
  restoredFrom?: string;
}

const copy = <T extends Record<string, string>>(o: T): T => ({ ...o });
const clean = (a: Answers): Answers => Object.fromEntries(Object.entries(a).filter(([, v]) => v.trim()));

/** v1: the state right after the analysis (or whatever has been answered by hand so far). */
export function initialVersion(answers: Answers = {}, sources: AnswerSources = {}, now: Date = new Date()): Version {
  return { id: "v1", label: "v1", createdAt: now.toISOString(), answers: copy(clean(answers)), sources: copy(sources) };
}

export const currentVersion = (versions: Version[]): Version | undefined => versions[versions.length - 1];

export function findVersion(versions: Version[], id: string): Version | undefined {
  return versions.find((v) => v.id === id);
}

/**
 * The points whose answer differs between two versions.
 * `analysis` supplies the titles; without it the item id is used.
 */
export function diffVersions(prev: Pick<Version, "answers">, next: Pick<Version, "answers">, analysis?: Pick<Analysis, "items">): DiffEntry[] {
  const titles = new Map((analysis?.items ?? []).map((i) => [i.id, i.title]));
  const ids = [...new Set([...titles.keys(), ...Object.keys(prev.answers), ...Object.keys(next.answers)])];
  const out: DiffEntry[] = [];
  for (const id of ids) {
    const from = prev.answers[id]?.trim() || null;
    const to = next.answers[id]?.trim() || null;
    if (from === to) continue;
    out.push({ itemId: id, title: titles.get(id) ?? id, from, to });
  }
  return out;
}

/** Settled points ("confirmed") for a set of answers. */
export function settledCount(analysis: Analysis, answers: Answers, sources: AnswerSources = {}) {
  const c = countByStatus(applyAnswers(analysis, answers, sources));
  return { ...c, total: analysis.items.length };
}

/** The numbered questions as the client saw them in the message built from this version. */
export function entriesForVersion(analysis: Analysis, version: Pick<Version, "answers" | "sources">): QuestionEntry[] {
  return questionEntries(applyAnswers(analysis, version.answers, version.sources), "choices");
}

export interface ReviewPlan {
  changes: Change[];
  unmatched: Unmatched[];
  /** Label of the version that already used this exact reply, when it was pasted before */
  alreadyApplied?: string;
  /** Proposed answers that equal what the brief already says, left out of `changes` */
  unchanged: number;
}

/**
 * Read a pasted reply and keep only what would actually change something.
 * Pasting a reply that was already applied proposes nothing, even though the
 * question numbers may have moved since (answered points drop out of the message).
 */
export function planReply(reply: string, entries: QuestionEntry[], answers: Answers, versions: Version[]): ReviewPlan {
  const key = normalizeReply(reply);
  if (!key) return { changes: [], unmatched: [], unchanged: 0 };
  const seen = versions.find((v) => v.replyText && normalizeReply(v.replyText) === key);
  if (seen) return { changes: [], unmatched: [], alreadyApplied: seen.label, unchanged: 0 };
  const parsed = parseReply(reply, entries);
  const changes = parsed.changes.filter((c) => (answers[c.itemId]?.trim() ?? "") !== c.value.trim());
  return { changes, unmatched: parsed.unmatched, unchanged: parsed.changes.length - changes.length };
}

export interface ApplyResult {
  versions: Version[];
  answers: Answers;
  sources: AnswerSources;
  /** The new version, or undefined when nothing changed */
  created?: Version;
}

/**
 * Write the changes the user accepted into the answers and make the next version.
 * Option answers are stored as "option" ("chosen by you from the options"), the client's
 * own words as "typed" ("added by you"). With nothing to apply, nothing is created.
 */
export function applyChanges(
  versions: Version[],
  analysis: Analysis,
  answers: Answers,
  sources: AnswerSources,
  accepted: Change[],
  replyText: string,
  now: Date = new Date(),
): ApplyResult {
  const nextAnswers: Answers = copy(answers);
  const nextSources: AnswerSources = copy(sources);
  const words = new Map<string, string>();
  for (const c of accepted) {
    const v = c.value.trim();
    if (!v || (nextAnswers[c.itemId]?.trim() ?? "") === v) continue;
    nextAnswers[c.itemId] = v;
    nextSources[c.itemId] = c.kind === "option" ? "option" : "typed";
    words.set(c.itemId, c.sourceText);
  }
  if (!words.size) return { versions, answers, sources };
  // Compared with the last saved version, so hand edits made since then are listed honestly too
  const base = currentVersion(versions);
  const changes = diffVersions(base ?? { answers: {} }, { answers: nextAnswers }, analysis).map((d) => ({ ...d, clientWords: words.get(d.itemId) }));
  const n = versions.length + 1;
  const created: Version = {
    id: `v${n}`,
    label: `v${n}`,
    createdAt: now.toISOString(),
    answers: nextAnswers,
    sources: nextSources,
    replyText,
    changes,
  };
  return { versions: [...versions, created], answers: nextAnswers, sources: nextSources, created };
}

/**
 * Restore an older version. History is kept: the restore is a NEW version
 * with the old answers, and every earlier version stays as it was.
 */
export function restoreVersion(versions: Version[], id: string, analysis: Analysis, now: Date = new Date()): ApplyResult {
  const target = findVersion(versions, id);
  const base = currentVersion(versions);
  if (!target || !base || target.id === base.id) return { versions, answers: base?.answers ?? {}, sources: base?.sources ?? {} };
  const n = versions.length + 1;
  const created: Version = {
    id: `v${n}`,
    label: `v${n}`,
    createdAt: now.toISOString(),
    answers: copy(target.answers),
    sources: copy(target.sources),
    changes: diffVersions(base, target, analysis),
    restoredFrom: target.label,
  };
  return { versions: [...versions, created], answers: created.answers, sources: created.sources, created };
}

const sameMap = (a: Record<string, string>, b: Record<string, string>) => {
  const ka = Object.keys(a).filter((k) => a[k]?.trim());
  const kb = Object.keys(b).filter((k) => b[k]?.trim());
  return ka.length === kb.length && ka.every((k) => a[k].trim() === b[k]?.trim());
};

/** True when the live answers differ from a saved version (for example after typing an answer by hand). */
export const isDirty = (version: Pick<Version, "answers" | "sources"> | undefined, answers: Answers, sources: AnswerSources): boolean =>
  !version || !sameMap(version.answers, answers) || !sameMap(version.sources, Object.fromEntries(Object.entries(sources).filter(([k]) => answers[k]?.trim())));
