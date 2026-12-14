import { useId } from "react";
import type { Analysis } from "../types";
import { applyAnswers, buildBrief } from "../exporters";
import { settledCount } from "../versions";
import type { Version } from "../versions";

const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
};

interface Props {
  analysis: Analysis;
  versions: Version[];
  /** The version being looked at, or null for the newest */
  viewId: string | null;
  onView: (id: string | null) => void;
  onRestore: (id: string) => void;
  /** Hide the "only v1" hint (used on the Brief tab) */
  quietWhenSingle?: boolean;
}

/** "What changed in vN" and the version history with a read-only view and Restore. */
export function VersionPanels({ analysis, versions, viewId, onView, onRestore, quietWhenSingle }: Props) {
  const uid = useId();
  const latest = versions[versions.length - 1];
  if (!latest) return null;
  if (versions.length === 1 && quietWhenSingle) return null;

  const shown = versions.find((v) => v.id === viewId) ?? latest;
  const idx = versions.indexOf(shown);
  const prev = idx > 0 ? versions[idx - 1] : undefined;
  const before = prev ? settledCount(analysis, prev.answers, prev.sources) : null;
  const after = settledCount(analysis, shown.answers, shown.sources);
  const viewingOld = shown.id !== latest.id;

  return (
    <div className="versions">
      {prev && (
        <section className="changed-card" aria-labelledby={`${uid}-ch`}>
          <h2 className="section-title" id={`${uid}-ch`}>
            What changed in {shown.label}
          </h2>
          <p className="changed-settled">
            Settled points: <strong>{before!.confirmed} of {before!.total}</strong> in {prev.label}
            <span aria-hidden="true"> → </span>
            <span className="sr"> to </span>
            <strong>{after.confirmed} of {after.total}</strong> in {shown.label}
            <span className="caption"> ({after.unclear} unclear, {after.missing} missing)</span>
          </p>
          {shown.restoredFrom && <p className="caption">{shown.label} is a restore of {shown.restoredFrom}. Earlier versions are all still in the history.</p>}
          {shown.changes && shown.changes.length > 0 ? (
            <ul className="changed-list">
              {shown.changes.map((c) => (
                <li key={c.itemId} className="changed-row">
                  <span className="changed-title">{c.title}</span>
                  <span className="changed-diff">
                    <span className={c.from ? "changed-from" : "changed-none"}>{c.from ?? "Not answered"}</span>
                    <span aria-hidden="true"> → </span>
                    <span className="sr"> changed to </span>
                    <strong className="changed-to">{c.to ?? "Removed"}</strong>
                  </span>
                  {c.clientWords && <span className="caption">Client wrote “{c.clientWords}”</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No answers differ from {prev.label}.</p>
          )}
        </section>
      )}

      <section className="history-card" aria-labelledby={`${uid}-hi`}>
        <h2 className="section-title" id={`${uid}-hi`}>
          Version history
        </h2>
        {versions.length === 1 && <p className="muted">Only v1 so far. Apply a client reply above and the brief becomes v2. Every version is kept.</p>}
        <ol className="history-list">
          {[...versions].reverse().map((v) => {
            const isLatest = v.id === latest.id;
            const isShown = v.id === shown.id;
            const n = v.changes?.length ?? 0;
            return (
              <li key={v.id} className={`history-row${isShown ? " is-shown" : ""}`}>
                <div className="history-info">
                  <strong>{v.label}</strong>
                  {isLatest && <span className="history-current">Current</span>}
                  <span className="caption">
                    {v.restoredFrom ? `Restored from ${v.restoredFrom}` : v.id === "v1" ? "Starting point" : `${n} change${n === 1 ? "" : "s"} from a client reply`}
                    {when(v.createdAt) ? ` · ${when(v.createdAt)}` : ""}
                  </span>
                </div>
                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-secondary btn-small"
                    aria-pressed={isShown}
                    aria-label={`View ${v.label}`}
                    onClick={() => onView(isLatest ? null : v.id)}
                  >
                    View
                  </button>
                  {!isLatest && (
                    <button type="button" className="btn btn-secondary btn-small" aria-label={`Restore ${v.label}`} onClick={() => onRestore(v.id)}>
                      Restore this version
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        <h3 className="merge-sub" id={`${uid}-ro`}>
          {shown.label} brief {viewingOld ? "(read-only)" : "(current, read-only here)"}
        </h3>
        {viewingOld && (
          <p className="caption">
            You are looking at an older version. Restoring it makes a new version with these answers; nothing is deleted.
          </p>
        )}
        <label htmlFor={`${uid}-view`} className="sr">
          Brief {shown.label}, read-only
        </label>
        <textarea
          id={`${uid}-view`}
          className="editor-area version-brief"
          readOnly
          value={buildBrief(analysis, applyAnswers(analysis, shown.answers, shown.sources), shown.label)}
        />
        {viewingOld && (
          <div className="btn-row">
            <button type="button" className="btn btn-primary btn-small" onClick={() => onRestore(shown.id)}>
              Restore this version
            </button>
            <button type="button" className="btn btn-secondary btn-small" onClick={() => onView(null)}>
              Back to the current version
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
