import type { Item } from "./types";

/**
 * Vague-word picker.
 *
 * Every Unclear point (and many Missing points) can be settled by choosing one
 * of a few concrete options instead of writing an essay. The same options are
 * used in two places:
 *  - the review cards, where the user clicks an option to settle a point, and
 *  - the client message, where the question is sent as a lettered
 *    multiple-choice question ("1) ... a) ... b) ...") that the client can
 *    answer in a few characters.
 */

export interface PickerOption {
  /** Short, concrete choice shown on a chip and in the client message */
  label: string;
  /** True when the choice still needs a value, such as a date or an amount */
  needsValue?: boolean;
}

export interface PickerSet {
  /** The question, written to follow "You said “word”:" (or stand alone) */
  q: string;
  options: PickerOption[];
}

const o = (label: string, needsValue = false): PickerOption => (needsValue ? { label, needsValue } : { label });

const LOOKS = ["Minimal and light", "Bold and colourful", "Dark and techy"];
const PAGES = ["1 page", "3 to 5 pages", "6 to 10 pages", "More than 10 pages"];
const WHEN = [o("Within 48 hours"), o("Within 1 week"), o("Within 2 weeks"), o("Within 1 month"), o("A specific date", true)];

export const OPTION_SETS: Record<string, PickerSet> = {
  // ---- wording the client used
  timeline: { q: "when do you need it by?", options: WHEN },
  budget: {
    q: "what is your budget?",
    options: [o("A fixed amount", true), o("A price range", true), o("Send me a quote and I will decide"), o("Hourly rate", true)],
  },
  modern: { q: "which look do you have in mind?", options: [...LOOKS.map((l) => o(l)), o("Like a site I will send", true)] },
  simple: {
    q: "what does it mean to you?",
    options: [o("Few features"), o("A plain, uncluttered look"), o("Very easy to use"), o("All of these")],
  },
  taste: {
    q: "which style fits best?",
    options: [o("Minimal and light"), o("Elegant and premium"), o("Playful and friendly"), o("Bold and colourful")],
  },
  quality: {
    q: "what should it feel like?",
    options: [o("Trustworthy and corporate"), o("High-end and luxurious"), o("Polished but budget-friendly"), o("Like a brand I will name", true)],
  },
  usability: {
    q: "what should be easy, and for whom?",
    options: [
      o("First-time visitors finish the main task without help"),
      o("Works well on a phone"),
      o("I can update it myself without a developer"),
      o("All of these"),
    ],
  },
  performance: {
    q: "do you mean speed of delivery or speed of the product?",
    options: [o("Fast delivery of the work"), o("Fast page loading"), o("Both")],
  },
  secure: {
    q: "what matters most here?",
    options: [o("Protect logins and passwords"), o("Handle payments safely"), o("Protect personal data"), o("Handle many users at once")],
  },
  scope: {
    q: "how should extras be handled?",
    options: [o("Only what is listed"), o("I will send the full list of extras", true), o("Extras are quoted separately")],
  },
  revisions: { q: "how many rounds of revisions are included?", options: [o("2 rounds"), o("3 rounds"), o("5 rounds")] },
  risk: {
    q: "how will payment work?",
    options: [o("Paid trial task"), o("Deposit before work starts"), o("Payment by milestones"), o("Full payment on delivery")],
  },
  quantity: { q: "what number do you need?", options: [o("1 to 3"), o("4 to 6"), o("7 to 10"), o("More than 10")] },
  pages: { q: "how many pages do you need?", options: PAGES.map((p) => o(p)) },
  reference: {
    q: "what should be taken from it?",
    options: [o("Its look"), o("Its features"), o("Its overall flow"), o("Ideas only, make it different")],
  },

  // ---- conflicts between two things the client wrote
  "conflict-simple": {
    q: "which matters more?",
    options: [o("Keep it simple, add advanced features later"), o("Advanced features matter most"), o("Both, adjust time and budget")],
  },
  "conflict-price": {
    q: "which matters more?",
    options: [o("Low cost matters most"), o("Premium quality matters most"), o("Premium look with fewer features")],
  },
  "conflict-timing": {
    q: "what comes first?",
    options: [o("Core features first, the rest later"), o("Everything at once, later date"), o("Everything at once, bigger budget")],
  },

  // ---- decisions the request did not make
  deadline: { q: "when do you need it by?", options: WHEN },
  content: {
    q: "who provides the text, images and logo?",
    options: [o("I provide everything"), o("You write the text, I provide images and logo"), o("You provide everything"), o("I will list who does what", true)],
  },
  "spec:done": {
    q: "how will we know the work is finished?",
    options: [o("When I approve it in writing"), o("When all listed features work"), o("After a final review call")],
  },
  "spec:revisions": { q: "how many rounds of revisions are included?", options: [o("2 rounds"), o("3 rounds"), o("5 rounds")] },
  "spec:hosting": {
    q: "who arranges hosting and the domain name?",
    options: [o("I arrange and pay for them"), o("You arrange them and I pay"), o("You arrange them and include the cost")],
  },
  "spec:mobile": {
    q: "how important is it to work on phones?",
    options: [o("Must work well on phones and tablets"), o("Desktop first, phones later")],
  },
  "spec:maintenance": {
    q: "what support is needed after launch?",
    options: [o("None after launch"), o("1 month of fixes"), o("3 months of support"), o("An ongoing monthly plan")],
  },
  "spec:platforms": {
    q: "which platforms should it run on?",
    options: [o("iOS only"), o("Android only"), o("iOS and Android"), o("A web app")],
  },
  "spec:length": {
    q: "how long should it be?",
    options: [o("Under 30 seconds"), o("30 to 60 seconds"), o("1 to 3 minutes"), o("Over 3 minutes")],
  },
  "spec:concepts": { q: "how many concepts should be delivered?", options: [o("1 concept"), o("2 concepts"), o("3 concepts")] },
  "spec:docformat": { q: "which file format do you need?", options: [o("Word"), o("PDF"), o("PowerPoint")] },
  "spec:formats": {
    q: "which file formats do you need?",
    options: [o("PNG and SVG"), o("PDF for print"), o("All common formats")],
  },
  "spec:usage": {
    q: "where will it be used?",
    options: [o("Print"), o("Web and social media"), o("Both print and digital")],
  },
  "spec:publish": {
    q: "who publishes the app to the stores?",
    options: [o("I publish it from my developer account"), o("You publish it from your account"), o("Not needed yet")],
  },
};

/** The option set for an Unclear or Missing point, or null when none fits. */
export function pickerFor(item: Pick<Item, "optionKey" | "status">): PickerSet | null {
  if (item.status === "confirmed" || !item.optionKey) return null;
  return OPTION_SETS[item.optionKey] ?? null;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The multiple-choice question as it appears in the client message. */
export function pickerQuestion(item: Pick<Item, "quotes">, set: PickerSet): string {
  const quote = item.quotes[0]?.text;
  return quote ? `You said “${quote}”: ${set.q}` : cap(set.q);
}

export const LETTERS = "abcdefghij";

/** Letter for an option index (a, b, c, ...). */
export const letterFor = (i: number) => LETTERS[i] ?? String(i + 1);
