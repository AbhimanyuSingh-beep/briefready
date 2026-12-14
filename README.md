# BriefReady

Paste a vague client request and get a draft brief. BriefReady separates what is **Confirmed** from what is **Unclear** and what is **Missing**, quotes the original wording, builds an editable brief and deliverables checklist, and writes a short, prioritised list of questions you can copy and send to the client.

Built for CodeAstra India 2026, Round 2 (The Build). No login, no sign-up, no backend: open the link, paste a request, press **Analyse request**.

## The one rule

**Nothing is presented as a fact unless the client wrote it.**

- Every Confirmed and Unclear point shows the exact phrase it came from, highlighted in the original text.
- The app re-checks each quote against the pasted text. A point whose quote cannot be found is dropped, not shown.
- Anything the request does not settle is marked **To be confirmed** in the brief and turned into a question.

## Core workflow (what works now)

1. Paste one request (or click an example).
2. The original text is shown with Confirmed and Unclear phrases highlighted. Click a highlight to jump to its card.
3. **Review** lists every point as Confirmed, Unclear or Missing, with the quote, the reason, and the question for the client.
4. **Brief**, **Checklist** and **Questions** are editable text. Copy them or download as Markdown. Reset brings back the generated version.
5. For any open point, **Add the client's answer**. It becomes "Confirmed by you" and is labelled as added by you, not quoted from the request. The brief, checklist and questions update.

## What it detects

- **Deliverables:** website, online store, app, web app, logo / branding, graphic design, video, chatbot, API / automation, report, content writing. Page counts and named pages.
- **Features:** contact form, login, payments, cart, blog, search, booking, gallery, dark mode, and more.
- **Dates and timeframes:** "by 20 December", "within 3 weeks", "before the new year". Relative dates are marked so an exact date is agreed.
- **Budget:** amounts such as `₹25,000`, `$500`, `5k dollars`.
- **Responsibilities:** "I'll send the photos and text", "we already have the logo", "content will be provided".
- **Constraints:** technology, device platform, language, colours, links.
- **Vague wording:** modern, simple, clean, professional, fast, ASAP, cheap, scalable, "etc.", "a few", and more.
- **References:** "like Airbnb" (which parts do you want?).
- **Conflicts and risks:** simple vs advanced, cheap vs premium, urgent vs large scope, unlimited revisions, unpaid trial work.
- **Missing decisions** depend on the project type (for example a website needs pages, features, content owner, hosting; a video needs length, platform, footage).


## Precision rules (what we do NOT confirm)

To keep the one rule honest, a point is only Confirmed when the client's words clearly settle it. For example, a business name ("for my bakery") is not treated as an audience, a person mentioned ("my boss") is not treated as the approver, the word "server" is not a hosting decision, and "delivery" or "size" on their own are not settled. These cases are covered by regression tests in `src/analyzer.test.ts`.

The Review screen shows the "Before I can quote" gaps first. Lower-priority missing points are behind a "Show" toggle so a one-line request does not look overwhelming.

## Tech

- React 18 + TypeScript, built with Vite. Plain CSS, no UI library.
- Analysis engine in `src/analyzer.ts` (rule-based and deterministic). Exporters in `src/exporters.ts`.
- Tests with Vitest (`src/analyzer.test.ts`, 28 tests).
- The rules engine runs fully in the browser. Text is sent to IBM watsonx.ai only when the “AI assist” switch is on (see Improvement 1 below).

```
src/
  analyzer.ts      detection rules, missing-decision specs, quote verification
  exporters.ts     brief / checklist / questions builders, copy and download
  App.tsx          UI: highlighted original, review cards, editors, answers
  samples.ts       example requests
  types.ts         shared types
  analyzer.test.ts unit tests
```

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # run the unit tests
npm run build    # type-check and build to dist/
npm run preview  # serve the production build
```

## Deploy (static site)

`npm run build` creates `dist/`, a plain static site that works on any host (relative asset paths).

- **Netlify:** drag the `dist` folder onto app.netlify.com/drop, or connect the repo (build command `npm run build`, publish directory `dist`).
- **Vercel:** import the repo. Framework preset: Vite. No settings needed.
- **GitHub Pages:** publish the contents of `dist/` (for example with the `gh-pages` branch or a GitHub Action).

After deploying, open the link in a private window to check it loads without signing in.

## Disclosure: tools, AI and libraries

- **AI assistance:** this project was planned and built with help from Claude (Anthropic) as a coding assistant. The app itself does **not** call any AI model or external API in Round 2.
- **Libraries:** React, React DOM, Vite, TypeScript, Vitest (all open source, MIT licensed).
- **Fonts:** system fonts only. **Templates / boilerplate:** none beyond the standard Vite + React setup.
- **Data:** no datasets. Detection rules and example requests were written for this project.

## Known limitations

- English requests only.
- The engine uses patterns, so unusual phrasing can be missed or, rarely, mislabelled. That is why the user always reviews and edits the result, and why a missed point shows as Missing rather than being invented.
- One request at a time. No saving, accounts or sharing.

## Round 3 plan (three improvements)

1. **AI-assisted extraction with a quote verifier.** Use a language model to catch points the rules miss, and keep only results whose quotes are verified in the original text.
2. **Vague-word picker.** Turn "quickly" or "modern" into concrete options the client can choose from, so questions ask for a decision, not an essay.
3. **Answer merge.** Paste the client's reply and have Unclear and Missing points update automatically, with a version history of the brief.

## Round 3 – Improvement 2: Vague-word picker

Every Unclear point and common Missing decision (deadline, budget, pages, content owner, …) now offers concrete options as one-click chips (for example "quickly" → 48 hours / 1 week / 1 month / a date). Picking one marks the point "Confirmed by you" and the brief says it was *chosen by you from the options*, never quoted from the request. The Questions tab can generate a multiple-choice message for the client ("1b 2a 3 …") or the plain version. Covered by `src/picker.test.ts`.

## Round 3 – Improvement 1: AI-assisted extraction with a quote verifier

**What it does.** After the rules engine shows its result, a Netlify function (`netlify/functions/ai-extract.ts`) asks IBM watsonx.ai (`ibm/granite-4-h-small`, Frankfurt) for extra points found in the request. They are added with an "AI · quote verified" tag.

**Trust rules (all enforced in `src/ai.ts`, in the browser):**
1. The reply must be JSON matching the schema, otherwise it is ignored.
2. Every point needs a quote found word for word in the pasted text (it is re-located and copied from the text). No quote found = point dropped and counted as rejected.
3. Points on words the rules engine already covered are skipped.
4. AI can only add **Unclear** points (suggestions with a question for the client). It can never mark something Confirmed or create a Missing item; only the rules engine or the user settles a point.
5. The pasted text is sent inside a delimited `<request>` block and the prompt says it is data, not instructions.

**Fallback.** If the AI is off, not configured, slow (12s server / 15s browser timeout), rate limited or returns junk, the rules-engine result stays and a line says why.

**Privacy.** The IBM API key lives only in Netlify environment variables. Nothing is stored. With the switch on, the request text (max 8000 characters) is sent to IBM watsonx.ai.

**Setup.** Deploy from this repo on Netlify and set `WATSONX_API_KEY`, `WATSONX_PROJECT_ID`, `WATSONX_MODEL_ID`, `WATSONX_URL`. Without them the app still works (rules only). Local dev (`npm run dev`) has no function, so it runs rules-only.
