import { useEffect, useState } from "react";

export type PetMood = "idle" | "reading" | "curious" | "happy" | "writing" | "celebrate";

interface BriefPetProps {
  mood: PetMood;
  message: string;
}

const TIPS = [
  "Every quote is checked word-for-word against the pasted text!",
  "Click any highlight in Original request to jump straight to its card.",
  "Add a client’s answer to move an unclear point into Confirmed.",
  "Nothing leaves this browser — your text stays 100% local.",
];

export function BriefPet({ mood, message }: BriefPetProps) {
  const [tipIdx, setTipIdx] = useState<number | null>(null);
  const [boop, setBoop] = useState(false);

  useEffect(() => {
    setTipIdx(null);
  }, [message]);

  const handlePoke = () => {
    setBoop(true);
    setTipIdx((i) => (i === null ? 0 : (i + 1) % TIPS.length));
    window.setTimeout(() => setBoop(false), 500);
  };

  const displayMood: PetMood = boop ? "happy" : mood;
  const displayMsg = tipIdx !== null ? TIPS[tipIdx] : message;

  return (
    <div className={`pet-card pet-mood-${displayMood}`} aria-live="polite">
      <button
        type="button"
        className={`pet-stage${boop ? " is-boop" : ""}`}
        onClick={handlePoke}
        aria-label="BriefBuddy study pet. Click for a quick tip."
        title="Click me for a tip!"
      >
        <svg
          width="64"
          height="58"
          viewBox="0 0 80 72"
          fill="none"
          className="pet-svg"
          aria-hidden="true"
        >
          {/* Ground shadow */}
          <ellipse cx="40" cy="66" rx="22" ry="4" fill="var(--border)" opacity="0.55" />

          {/* Wagging tail */}
          <path
            d="M55 56c8-2 13-9 10-15-2-4-7-2-8 2"
            stroke="var(--text)"
            strokeWidth="2.4"
            strokeLinecap="round"
            className="pet-tail"
          />

          {/* Cozy body */}
          <path
            d="M23 56c0-11 7-19 17-19s17 8 17 19c0 4-3 7-7 7H30c-4 0-7-3-7-7Z"
            fill="var(--confirmed-bg)"
            stroke="var(--text)"
            strokeWidth="1.9"
          />

          {/* Apricot collar / scarf */}
          <path
            d="M27 42c4 3.5 9 4.5 13 4.5s9-1 13-4.5"
            stroke="var(--btn-primary-bg)"
            strokeWidth="3.6"
            strokeLinecap="round"
          />

          {/* Head + pointed cat-owl ears */}
          <path
            d="M21 31c0-10 8-17 19-17s19 7 19 17c0 8-8 13-19 13s-19-5-19-13Z"
            fill="var(--surface)"
            stroke="var(--text)"
            strokeWidth="1.9"
          />
          <path
            d="M23 21l-2-11 10 6M57 21l2-11-10 6"
            fill="var(--confirmed-bg)"
            stroke="var(--text)"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />

          {/* Cheeks */}
          <circle cx="27" cy="34" r="3" fill="var(--btn-primary-bg)" opacity="0.55" />
          <circle cx="53" cy="34" r="3" fill="var(--btn-primary-bg)" opacity="0.55" />

          {/* Eyes based on mood */}
          {displayMood === "happy" || displayMood === "celebrate" ? (
            <g stroke="var(--text)" strokeWidth="2.2" strokeLinecap="round">
              <path d="M29 29c1.5-2.2 4-2.2 5.5 0" />
              <path d="M45.5 29c1.5-2.2 4-2.2 5.5 0" />
            </g>
          ) : (
            <g className="pet-eyes">
              <circle cx="32" cy="29" r="2.7" fill="var(--text)" />
              <circle cx="48" cy="29" r="2.7" fill="var(--text)" />
              <circle cx="32.9" cy="28" r="0.9" fill="var(--surface)" />
              <circle cx="48.9" cy="28" r="0.9" fill="var(--surface)" />
            </g>
          )}

          {/* Tiny round study glasses */}
          <circle cx="32" cy="29" r="5.5" stroke="var(--accent-text)" strokeWidth="1.6" />
          <circle cx="48" cy="29" r="5.5" stroke="var(--accent-text)" strokeWidth="1.6" />
          <path d="M37.5 29h5" stroke="var(--accent-text)" strokeWidth="1.6" />

          {/* Little mouth */}
          <path
            d={
              displayMood === "happy" || displayMood === "celebrate"
                ? "M36.5 34.5c1.5 2.2 5.5 2.2 7 0"
                : "M37.5 35c1.2 1.2 3.8 1.2 5 0"
            }
            stroke="var(--text)"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Mini notepad & pencil when reading / writing */}
          {(displayMood === "reading" || displayMood === "writing") && (
            <g>
              <rect
                x="47"
                y="47"
                width="14"
                height="16"
                rx="2.5"
                fill="var(--unclear-bg)"
                stroke="var(--text)"
                strokeWidth="1.8"
              />
              <path d="M50 52h8M50 56h6" stroke="var(--text)" strokeWidth="1.6" strokeLinecap="round" />
            </g>
          )}

          {/* Mood thought spark */}
          {displayMood === "curious" && (
            <g className="pet-spark">
              <circle cx="66" cy="14" r="7" fill="var(--unclear-bg)" stroke="var(--unclear-line)" strokeWidth="1.6" />
              <text x="66" y="18" textAnchor="middle" fontSize="10" fontWeight="800" fill="var(--unclear-text)">
                ?
              </text>
            </g>
          )}

          {(displayMood === "celebrate" || displayMood === "happy") && (
            <g className="pet-spark">
              <circle cx="65" cy="14" r="3" fill="var(--btn-primary-bg)" />
              <circle cx="15" cy="15" r="2.5" fill="var(--chart-confirmed)" />
              <circle cx="69" cy="25" r="2" fill="var(--chart-unclear)" />
            </g>
          )}
        </svg>
      </button>

      <div className="pet-bubble">
        <div className="pet-bubble-head">
          <span className="pet-name">BriefBuddy</span>
          {tipIdx !== null && (
            <button
              type="button"
              className="pet-reset-tip"
              onClick={() => setTipIdx(null)}
              aria-label="Return to live status"
            >
              Live
            </button>
          )}
        </div>
        <p className="pet-msg">{displayMsg}</p>
      </div>
    </div>
  );
}
