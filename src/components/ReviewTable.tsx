import { useState } from "react";
import { PRIORITY_LABEL } from "../analyzer";
import type { View } from "../exporters";
import { OptionPicker } from "./OptionPicker";
import type { Status } from "../types";

interface ReviewTableProps {
  items: View[];
  activeId: string | null;
  statusInfo: Record<Status, { label: string; icon: string; blurb: string }>;
  onPick: (id: string) => void;
  onAnswer: (id: string, value: string, source?: "typed" | "option") => void;
}

function TableRow({
  v,
  active,
  statusInfo,
  onPick,
  onAnswer,
}: {
  v: View;
  active: boolean;
  statusInfo: Record<Status, { label: string; icon: string; blurb: string }>;
  onPick: () => void;
  onAnswer: (id: string, value: string, source?: "typed" | "option") => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(v.answer ?? "");
  const canAnswer = v.status !== "confirmed";

  return (
    <div
      id={`item-${v.id}`}
      className={`table-row row-${v.eff}${v.answer ? " row-user" : ""}${active ? " is-active" : ""}`}
    >
      <div className="row-main">
        <div className="col-status">
          <span className={`badge badge-${v.eff}${v.answer ? " badge-user" : ""}`}>
            <span aria-hidden="true" className="badge-icon">
              {statusInfo[v.eff].icon}
            </span>
            <span>{v.answer ? "Confirmed by you" : statusInfo[v.eff].label}</span>
          </span>
        </div>

        <div className="col-point">
          <button
            type="button"
            className="row-title"
            onClick={onPick}
            aria-label={`Show “${v.title}” in the original request`}
          >
            {v.title}
            {v.source === "ai" && <span className="ai-pill"> AI</span>}
          </button>
          <span className="row-cat">{v.category}</span>
        </div>

        <div className="col-evidence">
          {v.answer ? (
            <p className="row-note">
              <strong>Your answer:</strong> {v.answer}{" "}
              <span className="row-added">(added by you)</span>
            </p>
          ) : v.quotes.length > 0 ? (
            <p className="row-quote">
              {v.quotes.map((q, i) => (
                <span key={i}>
                  “{q.text}”{i < v.quotes.length - 1 ? " + " : ""}
                </span>
              ))}
            </p>
          ) : (
            <p className="row-note muted">{v.detail}</p>
          )}
          {v.eff !== "confirmed" && v.question && (
            <p className="row-ask">
              <span className={`prio prio-${v.priority}`}>{PRIORITY_LABEL[v.priority]}</span>
              <span>{v.question}</span>
            </p>
          )}
        </div>

        <div className="col-action">
          {canAnswer ? (
            <button
              type="button"
              className="btn btn-secondary btn-small"
              onClick={() => {
                setDraft(v.answer ?? "");
                setOpen((o) => !o);
              }}
            >
              {open ? "Close" : v.answer ? "Edit" : "Add answer"}
            </button>
          ) : (
            <span className="row-settled">Settled</span>
          )}
        </div>
      </div>

      {canAnswer && (
        <div className="row-picker">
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
        </div>
      )}

      {open && canAnswer && (
        <form
          className="row-editor"
          onSubmit={(e) => {
            e.preventDefault();
            onAnswer(v.id, draft);
            setOpen(false);
          }}
        >
          <label className="sr" htmlFor={`row-ans-${v.id}`}>
            Client’s answer for {v.title}
          </label>
          <input
            id={`row-ans-${v.id}`}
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
  );
}

export function ReviewTable({ items, activeId, statusInfo, onPick, onAnswer }: ReviewTableProps) {
  return (
    <div className="figma-table" role="region" aria-label="Review table">
      <div className="figma-table-head" aria-hidden="true">
        <span>Status</span>
        <span>Point</span>
        <span>Quote &amp; Client Question</span>
        <span>Action</span>
      </div>
      <div className="figma-table-body">
        {items.map((v) => (
          <TableRow
            key={v.id}
            v={v}
            active={activeId === v.id}
            statusInfo={statusInfo}
            onPick={() => onPick(v.id)}
            onAnswer={onAnswer}
          />
        ))}
      </div>
    </div>
  );
}
