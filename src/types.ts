export type Status = "confirmed" | "unclear" | "missing";

export type Category =
  | "Deliverable"
  | "Feature"
  | "Timeline"
  | "Budget"
  | "Responsibility"
  | "Constraint"
  | "Decision"
  | "Wording";

export interface Quote {
  start: number;
  end: number;
  text: string;
}

export interface Item {
  id: string;
  status: Status;
  category: Category;
  /** Short label, e.g. "Contact form" or "Number of pages" */
  title: string;
  /** Plain value taken from the request, when there is one */
  value?: string;
  /** Why this is unclear / missing, or a note on a confirmed item */
  detail: string;
  /** Exact phrases from the original request (confirmed and unclear items only) */
  quotes: Quote[];
  /** Question for the client (unclear and missing items) */
  question?: string;
  /** 1 = ask before quoting, 2 = ask before starting, 3 = can wait */
  priority: 1 | 2 | 3;
  /** Which set of concrete options (see picker.ts) fits this unclear or missing point */
  optionKey?: string;
  /** Where the point came from. Absent or "rules" = rules engine; "ai" = found by the language model (quote verified) */
  source?: "rules" | "ai";
}

export interface AiReport {
  /** used = AI ran and its points were checked; unavailable = fell back to rules only */
  status: "used" | "unavailable";
  added: number;
  rejected: number;
  reason?: string;
}

export interface Analysis {
  text: string;
  projectType: string;
  items: Item[];
  quoteCheck: { checked: number; passed: number; dropped: number };
  ai?: AiReport;
}
