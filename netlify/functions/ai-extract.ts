import { SYSTEM_PROMPT, wrapRequest, parseModelJson, extractPoints } from "../../src/ai";

declare const process: { env: Record<string, string | undefined> };

/**
 * POST /api/ai-extract   body: { text: string }   ->   { points: [...] }
 * Holds the IBM Cloud API key on the server. The browser never sees it.
 * Any failure returns a non-200 status and the app falls back to the rules engine.
 */

const MAX_CHARS = 8000;
const TIMEOUT_MS = 12000;
const HOURLY_LIMIT = 120; // protects the free-plan quota, per server instance

let token: { value: string; expires: number } | null = null;
let windowStart = Date.now();
let used = 0;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

async function getToken(apiKey: string, signal: AbortSignal): Promise<string> {
  if (token && token.expires > Date.now() + 60_000) return token.value;
  const res = await fetch("https://iam.cloud.ibm.com/identity/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded", accept: "application/json" },
    body: new URLSearchParams({ grant_type: "urn:ibm:params:oauth:grant-type:apikey", apikey: apiKey }),
    signal,
  });
  if (!res.ok) throw new Error(`iam ${res.status}`);
  const data = (await res.json()) as { access_token: string; expires_in?: number };
  token = { value: data.access_token, expires: Date.now() + (data.expires_in ?? 3000) * 1000 };
  return token.value;
}

export default async (req: Request): Promise<Response> => {
  if (req.method !== "POST") return json(405, { error: "method_not_allowed" });
  const { WATSONX_API_KEY, WATSONX_PROJECT_ID, WATSONX_MODEL_ID, WATSONX_URL } = process.env;
  if (!WATSONX_API_KEY || !WATSONX_PROJECT_ID || !WATSONX_MODEL_ID || !WATSONX_URL) {
    return json(503, { error: "not_configured" });
  }

  let text: unknown;
  try {
    text = ((await req.json()) as { text?: unknown }).text;
  } catch {
    return json(400, { error: "bad_json" });
  }
  if (typeof text !== "string" || text.trim().length < 5) return json(400, { error: "bad_text" });
  const input = text.slice(0, MAX_CHARS);

  if (Date.now() - windowStart > 3_600_000) {
    windowStart = Date.now();
    used = 0;
  }
  if (++used > HOURLY_LIMIT) return json(429, { error: "rate_limited" });

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const bearer = await getToken(WATSONX_API_KEY, ctrl.signal);
    const res = await fetch(`${WATSONX_URL.replace(/\/$/, "")}/ml/v1/text/chat?version=2023-05-29`, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json", authorization: `Bearer ${bearer}` },
      body: JSON.stringify({
        project_id: WATSONX_PROJECT_ID,
        model_id: WATSONX_MODEL_ID,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: [{ type: "text", text: wrapRequest(input) }] },
        ],
        temperature: 0,
        max_tokens: 1500,
      }),
      signal: ctrl.signal,
    });
    if (res.status === 401) token = null;
    if (!res.ok) return json(502, { error: "model_error", status: res.status });
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return json(502, { error: "empty_reply" });
    const points = extractPoints(parseModelJson(content));
    return json(200, { points });
  } catch (e) {
    const aborted = e instanceof Error && e.name === "AbortError";
    return json(aborted ? 504 : 502, { error: aborted ? "timeout" : "failed" });
  } finally {
    clearTimeout(timer);
  }
};

export const config = { path: "/api/ai-extract" };
