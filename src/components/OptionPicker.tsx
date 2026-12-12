import { pickerFor } from "../picker";
import type { View } from "../exporters";

interface OptionPickerProps {
  v: View;
  /** Called when the user picks a ready-made option */
  onChoose: (label: string) => void;
  /** Called for options that still need a value, such as a date or an amount */
  onNeedValue: (label: string) => void;
  /** Called for "Something else" */
  onOther: () => void;
}

/**
 * Vague-word picker: concrete options for an Unclear or Missing point.
 * One click settles the point; the choice is labelled "chosen by you".
 */
export function OptionPicker({ v, onChoose, onNeedValue, onOther }: OptionPickerProps) {
  const set = pickerFor(v);
  if (!set) return null;
  const current = v.answer ?? "";
  return (
    <div className="picker" role="group" aria-label={`Pick an option for ${v.title}`}>
      <span className="picker-label">Pick one:</span>
      <div className="picker-chips">
        {set.options.map((opt) => {
          const selected = current === opt.label || current.startsWith(`${opt.label}: `);
          return (
            <button
              key={opt.label}
              type="button"
              className={`picker-chip${selected ? " is-selected" : ""}`}
              aria-pressed={selected}
              onClick={() => (opt.needsValue ? onNeedValue(opt.label) : onChoose(opt.label))}
            >
              {opt.label}
              {opt.needsValue ? "…" : ""}
            </button>
          );
        })}
        <button type="button" className="picker-chip picker-other" onClick={onOther}>
          Something else…
        </button>
      </div>
    </div>
  );
}
