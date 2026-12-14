import { extractPoints, mergeAiPoints, withAiUnavailable } from "./ai";
import type { Analysis } from "./types";

const TIMEOUT_MS = 15000;

/** Ask the server function for extra points. Always resolves: any failure returns the rules-only result. */
export async function enhanceWithAi(base: Analysis, signal?: AbortSignal): Promise<Analysis> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  signal?.addEventListener("abort", () => ctrl.abort());
  try {
    const res = await fetch("/api/ai-extract", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: base.text }),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      const reason = res.status === 503 || res.status === 404 ? "AI is not set up on this site" : res.status === 429 ? "AI limit reached for now" : "AI did not answer";
      return withAiUnavailable(base, reason);
    }
    const body = (await res.json()) as { points?: unknown };
    return mergeAiPoints(base, extractPoints({ points: body.points }));
  } catch (e) {
    return withAiUnavailable(base, e instanceof Error && e.name === "AbortError" ? "AI took too long" : "AI could not be reached");
  } finally {
    clearTimeout(timer);
  }
}
