import type { QuestionEntry } from "./exporters";
import { LETTERS } from "./picker";

/**
 * Answer merge: reads the client's short reply ("1b 2a 3: 15 Dec") and proposes
 * answers for the numbered questions of the multiple-choice message.
 *
 * Rules that never bend:
 *  - Nothing is applied here. This only PROPOSES changes; the caller shows them
 *    and the user approves each one.
 *  - Nothing is invented. If a line is ambiguous it is listed as unmatched.
 *  - Free-text values keep the client's own words (trimmed, nothing else).
 *  - sourceText is always the exact slice of the reply the change came from.
 */

export type Confidence = "exact" | "check";

export interface Change {
  itemId: string;
  /** The question number the client answered (as shown in the message) */
  entryN: number;
  /** The answer to store: an option label ("Within 1 week"), "Label: value", or the client's own words */
  value: string;
  /** option = one of the offered choices; free = the client's own words */
  kind: "option" | "free";
  /** Exact slice of the reply this change was read from */
  sourceText: string;
  /** exact = unambiguous reading; check = a reading the user should look at before accepting */
  confidence: Confidence;
  /** Why it needs a look, when it does */
  note?: string;
}

export interface Unmatched {
  /** Exact slice of the reply that could not be matched */
  sourceText: string;
  reason: string;
  entryN?: number;
}

export interface ParseResult {
  changes: Change[];
  unmatched: Unmatched[];
}

// ---- head patterns: where an answer starts ---------------------------------
const PREFIX = String.raw`(?:q(?:uestion)?\.?[ \t]*|#[ \t]*)?`;
/** "1b", "Q1b" */
const COMPACT = new RegExp(`${PREFIX}(\\d{1,3})([a-j])(?![a-z0-9])`, "iy");
/** "1)", "Q1:", "3 - ", "1-b", "1. " (not "10:30", "1.5", "15-20") */
const DELIM = new RegExp(`${PREFIX}(\\d{1,3})[ \\t]*([).:\\-\\u2013\\u2014=])(?!\\d)[ \\t]*`, "iy");
/** "1 b" (line start only) */
const SPACED = new RegExp(`${PREFIX}(\\d{1,3})[ \\t]+([a-j])(?![a-z0-9])`, "iy");
const STANDALONE_LETTER = /([a-j])(?![A-Za-z0-9])/iy;

function sticky(re: RegExp, s: string, at: number): RegExpExecArray | null {
  re.lastIndex = at;
  return re.exec(s);
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Lower-cased, whitespace-collapsed reply text, used to recognise a reply that was already applied. */
export const normalizeReply = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function lettersFor(e: QuestionEntry): string {
  const last = LETTERS[e.options ? e.options.length : 0];
  return `a to ${last}`;
}

/** True when a new answer starts at this position (used to find where free text ends). */
function headAt(line: string, k: number): boolean {
  return Boolean(sticky(COMPACT, line, k) || sticky(DELIM, line, k));
}

/**
 * Where a free-text answer that starts at `from` ends: at the end of the line,
 * at a comma or semicolon followed by a new answer, or at a later, known
 * answer such as "5b" or "5:" (only for higher question numbers, so "3D models" stays text).
 */
function textEnd(line: string, from: number, curN: number, byN: Map<number, QuestionEntry>): number {
  for (let j = from; j < line.length; j++) {
    const ch = line[j];
    if (ch === "," || ch === ";") {
      let k = j + 1;
      while (k < line.length && /[ \t]/.test(line[k])) k++;
      if (headAt(line, k)) return j;
    } else if (/[ \t]/.test(ch)) {
      let k = j;
      while (k < line.length && /[ \t]/.test(line[k])) k++;
      const m = sticky(COMPACT, line, k);
      if (m) {
        const n = Number(m[1]);
        const e = byN.get(n);
        const idx = LETTERS.indexOf(m[2].toLowerCase());
        if (e && e.options && n > curN && idx <= e.options.length) return j;
      }
      // "20k 3: about 5 pages": a later, known question written as "3:" or "3)" (not "3 -", so "4 - 6 weeks" stays text)
      const d = sticky(DELIM, line, k);
      if (d && (d[2] === ":" || d[2] === ")")) {
        const n = Number(d[1]);
        if (n > curN && byN.has(n)) return j;
      }
    }
  }
  return line.length;
}

type LabelMatch =
  | { kind: "option"; idx: number; value?: string; confidence: Confidence; note?: string }
  | { kind: "needs-value"; idx: number }
  | { kind: "ambiguous" }
  | null;

/** Match a written-out answer against the option labels of a question. */
function matchLabel(body: string, options: NonNullable<QuestionEntry["options"]>): LabelMatch {
  const nb = norm(body);
  if (!nb) return null;
  // 1. the label written out in full
  for (let i = 0; i < options.length; i++) {
    if (norm(options[i].label) === nb) return options[i].needsValue ? { kind: "needs-value", idx: i } : { kind: "option", idx: i, confidence: "exact" };
  }
  // 2. "A specific date: 15 Dec" for options that take a value
  for (let i = 0; i < options.length; i++) {
    if (!options[i].needsValue) continue;
    const m = new RegExp(`^${esc(options[i].label)}[ \\t]*[:\\-\\u2013\\u2014]?[ \\t]*(.+)$`, "i").exec(body.trim());
    if (m && m[1].trim()) return { kind: "option", idx: i, value: m[1].trim(), confidence: "exact" };
  }
  // 3. a part of one label ("1 week" for "Within 1 week") or a label plus a few extra words
  const hits: number[] = [];
  options.forEach((o, i) => {
    const nl = ` ${norm(o.label)} `;
    if (nl.includes(` ${nb} `) || ` ${nb} `.startsWith(nl)) hits.push(i);
  });
  if (hits.length === 1) {
    const i = hits[0];
    if (options[i].needsValue) return null; // cannot prove a value from a label fragment
    return { kind: "option", idx: i, confidence: "check", note: `Read as the option “${options[i].label}”. Check it is what the client meant.` };
  }
  if (hits.length > 1) return { kind: "ambiguous" };
  return null;
}

/**
 * Read a client reply against the numbered questions of the message that was sent.
 * Pure: no side effects, nothing is applied.
 */
export function parseReply(reply: string, entries: QuestionEntry[]): ParseResult {
  const byN = new Map<number, QuestionEntry>(entries.map((e) => [e.n, e]));
  const found: { change: Change; pos: number }[] = [];
  const unmatchedAt: { u: Unmatched; pos: number }[] = [];

  const lines = reply.split("\n");
  let base = 0;
  for (const raw of lines) {
    const line = raw.endsWith("\r") ? raw.slice(0, -1) : raw;
    scanLine(line, base);
    base += raw.length + 1;
  }

  function scanLine(line: string, off: number) {
    const bullet = /^[ \t]*(?:[-*\u2022][ \t]+)?/.exec(line)![0].length;
    let i = bullet;
    let answered = false; // an answer was already read on this line
    let matchedAny = false;

    const slice = (a: number, b: number) => reply.slice(off + a, off + b);
    const trimEnd = (a: number, b: number) => {
      let e = b;
      while (e > a && /[\s,;]/.test(line[e - 1])) e--;
      return e;
    };
    const bad = (a: number, b: number, reason: string, entryN?: number) => {
      const e = trimEnd(a, b);
      unmatchedAt.push({ u: { sourceText: slice(a, e), reason, entryN }, pos: off + a });
    };

    while (i < line.length) {
      const atStart = i === bullet;
      const okBoundary = atStart || /[\s,;(]/.test(line[i - 1]);
      if (!okBoundary) {
        i++;
        continue;
      }
      let m: RegExpExecArray | null = sticky(COMPACT, line, i);
      let form: "compact" | "delim" | "spaced" = "compact";
      if (!m) {
        m = sticky(DELIM, line, i);
        form = "delim";
      }
      if (!m && atStart) {
        m = sticky(SPACED, line, i);
        form = "spaced";
      }
      if (!m) {
        i++;
        continue;
      }

      const headStart = i;
      const n = Number(m[1]);
      const entry = byN.get(n);
      const trusted = atStart || answered; // a head found in the middle of chatter needs a look
      const headEnd = m.index + m[0].length;
      matchedAny = true;

      // The letter written right after the number (1b, 1 b), or standing alone after a separator (1-b, 2) a)
      let letterCh: string | null = null;
      let letterEnd = headEnd;
      if (form === "compact") {
        letterCh = m[2];
      } else if (form === "spaced") {
        letterCh = m[2];
      } else {
        const l = sticky(STANDALONE_LETTER, line, headEnd);
        if (l) {
          letterCh = l[1];
          letterEnd = headEnd + 1;
        }
      }
      if (form !== "delim") letterEnd = headEnd;

      const nextIsAnswer = (from: number) => {
        let k = from;
        while (k < line.length && /[ \t,;]/.test(line[k])) k++;
        return k >= line.length || headAt(line, k);
      };

      // ---- unknown question number
      if (!entry) {
        const end = letterCh && form !== "delim" ? letterEnd : textEnd(line, headEnd, n, byN);
        bad(headStart, end, `There is no question ${n} in the message.`);
        i = Math.max(end, headStart + 1);
        answered = true;
        continue;
      }

      const opts = entry.options;
      const addChange = (c: Omit<Change, "itemId" | "entryN">, a: number) =>
        found.push({ change: { itemId: entry.itemId, entryN: n, ...c }, pos: off + a });

      // ---- a letter is the answer?
      let useLetter = letterCh !== null;
      if (useLetter && form === "delim" && !opts && /^[ \t]+[^\s,;.!?)]/.test(line.slice(letterEnd)) && !nextIsAnswer(letterEnd)) {
        // "3: a few pages" on a question without letters: the "a" is just a word
        useLetter = false;
      }
      if (useLetter && letterCh && !opts) {
        bad(headStart, letterEnd, `Question ${n} has no lettered options, so “${letterCh}” cannot be matched.`, n);
        i = Math.max(letterEnd, headStart + 1);
        answered = true;
        continue;
      }
      if (useLetter && letterCh && opts) {
        const idx = LETTERS.indexOf(letterCh.toLowerCase());
        const after = line.slice(letterEnd);
        const wordsFollow = form !== "compact" && /^[ \t]+[^\s,;.!?)]/.test(after) && !nextIsAnswer(letterEnd);
        if (idx > opts.length) {
          const end = letterEnd;
          bad(headStart, end, `Question ${n} has no option “${letterCh}” (choices are ${lettersFor(entry)}).`, n);
          i = Math.max(end, headStart + 1);
          answered = true;
          continue;
        }

        // A bare "a" followed by words cannot be told apart from the English article.
        // Try the written-out label ("A price range: 2k"); otherwise propose nothing.
        if (wordsFollow && letterCh.toLowerCase() === "a" && form === "delim") {
          const end = textEnd(line, headEnd, n, byN);
          const body = line.slice(headEnd, trimEnd(headEnd, end)).trim();
          const lm = matchLabel(body, opts);
          if (lm?.kind === "option" || lm?.kind === "needs-value") {
            useLetter = false;
          } else {
            bad(headStart, end, `Could not tell if “a” means option a or the word “a” in question ${n}. Not applied.`, n);
            i = Math.max(end, headStart + 1);
            answered = true;
            continue;
          }
        }
      }
      if (useLetter && letterCh && opts) {
        const idx = LETTERS.indexOf(letterCh.toLowerCase());
        const isElse = idx === opts.length;
        const needsValue = !isElse && Boolean(opts[idx].needsValue);

        if (!isElse && !needsValue) {
          const sourceEnd = letterEnd;
          const spaced = form === "spaced";
          addChange(
            {
              value: opts[idx].label,
              kind: "option",
              sourceText: slice(headStart, sourceEnd),
              confidence: trusted && !spaced ? "exact" : "check",
              note: !trusted ? "Found in the middle of a sentence." : spaced ? "Number and letter were separated by a space." : undefined,
            },
            headStart,
          );
          i = Math.max(sourceEnd, headStart + 1);
          answered = true;
          continue;
        }

        // "something else" letter, or an option with a blank: the text after the letter is the value
        let vs = letterEnd;
        while (vs < line.length && /[ \t:\-\u2013\u2014.)]/.test(line[vs])) vs++;
        // "4a 5b": the next thing is a new answer, so this one has no value
        const hasNextHead = sticky(COMPACT, line, vs) && byN.has(Number(sticky(COMPACT, line, vs)![1])) && Number(sticky(COMPACT, line, vs)![1]) !== n;
        const end = hasNextHead ? vs : textEnd(line, vs, n, byN);
        const valueEnd = trimEnd(vs, end);
        const value = hasNextHead ? "" : line.slice(vs, valueEnd).trim();
        if (!value) {
          bad(headStart, Math.max(letterEnd, trimEnd(headStart, end)), isElse ? `Question ${n}: “something else” has no text after it.` : `Question ${n}: “${opts[idx].label}” needs a value (a date or an amount) and none was given.`, n);
          i = Math.max(hasNextHead ? vs : end, headStart + 1);
          answered = true;
          continue;
        }
        addChange(
          {
            value: isElse ? value : `${opts[idx].label}: ${value}`,
            kind: isElse ? "free" : "option",
            sourceText: slice(headStart, valueEnd),
            confidence: trusted ? "exact" : "check",
            note: trusted ? undefined : "Found in the middle of a sentence.",
          },
          headStart,
        );
        i = Math.max(end, headStart + 1);
        answered = true;
        continue;
      }

      // ---- written-out answer: an option label or free text
      const bodyStart = headEnd;
      const end = textEnd(line, bodyStart, n, byN);
      const bodyEnd = trimEnd(bodyStart, end);
      const body = line.slice(bodyStart, bodyEnd).trim();
      if (!body) {
        bad(headStart, Math.max(bodyStart, bodyEnd), `Question ${n} has a number but no answer.`, n);
        i = Math.max(end, headStart + 1);
        answered = true;
        continue;
      }
      const srcText = slice(headStart, bodyEnd);
      if (opts) {
        const lm = matchLabel(body, opts);
        if (lm?.kind === "ambiguous") {
          bad(headStart, bodyEnd, `“${body}” fits more than one option of question ${n}. Not applied.`, n);
        } else if (lm?.kind === "needs-value") {
          bad(headStart, bodyEnd, `Question ${n}: “${opts[lm.idx].label}” needs a value (a date or an amount) and none was given.`, n);
        } else if (lm?.kind === "option") {
          const label = opts[lm.idx].label;
          addChange(
            {
              value: lm.value ? `${label}: ${lm.value}` : label,
              kind: "option",
              sourceText: srcText,
              confidence: trusted ? lm.confidence : "check",
              note: lm.note ?? (trusted ? undefined : "Found in the middle of a sentence."),
            },
            headStart,
          );
        } else {
          addChange({ value: body, kind: "free", sourceText: srcText, confidence: trusted ? "exact" : "check", note: trusted ? undefined : "Found in the middle of a sentence." }, headStart);
        }
      } else {
        addChange({ value: body, kind: "free", sourceText: srcText, confidence: trusted ? "exact" : "check", note: trusted ? undefined : "Found in the middle of a sentence." }, headStart);
      }
      i = Math.max(end, headStart + 1);
      answered = true;
    }

    // A line that starts with a number but gave us nothing: show it instead of silently dropping it
    if (!matchedAny && /^[ \t]*(?:[-*\u2022][ \t]+)?(?:q(?:uestion)?\.?[ \t]*|#[ \t]*)?\d/i.test(line)) {
      const t = line.trim();
      if (t) {
        const a = line.indexOf(t);
        unmatchedAt.push({ u: { sourceText: slice(a, a + t.length), reason: "Could not read an answer from this line." }, pos: off + a });
      }
    }
  }

  // Duplicates: the last answer for a question wins, and is marked "check"
  const byItem = new Map<string, { change: Change; pos: number }>();
  for (const f of found) {
    const prev = byItem.get(f.change.itemId);
    if (prev) {
      f.change = {
        ...f.change,
        confidence: "check",
        note: `Question ${f.change.entryN} was answered twice. Kept the last one (earlier: “${prev.change.sourceText}”).`,
      };
      byItem.delete(f.change.itemId);
    }
    byItem.set(f.change.itemId, f);
  }
  const changes = [...byItem.values()].sort((a, b) => a.pos - b.pos).map((f) => f.change);
  const unmatched = unmatchedAt.sort((a, b) => a.pos - b.pos).map((x) => x.u);
  return { changes, unmatched };
}
