import { useId, useMemo, useState } from "react";
import type { Analysis } from "../types";
import type { AnswerSources, Answers } from "../exporters";
import type { Change } from "../merge";
import { entriesForVersion, planReply } from "../versions";
import type { ReviewPlan, Version } from "../versions";

interface MergePanelProps {
  analysis: Analysis;
  versions: Version[];
  answers: Answers;
  sources: AnswerSources;
  /** Called with only the changes the user accepted. The user approves every change. */
  onApply: (accepted: Change[], replyText: string) => void;
}

/**
 * "Client replied? Paste their answer".
 * Finds the answers, shows each one with the client's exact words, and applies
 * nothing until the user ticks it and presses Apply.
 */
export function MergePanel({ analysis, versions, answers, sources, onApply }: MergePanelProps) {
  const uid = useId();
  const [reply, setReply] = useState("");
  const [against, setAgainst] = useState<string>("");
  const [plan, setPlan] = useState<ReviewPlan | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [done, setDone] = useState("");

  const latest = versions[versions.length - 1];
  const matchVersion = versions.find((v) => v.id === against) ?? latest;
  const titleOf = useMemo(() => new Map(analysis.items.map((i) => [i.id, i.title])), [analysis]);

  const find = () => {
    if (!matchVersion) return;
    setDone("");
    const p = planReply(reply, entriesForVersion(analysis, matchVersion), answers, versions);
    setPlan(p);
    // Only readings the tool is sure about start ticked
    setChecked(new Set(p.changes.filter((c) => c.confidence === "exact").map((c) => c.itemId)));
  };

  const toggle = (id: string) =>
    setChecked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const accepted = plan ? plan.changes.filter((c) => checked.has(c.itemId)) : [];

  const apply = () => {
    if (!plan || !accepted.length) return;
    const n = accepted.length;
    onApply(accepted, reply);
    setPlan(null);
    setChecked(new Set());
    setReply("");
    setDone(`Applied ${n} change${n === 1 ? "" : "s"}. The brief is now a new version.`);
  };

  const noOpenQuestions = matchVersion ? entriesForVersion(analysis, matchVersion).length === 0 : true;

  return (
    <section className="merge-card" aria-labelledby={`${uid}-h`}>
      <h2 className="section-title" id={`${uid}-h`}>
        Client replied? Paste their answer
      </h2>
      <p className="muted">
        Paste a short reply such as <code>1b 2a 3: 15 Dec</code>. You review every proposed change first; nothing is applied until you press Apply.
      </p>

      {versions.length > 1 && (
        <div className="merge-field">
          <label htmlFor={`${uid}-against`} className="merge-label">
            Question numbers come from the message of
          </label>
          <select id={`${uid}-against`} className="merge-select" value={matchVersion?.id ?? ""} onChange={(e) => { setAgainst(e.target.value); setPlan(null); }}>
            {[...versions].reverse().map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
                {v.id === latest?.id ? " (current)" : ""}
              </option>
            ))}
          </select>
          <span className="caption">Answered points drop out of the message, so numbers shift. Pick the version whose message you sent.</span>
        </div>
      )}

      <label htmlFor={`${uid}-reply`} className="merge-label">
        Client’s reply
      </label>
      <textarea
        id={`${uid}-reply`}
        className="merge-input"
        rows={4}
        value={reply}
        onChange={(e) => {
          setReply(e.target.value);
          setPlan(null);
          setDone("");
        }}
        placeholder={"1b 2a 3: 15 Dec"}
        spellCheck={false}
      />
      <div className="btn-row">
        <button type="button" className="btn btn-primary btn-small" onClick={find} disabled={!reply.trim()}>
          Find answers
        </button>
        {reply && (
          <button
            type="button"
            className="btn btn-secondary btn-small"
            onClick={() => {
              setReply("");
              setPlan(null);
              setDone("");
            }}
          >
            Clear
          </button>
        )}
      </div>
      <p className="caption merge-privacy">Matching happens in this browser. Nothing leaves the browser for this feature: there are no network calls. Your answers and versions are kept only in this browser’s local storage until you press “New request”.</p>

      <div role="status" aria-live="polite" className="merge-status">
        {done && <p className="merge-done">{done}</p>}
        {plan && plan.alreadyApplied && (
          <p className="merge-info">This reply was already applied in {plan.alreadyApplied}, so there is nothing new to add.</p>
        )}
        {plan && !plan.alreadyApplied && noOpenQuestions && (
          <p className="merge-info">That version has no open questions, so there is nothing to match against.</p>
        )}
        {plan && !plan.alreadyApplied && !noOpenQuestions && plan.changes.length === 0 && plan.unmatched.length === 0 && (
          <p className="merge-info">
            {plan.unchanged > 0
              ? "Every answer in that reply is already in the brief."
              : "No answers found. Use the number and letter from the message, for example 1b 2a 3: 15 Dec."}
          </p>
        )}
      </div>

      {plan && plan.changes.length > 0 && (
        <fieldset className="merge-review">
          <legend className="merge-legend">
            Proposed changes ({plan.changes.length}). Nothing is applied yet.
          </legend>
          <div className="btn-row">
            <button type="button" className="btn btn-pill btn-small" onClick={() => setChecked(new Set(plan.changes.map((c) => c.itemId)))}>
              Select all
            </button>
            <button type="button" className="btn btn-pill btn-small" onClick={() => setChecked(new Set())}>
              Select none
            </button>
            <span className="caption">
              {accepted.length} of {plan.changes.length} selected
            </span>
          </div>
          <ul className="merge-list">
            {plan.changes.map((c) => {
              const id = `${uid}-c-${c.itemId}`;
              const current = answers[c.itemId]?.trim();
              return (
                <li key={c.itemId} className={`merge-item${checked.has(c.itemId) ? " is-checked" : ""}`}>
                  <div className="merge-item-top">
                    <label htmlFor={id} className="merge-accept">
                      <input id={id} type="checkbox" checked={checked.has(c.itemId)} onChange={() => toggle(c.itemId)} />
                      <span>Accept</span>
                    </label>
                    <span className="merge-title">
                      Q{c.entryN} · {titleOf.get(c.itemId) ?? c.itemId}
                    </span>
                    {c.confidence === "check" && <span className="merge-flag">Check this one</span>}
                  </div>
                  <p className="merge-value">
                    <span className="merge-value-label">Proposed answer</span>
                    <strong>{c.value}</strong>
                    <span className="caption">{c.kind === "option" ? " (one of the offered options)" : " (the client’s own words)"}</span>
                  </p>
                  {current && (
                    <p className="caption">
                      Replaces: <s>{current}</s>
                    </p>
                  )}
                  <blockquote className="quote merge-quote">
                    <span className="merge-quote-label">Client wrote</span> “{c.sourceText}”
                  </blockquote>
                  {c.note && <p className="caption merge-note">{c.note}</p>}
                </li>
              );
            })}
          </ul>
          <div className="btn-row">
            <button type="button" className="btn btn-primary" onClick={apply} disabled={accepted.length === 0}>
              Apply {accepted.length} change{accepted.length === 1 ? "" : "s"}
            </button>
            <span className="caption">Applied answers are labelled “chosen by you from the options” or “added by you”.</span>
          </div>
        </fieldset>
      )}

      {plan && plan.unmatched.length > 0 && (
        <div className="merge-unmatched" role="group" aria-label="Could not match">
          <h3 className="merge-sub">Could not match ({plan.unmatched.length})</h3>
          <p className="caption">Nothing was guessed for these. Add them by hand on the Review tab if you want them in the brief.</p>
          <ul className="merge-list">
            {plan.unmatched.map((u, i) => (
              <li key={`${i}-${u.sourceText}`} className="merge-item">
                <blockquote className="quote merge-quote">“{u.sourceText}”</blockquote>
                <p className="caption merge-note">{u.reason}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
