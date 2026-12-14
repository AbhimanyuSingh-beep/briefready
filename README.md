# BriefReady

Paste a vague client request and get a draft brief. BriefReady separates what is **Confirmed** from what is **Unclear** and what is **Missing**, quotes the original wording, builds an editable brief and deliverables checklist, and writes a short, prioritised list of questions you can copy and send to the client.

Built for CodeAstra India 2026 (Round 2 build, Round 3 final). No login, no sign-up: open the link, paste a request, press **Analyse request**.

**Live site:** https://vortexted.netlify.app  ·  **Repository:** https://github.com/AbhimanyuSingh-beep/briefready

## The one rule

**Nothing is presented as a fact unless the client wrote it.**

- Every Confirmed and Unclear point shows the exact phrase it came from, highlighted in the original text.
- The app re-checks each quote against the pasted text. A point whose quote cannot be found is dropped, not shown.
- Anything the request does not settle is marked **To be confirmed** in the brief and turned into a question.

## Core workflow

1. Paste one request (or click an example). Switch **AI assist** off if you do not want the text sent to IBM.
2. The original text is shown with Confirmed and Unclear phrases highlighted. Click a highlight to jump to its card.
3. **Review** lists every point as Confirmed, Unclear or Missing, with the quote, the reason, and the question for the client.
4. For an Unclear or Missing point, **pick one of the offered options** (or type your own). It becomes "Confirmed by you" and the brief says how it was decided.
5. **Brief**, **Checklist** and **Questions** are editable text. Copy them or download as Markdown. Reset brings back the generated version.
6. In **Questions**, send the client the multiple-choice message ("1b 2a 3 …"). When they reply, paste the reply into **Client replied?**, review the proposed changes (each shows the client's exact words), tick the ones you accept, and press **Apply**. The brief becomes **v2** with a "what changed" list and a version history you can view and restore.
7. Your session is saved in this browser, so a refresh does not lose it. **New request** clears it.

## What it detects

- **Deliverables:** website, online store, app, web app, logo / branding, graphic design, video, chatbot, API / automation, report, content writing. Page counts and named pages.
- **Features:** contact form, login, payments, cart, blog, search, booking, gallery, dark mode, and more.
- **Dates and timeframes:** "by 20 December", "within 3 weeks", "before the new year". Relative dates are marked so an exact date is agreed.
- **Budget:** amounts such as `₹25,000`, `$500`, `5k dollars`. A bare amount like "budget is 200" is confirmed and the currency is asked about, never guessed.
- **Responsibilities:** "I'll send the photos and text", "we already have the logo", "content will be provided".
- **Constraints:** technology, device platform, language, colours, links.
- **Vague wording:** modern, simple, clean, professional, fast, ASAP, cheap, scalable, "etc.", "a few", and more.
- **References:** "like Airbnb" (which parts do you want?).
- **Conflicts and risks:** simple vs advanced, cheap vs premium, urgent vs large scope, unlimited revisions, unpaid trial work.
- **Missing decisions** depend on the project type (for example a website needs pages, features, content owner, hosting; a video needs length, platform, footage).


## Precision rules (what we do NOT confirm)

To keep the one rule honest, a point is only Confirmed when the client's words clearly settle it. For example, a business name ("for my bakery") is not treated as an audience, a person mentioned ("my boss") is not treated as the approver, the word "server" is not a hosting decision, and "delivery" or "size" on their own are not settled. These cases are covered by regression tests in `src/analyzer.test.ts`.

The Review screen shows the "Before I can quote" gaps first. Lower-priority missing points are behind a "Show" toggle so a one-line request does not look overwhelming.

## The three Round 3 improvements

### 1. AI-assisted extraction with a quote verifier
After the rules engine shows its result, a Netlify function (`netlify/functions/ai-extract.ts`) asks IBM watsonx.ai (`ibm/granite-4-h-small`, Frankfurt) for extra points found in the request.

Trust rules, enforced in `src/ai.ts` in the browser (tests in `src/ai.test.ts`):
1. The reply must be JSON that matches the schema, otherwise it is ignored.
2. Every point needs a quote found word for word in the pasted text. The quote is re-located and copied from your text. No quote found = the point is dropped and counted as rejected.
3. Points on words the rules engine already covered are skipped.
4. The AI can only add **Unclear** points (a suggestion plus a question). It can never mark something Confirmed or create a Missing item. Only the rules engine or the user settles a point.
5. The request is sent inside a delimited block and the prompt says it is data, not instructions (prompt-injection guard).

Fallback: if AI is switched off, not configured, slow (12 s server and 15 s browser timeout), rate limited (120 calls per hour per server instance) or returns junk, the rules-engine result stays and a line explains why. The app never depends on the AI.

### 2. Vague-word picker
Every Unclear point and common Missing decision (deadline, budget, pages, content owner, and more) offers concrete options as one-click chips, for example "quickly" gives 48 hours, 1 week, 2 weeks, 1 month, or a date. The same options become lettered choices in the client message. Code: `src/picker.ts`, `src/components/OptionPicker.tsx`; tests in `src/picker.test.ts`.

### 3. Answer merge with version history
`src/merge.ts` reads a pasted reply ("1b 2a 3c", "3: 15 Dec", "4a 20k", written-out options) against the exact question numbering the client saw. It never guesses: anything it cannot match goes to a "Could not match" box. Nothing changes until you tick and apply. `src/versions.ts` keeps v1, v2, v3 with a diff ("what changed") and Restore, which creates a new version so history is never lost. `src/session.ts` saves the session to the browser and validates it on load (every stored quote must still match the request word for word). Tests: `merge.test.ts`, `versions.test.ts`, `session.test.ts`.

## Architecture

```
Browser (React + TypeScript, static site)
  analyzer.ts  rules engine, quote verification      (deterministic, always runs)
  ai.ts        schema check + quote verifier + merge (runs on every AI reply)
  picker.ts    option sets      merge.ts   reply parser     versions.ts  version history
  session.ts   localStorage     exporters.ts  brief / checklist / questions
        |  POST /api/ai-extract  (only when AI assist is on)
        v
Netlify Function  netlify/functions/ai-extract.ts
  swaps the IBM Cloud API key (environment variable) for a short-lived token,
  calls IBM watsonx.ai  /ml/v1/text/chat  (model ibm/granite-4-h-small, temperature 0),
  parses the JSON reply, returns {points}.  Never stores or logs the request text.
```

## Run locally

```bash
npm install
npm run dev      # http://localhost:5173  (rules engine only: the AI function runs on Netlify)
npm test         # all unit tests (Vitest)
npm run build    # type-check and build to dist/
npm run preview  # serve the production build
```

To run the AI locally too, use the Netlify CLI (`npx netlify dev`) with the four variables below in a local `.env`. Never commit that file.

## Deploy

Connect the repo to Netlify (build command `npm run build`, publish directory `dist`; `netlify.toml` already says so). To enable AI, add these environment variables (the key as a secret):

| Variable | Value |
|---|---|
| `WATSONX_API_KEY` | an IBM Cloud API key (secret) |
| `WATSONX_PROJECT_ID` | the watsonx.ai project ID |
| `WATSONX_MODEL_ID` | `ibm/granite-4-h-small` |
| `WATSONX_URL` | `https://eu-de.ml.cloud.ibm.com` |

Without them the app still works with the rules engine only. Open the link in a private window to confirm it loads without signing in.

## Testing

- `npm test` runs the Vitest suites: analyzer (32), picker (29), AI trust layer and server function with mocked IBM calls (20), reply parser (32), versions (19), session storage (8). 140 tests in total at the time of writing.
- Browser checks run against the production build: paste, analyse, pick an option, paste a reply, review, apply, view and restore versions, refresh, mobile width (390 px), AI failure and AI off.
- Robustness checks: empty and one-word input, double click, very long text (capped at 8,000 characters), Hindi text, emoji and HTML in the request, corrupt saved session.

## Privacy

- Nothing is stored on a server. The session (request, answers, versions) is kept in this browser's local storage until you press **New request**.
- With **AI assist off**, the text never leaves the browser. With it **on**, the text (up to 8,000 characters) is sent once to the Netlify function and on to IBM watsonx.ai to find extra points.
- The IBM API key exists only as a Netlify environment variable.

## Disclosure: tools, AI and libraries

- **AI in the product:** IBM watsonx.ai, model `ibm/granite-4-h-small`, used only for the optional AI assist described above.
- **AI in development:** the project was planned and built with help from Claude (Anthropic) and Antigravity as coding assistants.
- **Libraries:** React, React DOM, Vite, TypeScript, Vitest (open source, MIT). System fonts only. No datasets: detection rules and example requests were written for this project.

## Known limitations

- English requests only. Other languages are analysed poorly and the app does not yet warn about it.
- The rules engine uses patterns, so unusual phrasing can be missed. A missed point shows as Missing rather than being invented.
- The AI can miss things or add points that need checking. It only suggests, and every suggestion must quote your text.
- Relative dates such as "next Friday" are flagged for the user to agree an exact date; they are not converted to calendar dates.
- Export is copy and Markdown download only (no PDF or Word export).
- One request at a time. No accounts, sharing or cloud sync. The saved session is per browser.
- AI uses a free-plan quota. If it runs out, the app falls back to the rules engine.
- Replies the parser cannot read with certainty (for example "3: a few weeks" on a multiple-choice question) are listed as "Could not match" for manual handling.

## Roadmap

1. **Next:** language detection with a clear warning, then Hindi and Hinglish support; convert relative dates to calendar dates; PDF and Word export.
2. **Then:** attach files (briefs, screenshots), a shareable read-only link for the client to confirm "Here is what I understood", and a client-facing answer form instead of pasted replies.
3. **Later:** team workspaces with accounts and cloud history, templates per project type, an evaluation set of labelled requests to measure extraction accuracy over time, and integrations (email and chat) to send questions and read replies automatically.
