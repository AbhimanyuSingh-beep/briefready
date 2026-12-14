import { useEffect, useMemo, useRef, useState } from "react";
import { analyze, PRIORITY_LABEL } from "./analyzer";
import { enhanceWithAi } from "./aiClient";
import { applyAnswers, buildBrief, buildChecklist, buildQuestions, copyText, countByStatus, downloadText } from "./exporters";
import { OptionPicker } from "./components/OptionPicker";
import { MergePanel } from "./components/MergePanel";
import { VersionPanels } from "./components/VersionPanels";
import type { Change } from "./merge";
import { applyChanges, currentVersion, initialVersion, isDirty, restoreVersion } from "./versions";
import type { Version } from "./versions";
import { clearSession, loadSession, saveSession } from "./session";
import type { AnswerSources, Answers, View } from "./exporters";
import { SAMPLES } from "./samples";
import type { Analysis, Status } from "./types";
import { BriefPet, type PetMood } from "./components/BriefPet";
import {
  IconArrowRight,
  IconCards,
  IconChevron,
  IconCopy,
  IconDownload,
  IconPlus,
  IconReset,
  IconSearch,
  IconTable,
  IconX,
} from "./components/Icons";
import { ReviewTable } from "./components/ReviewTable";
import { ScopeCharts } from "./components/ScopeCharts";
import { Sidebar, type NavDestination } from "./components/Sidebar";

const MAX_CHARS = 8000;

const STATUS_INFO: Record<Status, { label: string; icon: string; blurb: string }> = {
  confirmed: { label: "Confirmed", icon: "✓", blurb: "Stated in the request" },
  unclear: { label: "Unclear", icon: "?", blurb: "Quoted, but needs a decision" },
  missing: { label: "Missing", icon: "!", blurb: "The request is silent" },
};

const SAMPLE_META = [
  { tag: "Web", tone: "lime" },
  { tag: "Local business", tone: "amber" },
  { tag: "Branding", tone: "coral" },
  { tag: "Mobile app", tone: "sky" },
] as const;

type Tab = "review" | "brief" | "checklist" | "questions";
type ViewMode = "cards" | "table";

const TAB_LABELS: Record<Tab, string> = {
  review: "Review",
  brief: "Brief",
  checklist: "Checklist",
  questions: "Questions",
};

function Badge({ status, text, isUser }: { status: Status; text?: string; isUser?: boolean }) {
  return (
    <span className={`badge badge-${status}${isUser ? " badge-user" : ""}`}>
      <span aria-hidden="true" className="badge-icon">
        {STATUS_INFO[status].icon}
      </span>
      <span>{text ?? STATUS_INFO[status].label}</span>
    </span>
  );
}

/** The original request with each quoted phrase highlighted. */
function Original({
  analysis,
  views,
  activeId,
  onPick,
}: {
  analysis: Analysis;
  views: View[];
  activeId: string | null;
  onPick: (id: string, status: Status) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const text = analysis.text;

  const segments = useMemo(() => {
    const cuts = new Set<number>([0, text.length]);
    for (const v of views) {
      for (const q of v.quotes) {
        cuts.add(q.start);
        cuts.add(q.end);
      }
    }
    const pts = [...cuts].sort((a, b) => a - b);
    const out: { s: number; e: number; ids: string[]; status?: Status }[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const s = pts[i];
      const e = pts[i + 1];
      const cover = views.filter((v) => v.quotes.some((q) => q.start <= s && q.end >= e));
      const primary = cover.find((v) => v.status === "unclear") ?? cover[0];
      out.push({ s, e, ids: cover.map((v) => v.id), status: primary ? primary.status : undefined });
    }
    return out;
  }, [text, views]);

  useEffect(() => {
    if (!activeId || !containerRef.current) return;
    const mark = containerRef.current.querySelector<HTMLElement>('[data-hl-active="true"]');
    mark?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeId]);

  return (
    <div ref={containerRef} className="original" data-testid="original-text">
      {segments.map((seg, i) => {
        const chunk = text.slice(seg.s, seg.e);
        if (!seg.ids.length || !seg.status) return <span key={i}>{chunk}</span>;
        const active = activeId !== null && seg.ids.includes(activeId);
        const targetId = seg.ids[0];
        const targetStatus = seg.status;
        return (
          <mark
            key={i}
            data-hl-active={active ? "true" : undefined}
            className={`hl hl-${targetStatus}${active ? " hl-active" : ""}`}
            tabIndex={0}
            role="button"
            aria-label={`${STATUS_INFO[targetStatus].label}: ${chunk}. Show in review`}
            onClick={() => onPick(targetId, targetStatus)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onPick(targetId, targetStatus);
              }
            }}
          >
            {chunk}
          </mark>
        );
      })}
    </div>
  );
}

function ItemCard({
  v,
  active,
  onPick,
  onAnswer,
}: {
  v: View;
  active: boolean;
  onPick: () => void;
  onAnswer: (id: string, value: string, source?: "typed" | "option") => void;
}) {
  const [draft, setDraft] = useState(v.answer ?? "");
  const [open, setOpen] = useState(false);
  const canAnswer = v.status !== "confirmed";

  return (
    <li
      id={`item-${v.id}`}
      className={`card card-${v.eff}${v.answer ? " card-user" : ""}${active ? " card-active" : ""}`}
    >
      <div className="card-top">
        <div className="card-top-left">
          <Badge status={v.eff} text={v.answer ? "Confirmed by you" : undefined} isUser={Boolean(v.answer)} />
          <button
            type="button"
            className="card-title"
            onClick={onPick}
            aria-label={`Show “${v.title}” in the original request`}
          >
            {v.title}
          </button>
        </div>
        <span className="card-pills">
          {v.source === "ai" && <span className="ai-pill" title="Found by AI. Its quote was checked against your text.">AI · quote verified</span>}
          <span className="cat-pill">{v.category}</span>
        </span>
      </div>

      {v.quotes.length > 0 && !v.answer && (
        <blockquote className="quote">
          {v.quotes.map((q, i) => (
            <span key={i}>
              “{q.text}”{i < v.quotes.length - 1 ? " + " : ""}
            </span>
          ))}
        </blockquote>
      )}

      {v.answer && (
        <p className="answer-line">
          <strong>Your answer:</strong> {v.answer}{" "}
          <em>(added by you, not quoted from the request)</em>
        </p>
      )}

      <p className="detail">{v.detail}</p>

      {v.eff !== "confirmed" && v.question && (
        <p className="ask">
          <span className={`prio prio-${v.priority}`}>{PRIORITY_LABEL[v.priority]}</span>
          <span>{v.question}</span>
        </p>
      )}

      {canAnswer && (
        <OptionPicker
          v={v}
          onChoose={(label) => {
            onAnswer(v.id, label, "option");
            setDraft(label);
            setOpen(false);
          }}
          onNeedValue={(label) => {
            setDraft(`${label}: `);
            setOpen(true);
          }}
          onOther={() => {
            setDraft(v.answer ?? "");
            setOpen(true);
          }}
        />
      )}

      {canAnswer && (
        <div className="answer-box">
          {!open && !v.answer && (
            <button
              type="button"
              className="link"
              onClick={() => {
                setDraft("");
                setOpen(true);
              }}
            >
              Add the client’s answer
            </button>
          )}
          {v.answer && !open && (
            <button
              type="button"
              className="link"
              onClick={() => {
                setDraft(v.answer ?? "");
                setOpen(true);
              }}
            >
              Edit answer
            </button>
          )}
          {open && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onAnswer(v.id, draft);
                setOpen(false);
              }}
            >
              <label className="sr" htmlFor={`ans-${v.id}`}>
                Client’s answer for {v.title}
              </label>
              <input
                id={`ans-${v.id}`}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Type the client's answer"
                autoFocus
              />
              <button type="submit" className="btn btn-primary btn-small">
                Save
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-small"
                onClick={() => {
                  onAnswer(v.id, "");
                  setDraft("");
                  setOpen(false);
                }}
              >
                Clear
              </button>
            </form>
          )}
        </div>
      )}
    </li>
  );
}

function Editor({
  label,
  value,
  generated,
  onChange,
  onNotify,
  filename,
}: {
  label: string;
  value: string;
  generated: string;
  onChange: (v: string | null) => void;
  onNotify: (msg: string) => void;
  filename: string;
}) {
  const [msg, setMsg] = useState("");
  const flash = (m: string) => {
    setMsg(m);
    window.setTimeout(() => setMsg(""), 2200);
  };

  return (
    <div className="editor">
      <div className="editor-bar">
        <p className="muted">Edit anything below. Your edits are kept until you reset.</p>
        <div className="btn-row">
          <button
            type="button"
            className="btn btn-primary btn-small"
            onClick={async () => {
              const ok = await copyText(value);
              flash(ok ? "Copied!" : "Copy failed. Select the text and copy it.");
              if (ok) onNotify(`Copied ${label} to clipboard!`);
            }}
          >
            <IconCopy size={14} />
            Copy {label}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-small"
            onClick={() => {
              downloadText(filename, value);
              onNotify(`Downloaded ${filename}!`);
            }}
          >
            <IconDownload size={14} />
            Download .md
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-small"
            disabled={value === generated}
            onClick={() => {
              onChange(null);
              onNotify(`Reset ${label} to generated text.`);
            }}
          >
            <IconReset size={14} />
            Reset
          </button>
        </div>
      </div>
      <p className="toast" role="status" aria-live="polite">
        {msg}
      </p>
      <label className="sr" htmlFor={`ed-${label}`}>
        Editable {label}
      </label>
      <textarea
        id={`ed-${label}`}
        className="editor-area"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck
      />
    </div>
  );
}

export default function App() {
  // A refresh restores the last session from this browser's localStorage (nothing is sent anywhere)
  const [restored] = useState(() => loadSession());
  const [input, setInput] = useState(restored?.analysis.text ?? "");
  const [analysis, setAnalysis] = useState<Analysis | null>(restored?.analysis ?? null);
  const [aiOn, setAiOn] = useState(true);
  const [aiBusy, setAiBusy] = useState(false);
  const aiRun = useRef(0);
  const [answers, setAnswers] = useState<Answers>(restored?.answers ?? {});
  const [sources, setSources] = useState<AnswerSources>(restored?.sources ?? {});
  const [versions, setVersions] = useState<Version[]>(restored?.versions ?? []);
  const [viewId, setViewId] = useState<string | null>(null);
  const [qMode, setQMode] = useState<"choices" | "plain">(restored?.qMode ?? "choices");
  const [tab, setTab] = useState<Tab>("review");
  const [viewMode, setViewMode] = useState<ViewMode>("cards");
  const [showCharts, setShowCharts] = useState(true);
  const [filter, setFilter] = useState<Status | "all">("all");
  const [confirmedOpen, setConfirmedOpen] = useState(false);
  const [laterOpen, setLaterOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [petEvent, setPetEvent] = useState<{ mood: PetMood; message: string } | null>(null);
  const [edits, setEdits] = useState<{
    brief: string | null;
    checklist: string | null;
    questions: string | null;
  }>({ brief: null, checklist: null, questions: null });

  const headingRef = useRef<HTMLHeadingElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      e.preventDefault();
      searchRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const views = useMemo(() => (analysis ? applyAnswers(analysis, answers, sources) : []), [analysis, answers, sources]);
  const counts = countByStatus(views);
  const current = currentVersion(versions);
  // "v2", or "v2 + your edits" when answers were typed by hand after the last version
  const briefLabel = current ? (isDirty(current, answers, sources) ? `${current.label} + your edits` : current.label) : undefined;
  const generated = useMemo(
    () =>
      analysis
        ? {
            brief: buildBrief(analysis, views, briefLabel),
            checklist: buildChecklist(analysis, views),
            questions: buildQuestions(views, qMode),
          }
        : { brief: "", checklist: "", questions: "" },
    [analysis, views, qMode, briefLabel],
  );

  useEffect(() => {
    if (analysis) headingRef.current?.focus();
  }, [analysis]);

  // Keep the session in this browser. Only "New request" clears it, so "Edit request" never loses work.
  useEffect(() => {
    if (analysis) saveSession({ analysis, answers, sources, versions, qMode });
  }, [analysis, answers, sources, versions, qMode]);

  const runWithText = (raw: string) => {
    const t = raw.trim();
    if (t.length < 5) return;
    setAnswers({});
    setSources({});
    setVersions([initialVersion()]);
    setViewId(null);
    setEdits({ brief: null, checklist: null, questions: null });
    setActiveId(null);
    setFilter("all");
    setQuery("");
    setConfirmedOpen(false);
    setTab("review");
    setPetEvent(null);
    const base = analyze(t.slice(0, MAX_CHARS));
    setAnalysis(base);
    const myRun = ++aiRun.current;
    if (!aiOn) {
      setAiBusy(false);
      return;
    }
    // The rules-engine result is shown at once. AI points are added when (and only if) they arrive and pass verification.
    setAiBusy(true);
    enhanceWithAi(base).then((better) => {
      if (aiRun.current !== myRun) return;
      setAnalysis(better);
      setAiBusy(false);
    });
  };

  const run = () => runWithText(input);

  const reset = () => {
    clearSession();
    aiRun.current++;
    setAiBusy(false);
    setAnalysis(null);
    setInput("");
    setAnswers({});
    setSources({});
    setVersions([]);
    setViewId(null);
    setQuery("");
    setConfirmedOpen(false);
    setFilter("all");
    setActiveId(null);
    setPetEvent(null);
  };

  const editRequest = () => {
    setAnalysis(null);
    setQuery("");
    setPetEvent(null);
    window.setTimeout(() => inputRef.current?.focus(), 20);
  };

  const pick = (id: string, status: Status) => {
    setActiveId(id);
    setTab("review");
    setFilter("all");
    setQuery("");
    setPetEvent(null);
    if (status === "confirmed") setConfirmedOpen(true);
    window.setTimeout(
      () => document.getElementById(`item-${id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }),
      40,
    );
  };

  const setAnswer = (id: string, value: string, source: "typed" | "option" = "typed") => {
    const target = views.find((v) => v.id === id);
    setAnswers((a) => {
      const n = { ...a };
      if (value.trim()) n[id] = value;
      else delete n[id];
      return n;
    });
    setSources((m) => {
      const n = { ...m };
      if (value.trim()) n[id] = source;
      else delete n[id];
      return n;
    });
    if (value.trim()) {
      setConfirmedOpen(true);
      setActiveId(id);
      if (target) {
        setPetEvent({ mood: "happy", message: `Nice! Marked “${target.title}” as confirmed by you.` });
      }
    } else if (target) {
      setPetEvent({ mood: "curious", message: `Cleared answer for “${target.title}”.` });
    }
  };

  /** The user has ticked the changes they accept: write them in and make the next version. */
  const applyMerge = (accepted: Change[], replyText: string) => {
    if (!analysis) return;
    const r = applyChanges(versions, analysis, answers, sources, accepted, replyText);
    if (!r.created) return;
    setVersions(r.versions);
    setAnswers(r.answers);
    setSources(r.sources);
    setViewId(null);
    setConfirmedOpen(true);
    setPetEvent({ mood: "happy", message: `Brief is now ${r.created.label}. ${r.created.changes?.length ?? 0} answers added from the client's reply.` });
  };

  const restore = (id: string) => {
    if (!analysis) return;
    const r = restoreVersion(versions, id, analysis);
    if (!r.created) {
      setViewId(null);
      return;
    }
    setVersions(r.versions);
    setAnswers(r.answers);
    setSources(r.sources);
    setViewId(null);
    setPetEvent({ mood: "happy", message: `Restored ${r.created.restoredFrom} as ${r.created.label}. History is kept.` });
  };

  const handleNavigate = (dest: NavDestination) => {
    if (dest === "compose") {
      editRequest();
      return;
    }
    if (analysis) setTab(dest);
  };

  const normQuery = query.trim().toLowerCase();
  const filteredSamples = useMemo(() => {
    const all = SAMPLES.map((s, idx) => ({ ...s, idx }));
    if (!normQuery) return all;
    return all.filter(
      (s) =>
        s.label.toLowerCase().includes(normQuery) ||
        s.text.toLowerCase().includes(normQuery) ||
        SAMPLE_META[s.idx]?.tag.toLowerCase().includes(normQuery),
    );
  }, [normQuery]);

  const searchedViews = useMemo(() => {
    if (!normQuery) return views;
    return views.filter((v) =>
      [v.title, v.category, v.detail, v.question ?? "", v.answer ?? "", ...v.quotes.map((q) => q.text)]
        .join(" ")
        .toLowerCase()
        .includes(normQuery),
    );
  }, [views, normQuery]);

  const total = views.length;
  const openCount = counts.unclear + counts.missing;
  const tooLong = input.length > MAX_CHARS;
  const activeNav: NavDestination = !analysis ? "compose" : tab;

  const unclearRows = searchedViews
    .filter((v) => v.eff === "unclear" && (filter === "all" || filter === "unclear"))
    .sort((a, b) => a.priority - b.priority);
  const missingRows = searchedViews
    .filter((v) => v.eff === "missing" && (filter === "all" || filter === "missing"))
    .sort((a, b) => a.priority - b.priority);
  const confirmedRows = searchedViews
    .filter((v) => v.eff === "confirmed" && (filter === "all" || filter === "confirmed"))
    .sort((a, b) => a.priority - b.priority);

  const openVisibleCount = unclearRows.length + missingRows.length;
  // Keep the first view short: show the "Before I can quote" gaps, tuck the rest behind a toggle.
  const collapseLater = filter === "all" && !normQuery && !laterOpen && missingRows.some((v) => v.priority === 1);
  const missingShown = collapseLater ? missingRows.filter((v) => v.priority === 1) : missingRows;
  const missingHiddenCount = missingRows.length - missingShown.length;
  const tableItems = useMemo(() => {
    const order: Record<Status, number> = { unclear: 0, missing: 1, confirmed: 2 };
    return searchedViews
      .filter((v) => filter === "all" || v.eff === filter)
      .sort((a, b) => order[a.eff] - order[b.eff] || a.priority - b.priority);
  }, [searchedViews, filter]);

  const petState = useMemo((): { mood: PetMood; message: string } => {
    if (petEvent) return petEvent;
    if (!analysis) {
      if (tooLong) return { mood: "curious", message: `Long note! Only the first ${MAX_CHARS} chars are analysed.` };
      if (!input.trim()) return { mood: "idle", message: "Ready! Paste a client request or pick an example." };
      if (input.trim().length < 5) return { mood: "reading", message: "Type a bit more so I can scan the requirements." };
      return { mood: "reading", message: "Reading along! Hit Analyse request when you're ready." };
    }
    if (openCount === 0 && total > 0) {
      return { mood: "celebrate", message: `All ${total} points settled! Ready to copy your brief.` };
    }
    if (tab !== "review") {
      return { mood: "writing", message: `Polishing your ${TAB_LABELS[tab].toLowerCase()}. Ready to copy or download.` };
    }
    if (activeId) {
      const activeItem = views.find((v) => v.id === activeId);
      if (activeItem) {
        return {
          mood: "reading",
          message: `Checking “${activeItem.title}” (${activeItem.answer ? "Confirmed by you" : STATUS_INFO[activeItem.eff].label}).`,
        };
      }
    }
    if (filter !== "all") {
      return {
        mood: "curious",
        message: `Filtered to ${counts[filter]} ${STATUS_INFO[filter].label.toLowerCase()} points.`,
      };
    }
    return {
      mood: "curious",
      message: `Found ${counts.confirmed} confirmed, ${counts.unclear} unclear & ${counts.missing} missing.`,
    };
  }, [petEvent, analysis, tooLong, input, openCount, total, tab, activeId, views, filter, counts]);

  return (
    <>
      <a href="#main" className="skip">
        Skip to content
      </a>

      <div className="app-shell">
        <Sidebar
          activeNav={activeNav}
          hasAnalysis={Boolean(analysis)}
          projectType={analysis?.projectType}
          settledCount={counts.confirmed}
          totalCount={total}
          openCount={openCount}
          petMood={petState.mood}
          petMessage={petState.message}
          onNavigate={(dest) => {
            setPetEvent(null);
            handleNavigate(dest);
          }}
          onGoHome={() => (analysis ? editRequest() : inputRef.current?.focus())}
        />

        <div className="main-area">
          <header className="topbar">
            <div className="topbar-left">
              <span className="topbar-title">
                {analysis ? (tab === "brief" && briefLabel ? `Brief ${briefLabel}` : TAB_LABELS[tab]) : "Dashboard"}
              </span>
              {analysis && (
                <span className="topbar-chip">
                  {analysis.projectType === "Not stated" ? "Type TBC" : analysis.projectType}
                </span>
              )}
            </div>

            {/* Desktop-1 centered search pill */}
            <div className="search-shell">
              <IconSearch size={15} className="search-icon" />
              <label className="sr" htmlFor="top-search">
                {analysis ? "Search points, quotes or questions" : "Search example briefs"}
              </label>
              <input
                ref={searchRef}
                id="top-search"
                type="search"
                className="search-input"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (analysis && tab !== "review") setTab("review");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setQuery("");
                }}
                placeholder={
                  analysis ? "Search points, quotes, questions..." : "Search example briefs..."
                }
              />
              {query && (
                <button
                  type="button"
                  className="search-clear"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                >
                  <IconX size={13} />
                </button>
              )}
            </div>

            {/* Desktop-2 top-right utility pills */}
            <div className="topbar-actions">
              {analysis ? (
                <>
                  <button type="button" className="btn btn-pill btn-small" onClick={editRequest}>
                    Edit request
                  </button>
                  <button type="button" className="btn btn-pill btn-small" onClick={reset}>
                    <IconPlus size={14} />
                    New request
                  </button>
                </>
              ) : (
                input.trim().length > 0 && (
                  <button type="button" className="btn btn-pill btn-small" onClick={() => setInput("")}>
                    Clear text
                  </button>
                )
              )}
              <button
                type="button"
                className="btn btn-pill btn-small"
                aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
                onClick={() => setTheme((t) => (t === "light" ? "dark" : "light"))}
              >
                {theme === "light" ? "Dark" : "Light"}
              </button>
            </div>
          </header>

          <main id="main" className="content-wrap">
            <div className="pet-mobile-dock">
              <BriefPet mood={petState.mood} message={petState.message} />
            </div>
            {!analysis ? (
              <section className="start-layout" aria-labelledby="start-h">
                {/* Desktop-1 toolbar row */}
                <div className="toolbar-row">
                  <div className="toolbar-pills">
                    <span className="info-pill">Quote-verified</span>
                    <span className="info-pill">{SAMPLES.length} ready examples</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-pill btn-small"
                    onClick={() => {
                      const demo = SAMPLES[1];
                      setInput(demo.text);
                      inputRef.current?.focus();
                    }}
                  >
                    Load Bakery sample
                  </button>
                </div>

                {/* Desktop-1 framed workspace */}
                <div className="canvas-frame canvas-frame-hero">
                  {/* Large top featured block with theme-contrasting smoke aura */}
                  <div className="hero-stage">
                    <div className="smoke-aura" aria-hidden="true" />
                    <div className="hero-featured">
                      <div className="hero-copy">
                        <h1 id="start-h">Turn a vague request into a clear brief</h1>
                        <p className="lead">
                          BriefReady quotes what the client wrote, flags unclear wording, and lists the decisions nobody has made yet.
                        </p>
                      </div>

                      <div className="composer-stage">
                        <div className="smoke-aura smoke-aura-inner" aria-hidden="true" />
                        <div className="composer-card">
                          <label htmlFor="req" className="label">
                            Paste the client’s request
                          </label>
                          <textarea
                            ref={inputRef}
                            id="req"
                            className="input"
                            rows={6}
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onKeyDown={(e) => {
                              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                                e.preventDefault();
                                run();
                              }
                            }}
                            placeholder={'For example: "Build a modern website quickly."'}
                          />
                          <div className="start-row">
                            <span className={`caption${tooLong ? " warn" : ""}`}>
                              {tooLong
                                ? `Only the first ${MAX_CHARS} characters will be used.`
                                : `${input.length} characters`}
                            </span>
                            <label className="ai-toggle" title="When on, the request text is sent to IBM watsonx.ai to find extra points. Every AI point must quote your text word for word, or it is dropped.">
                              <input type="checkbox" checked={aiOn} onChange={(e) => setAiOn(e.target.checked)} />
                              AI assist (sends text to IBM watsonx.ai)
                            </label>
                            <button
                              type="button"
                              className="btn btn-primary"
                              onClick={run}
                              disabled={input.trim().length < 5}
                            >
                              Analyse request
                              <IconArrowRight size={15} />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Desktop-1 stacked horizontal rows */}
                  <div className="samples-section">
                    <div className="samples-head">
                      <h2 className="section-title">Example requests</h2>
                      <span className="caption">Click any row to load, or run right away</span>
                    </div>

                    {filteredSamples.length > 0 ? (
                      <div className="stacked-rows">
                        {filteredSamples.map((s) => {
                          const meta = SAMPLE_META[s.idx] ?? { tag: "Example", tone: "lime" };
                          return (
                            <div key={s.label} className={`stack-row tone-${meta.tone}`}>
                              <button
                                type="button"
                                className="stack-main"
                                onClick={() => {
                                  setInput(s.text);
                                  inputRef.current?.focus();
                                }}
                              >
                                <span className={`example-tag tag-${meta.tone}`}>{meta.tag}</span>
                                <span className="stack-title">{s.label}</span>
                                <span className="stack-snippet">{s.text}</span>
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary btn-small stack-action"
                                onClick={() => {
                                  setInput(s.text);
                                  runWithText(s.text);
                                }}
                              >
                                Analyse
                                <IconArrowRight size={13} />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="empty-state">
                        <p>No example brief matches “{query}”.</p>
                        <button type="button" className="btn btn-secondary btn-small" onClick={() => setQuery("")}>
                          Clear search
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <p className="privacy">Nothing is stored on a server. Your current session (request, answers and versions) is kept only in this browser so a refresh does not lose it; “New request” clears it. With “AI assist” off, your text stays in this browser. With it on, the text is sent once to IBM watsonx.ai to find extra points.</p>
              </section>
            ) : (
              <section className="results-layout" aria-labelledby="res-h">
                <div className="res-head">
                  <div>
                    <h1 id="res-h" tabIndex={-1} ref={headingRef}>
                      {tab === "brief" && briefLabel ? `Brief ${briefLabel}` : TAB_LABELS[tab]}
                    </h1>
                    <p className="caption">
                      Project type:{" "}
                      <strong>
                        {analysis.projectType === "Not stated"
                          ? "To be confirmed"
                          : analysis.projectType}
                      </strong>
                    </p>
                  </div>

                  <div className="res-controls">
                    <button
                      type="button"
                      className={`btn btn-pill btn-small${showCharts ? " is-active-pill" : ""}`}
                      aria-expanded={showCharts}
                      onClick={() => setShowCharts((c) => !c)}
                    >
                      {showCharts ? "Hide charts" : "Show charts"}
                    </button>

                    {tab === "review" && (
                      <div className="seg-pill" role="group" aria-label="Review layout view">
                        <button
                          type="button"
                          className={`seg-btn${viewMode === "cards" ? " is-on" : ""}`}
                          aria-pressed={viewMode === "cards"}
                          onClick={() => setViewMode("cards")}
                        >
                          <IconCards size={14} />
                          Cards
                        </button>
                        <button
                          type="button"
                          className={`seg-btn${viewMode === "table" ? " is-on" : ""}`}
                          aria-pressed={viewMode === "table"}
                          onClick={() => setViewMode("table")}
                        >
                          <IconTable size={14} />
                          Table
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Slim summary row */}
                <div className="summary-bar" role="status" aria-live="polite">
                  <div className="summary-filters" role="group" aria-label="Filter points by status">
                    <button
                      type="button"
                      className={`filter-all${filter === "all" ? " on" : ""}`}
                      aria-pressed={filter === "all"}
                      onClick={() => {
                        setFilter("all");
                        if (tab !== "review") setTab("review");
                      }}
                    >
                      All ({total})
                    </button>
                    {(["confirmed", "unclear", "missing"] as Status[]).map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={`status-filter filter-${s}${filter === s ? " on" : ""}`}
                        aria-pressed={filter === s}
                        onClick={() => {
                          setFilter(filter === s ? "all" : s);
                          if (tab !== "review") setTab("review");
                        }}
                      >
                        <Badge status={s} />
                        <span className="status-count">{counts[s]}</span>
                      </button>
                    ))}
                  </div>

                  <div className="summary-meta">
                    <span className="settled-text">
                      <strong>{counts.confirmed} of {total}</strong> points settled
                    </span>
                    <span className="caption">
                      Quote check: {analysis.quoteCheck.passed} of {analysis.quoteCheck.checked} quoted phrases match your text
                      {analysis.quoteCheck.dropped ? `, ${analysis.quoteCheck.dropped} dropped` : ""}.
                    </span>
                    <span className="caption ai-status" role="status" aria-live="polite">
                      {aiBusy
                        ? "AI is checking the request… the rules-engine result is already shown."
                        : analysis.ai?.status === "used"
                          ? `AI added ${analysis.ai.added} point${analysis.ai.added === 1 ? "" : "s"}${analysis.ai.rejected ? `, rejected ${analysis.ai.rejected} it could not prove from your text` : ""}.`
                          : analysis.ai?.status === "unavailable"
                            ? `${analysis.ai.reason ?? "AI unavailable"}. Rules engine used.`
                            : "AI assist is off. Rules engine only."}
                    </span>
                  </div>
                </div>

                {showCharts && (
                  <ScopeCharts
                    views={views}
                    counts={counts}
                    quoteCheck={analysis.quoteCheck}
                    filter={filter}
                    onFilter={(s) => {
                      setFilter(filter === s ? "all" : s);
                      if (tab !== "review") setTab("review");
                    }}
                  />
                )}

                <div className="workspace-grid">
                  <aside className="original-panel" aria-label="Original request">
                    <div className="original-head">
                      <h2 className="section-title">Original request</h2>
                      <span className="caption">Click a highlight</span>
                    </div>
                    <Original analysis={analysis} views={views} activeId={activeId} onPick={pick} />
                    <ul className="legend" aria-label="Highlight key">
                      <li>
                        <span className="hl hl-confirmed">Confirmed</span>
                      </li>
                      <li>
                        <span className="hl hl-unclear">Unclear</span>
                      </li>
                    </ul>
                  </aside>

                  <div className="canvas-frame right-panel">
                    <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
                      {tab === "review" && (
                        <>
                          {(filter !== "all" || normQuery) && (
                            <div className="filter-banner">
                              <span className="caption">
                                {normQuery
                                  ? `Filtered by “${query}” (${tableItems.length} shown)`
                                  : `Showing ${STATUS_INFO[filter as Status].label.toLowerCase()} points (${
                                      filter === "confirmed" ? confirmedRows.length : openVisibleCount
                                    })`}
                              </span>
                              <button
                                type="button"
                                className="link"
                                onClick={() => {
                                  setFilter("all");
                                  setQuery("");
                                }}
                              >
                                Reset filters
                              </button>
                            </div>
                          )}

                          {tableItems.length === 0 ? (
                            <div className="empty-state">
                              <p>
                                {normQuery
                                  ? `No points match “${query}”.`
                                  : "No points in this filter."}
                              </p>
                              <button
                                type="button"
                                className="btn btn-secondary btn-small"
                                onClick={() => {
                                  setFilter("all");
                                  setQuery("");
                                }}
                              >
                                Show all points
                              </button>
                            </div>
                          ) : viewMode === "table" ? (
                            <ReviewTable
                              items={tableItems}
                              activeId={activeId}
                              statusInfo={STATUS_INFO}
                              onPick={(id) => setActiveId(id)}
                              onAnswer={setAnswer}
                            />
                          ) : (
                            <>
                              {unclearRows.length > 0 && (
                                <section className="group" aria-label={STATUS_INFO.unclear.label}>
                                  <h2 className="group-head">
                                    <Badge status="unclear" />
                                    <span className="group-count">{unclearRows.length}</span>
                                    <span className="caption">{STATUS_INFO.unclear.blurb}</span>
                                  </h2>
                                  <ul className="cards">
                                    {unclearRows.map((v) => (
                                      <ItemCard
                                        key={v.id}
                                        v={v}
                                        active={activeId === v.id}
                                        onPick={() => setActiveId(v.id)}
                                        onAnswer={setAnswer}
                                      />
                                    ))}
                                  </ul>
                                </section>
                              )}

                              {missingRows.length > 0 && (
                                <section className="group" aria-label={STATUS_INFO.missing.label}>
                                  <h2 className="group-head">
                                    <Badge status="missing" />
                                    <span className="group-count">{missingRows.length}</span>
                                    <span className="caption">{STATUS_INFO.missing.blurb}</span>
                                  </h2>
                                  <ul className="cards">
                                    {missingShown.map((v) => (
                                      <ItemCard
                                        key={v.id}
                                        v={v}
                                        active={activeId === v.id}
                                        onPick={() => setActiveId(v.id)}
                                        onAnswer={setAnswer}
                                      />
                                    ))}
                                  </ul>
                                  {(missingHiddenCount > 0 || (laterOpen && filter === "all" && !normQuery && missingRows.some((v) => v.priority !== 1))) && (
                                    <button
                                      type="button"
                                      className="collapse-toggle"
                                      aria-expanded={laterOpen}
                                      onClick={() => setLaterOpen((o) => !o)}
                                    >
                                      <span className="collapse-left">
                                        <span className="caption">
                                          {laterOpen
                                            ? "Only show the points needed before quoting"
                                            : `${missingHiddenCount} more points that can wait until you start`}
                                        </span>
                                      </span>
                                      <span className="collapse-action">
                                        {laterOpen ? "Hide" : "Show"}
                                        <IconChevron size={15} up={laterOpen} />
                                      </span>
                                    </button>
                                  )}
                                </section>
                              )}

                              {filter === "all" && !normQuery && openVisibleCount === 0 && confirmedRows.length > 0 && (
                                <div className="empty-state">
                                  <p>Every open point is settled. Expand Confirmed below to review the full scope.</p>
                                </div>
                              )}

                              {confirmedRows.length > 0 && (
                                <section className="group" aria-label={STATUS_INFO.confirmed.label}>
                                  {filter === "confirmed" || normQuery ? (
                                    <>
                                      <h2 className="group-head">
                                        <Badge status="confirmed" />
                                        <span className="group-count">{confirmedRows.length}</span>
                                        <span className="caption">{STATUS_INFO.confirmed.blurb}</span>
                                      </h2>
                                      <ul className="cards">
                                        {confirmedRows.map((v) => (
                                          <ItemCard
                                            key={v.id}
                                            v={v}
                                            active={activeId === v.id}
                                            onPick={() => setActiveId(v.id)}
                                            onAnswer={setAnswer}
                                          />
                                        ))}
                                      </ul>
                                    </>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        className="collapse-toggle"
                                        aria-expanded={confirmedOpen}
                                        onClick={() => setConfirmedOpen((o) => !o)}
                                      >
                                        <span className="collapse-left">
                                          <Badge status="confirmed" />
                                          <span className="group-count">{confirmedRows.length}</span>
                                          <span className="caption">{STATUS_INFO.confirmed.blurb}</span>
                                        </span>
                                        <span className="collapse-action">
                                          {confirmedOpen ? "Hide" : "Show"}
                                          <IconChevron size={15} up={confirmedOpen} />
                                        </span>
                                      </button>

                                      {confirmedOpen && (
                                        <ul className="cards cards-after-toggle">
                                          {confirmedRows.map((v) => (
                                            <ItemCard
                                              key={v.id}
                                              v={v}
                                              active={activeId === v.id}
                                              onPick={() => setActiveId(v.id)}
                                              onAnswer={setAnswer}
                                            />
                                          ))}
                                        </ul>
                                      )}
                                    </>
                                  )}
                                </section>
                              )}
                            </>
                          )}
                        </>
                      )}

                      {tab === "brief" && (
                        <>
                          <Editor
                            label="brief"
                            filename="brief.md"
                            generated={generated.brief}
                            value={edits.brief ?? generated.brief}
                            onChange={(v) => setEdits((e) => ({ ...e, brief: v }))}
                            onNotify={(msg) => setPetEvent({ mood: "happy", message: msg })}
                          />
                          <VersionPanels analysis={analysis} versions={versions} viewId={viewId} onView={setViewId} onRestore={restore} quietWhenSingle />
                        </>
                      )}

                      {tab === "checklist" && (
                        <Editor
                          label="checklist"
                          filename="checklist.md"
                          generated={generated.checklist}
                          value={edits.checklist ?? generated.checklist}
                          onChange={(v) => setEdits((e) => ({ ...e, checklist: v }))}
                          onNotify={(msg) => setPetEvent({ mood: "happy", message: msg })}
                        />
                      )}

                      {tab === "questions" && (
                        <>
                          <div className="q-mode" role="group" aria-label="Question format">
                            <button
                              type="button"
                              className={`q-mode-btn${qMode === "choices" ? " is-on" : ""}`}
                              aria-pressed={qMode === "choices"}
                              onClick={() => {
                                setQMode("choices");
                                setEdits((e) => ({ ...e, questions: null }));
                              }}
                            >
                              Multiple choice
                            </button>
                            <button
                              type="button"
                              className={`q-mode-btn${qMode === "plain" ? " is-on" : ""}`}
                              aria-pressed={qMode === "plain"}
                              onClick={() => {
                                setQMode("plain");
                                setEdits((e) => ({ ...e, questions: null }));
                              }}
                            >
                              Plain questions
                            </button>
                            <span className="muted q-mode-hint">
                              Multiple choice lets the client reply with just a number and letter. Switching resets your edits to this tab.
                            </span>
                          </div>
                          <Editor
                            label="questions"
                            filename="questions.md"
                            generated={generated.questions}
                            value={edits.questions ?? generated.questions}
                            onChange={(v) => setEdits((e) => ({ ...e, questions: v }))}
                            onNotify={(msg) => setPetEvent({ mood: "happy", message: msg })}
                          />
                          <MergePanel analysis={analysis} versions={versions} answers={answers} sources={sources} onApply={applyMerge} />
                          <VersionPanels analysis={analysis} versions={versions} viewId={viewId} onView={setViewId} onRestore={restore} />
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </section>
            )}
          </main>

          <footer className="foot">
            BriefReady · Draft only. A person should always review the brief before it is shared.
          </footer>
        </div>
      </div>
    </>
  );
}
