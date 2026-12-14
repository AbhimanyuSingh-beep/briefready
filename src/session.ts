import type { Analysis } from "./types";
import type { AnswerSources, Answers } from "./exporters";
import { initialVersion } from "./versions";
import type { Version } from "./versions";

/**
 * The session lives only in this browser's localStorage. Nothing is sent anywhere.
 * Every read and write is wrapped in try/catch: storage can be missing, full,
 * blocked or hold something unexpected, and the app must work without it.
 */

export const SESSION_KEY = "briefready.session.v1";

export interface Session {
  analysis: Analysis;
  answers: Answers;
  sources: AnswerSources;
  versions: Version[];
  qMode?: "choices" | "plain";
}

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStore(): Store | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === "string";
const isStringMap = (x: unknown): x is Record<string, string> => isObj(x) && Object.values(x).every(isStr);
const isSourceMap = (x: unknown): x is AnswerSources => isObj(x) && Object.values(x).every((v) => v === "typed" || v === "option");

function validAnalysis(a: unknown): a is Analysis {
  if (!isObj(a) || !isStr(a.text) || !isStr(a.projectType) || !Array.isArray(a.items) || !isObj(a.quoteCheck)) return false;
  const text = a.text;
  return a.items.every((i) => {
    if (!isObj(i) || !isStr(i.id) || !isStr(i.title) || !isStr(i.detail) || !isStr(i.category)) return false;
    if (i.status !== "confirmed" && i.status !== "unclear" && i.status !== "missing") return false;
    if (![1, 2, 3].includes(i.priority as number)) return false;
    if (!Array.isArray(i.quotes)) return false;
    // The core rule: every quote exists, word for word, in the request that was pasted
    return i.quotes.every((q) => isObj(q) && isStr(q.text) && typeof q.start === "number" && typeof q.end === "number" && text.slice(q.start, q.end) === q.text);
  });
}

function validVersion(v: unknown): v is Version {
  return isObj(v) && isStr(v.id) && isStr(v.label) && isStr(v.createdAt) && isStringMap(v.answers) && isSourceMap(v.sources) && (v.replyText === undefined || isStr(v.replyText)) && (v.changes === undefined || Array.isArray(v.changes));
}

/** Parse and check stored text. Returns null for anything that is not a valid session. */
export function parseSession(raw: string | null): Session | null {
  if (!raw) return null;
  try {
    const d: unknown = JSON.parse(raw);
    if (!isObj(d) || !validAnalysis(d.analysis) || !isStringMap(d.answers) || !isSourceMap(d.sources)) return null;
    if (!Array.isArray(d.versions) || !d.versions.every(validVersion)) return null;
    const versions = d.versions.length ? (d.versions as Version[]) : [initialVersion(d.answers, d.sources)];
    return {
      analysis: d.analysis,
      answers: d.answers,
      sources: d.sources,
      versions,
      qMode: d.qMode === "plain" ? "plain" : "choices",
    };
  } catch {
    return null;
  }
}

export function loadSession(store: Store | null = browserStore()): Session | null {
  try {
    return store ? parseSession(store.getItem(SESSION_KEY)) : null;
  } catch {
    return null;
  }
}

/** Returns true when the session was stored. */
export function saveSession(session: Session, store: Store | null = browserStore()): boolean {
  try {
    if (!store) return false;
    store.setItem(SESSION_KEY, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}

export function clearSession(store: Store | null = browserStore()): void {
  try {
    store?.removeItem(SESSION_KEY);
  } catch {
    /* nothing to do: storage is unavailable */
  }
}
