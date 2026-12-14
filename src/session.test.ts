import { describe, expect, it } from "vitest";
import { analyze } from "./analyzer";
import { applyChanges, initialVersion, restoreVersion } from "./versions";
import { clearSession, loadSession, parseSession, saveSession, SESSION_KEY } from "./session";
import type { Session } from "./session";

const memory = () => {
  const m = new Map<string, string>();
  return {
    m,
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
};

const analysis = analyze("Build a modern website quickly.");
const budget = analysis.items.find((i) => i.title === "Budget")!.id;

const makeSession = (): Session => {
  const v1 = initialVersion({}, {}, new Date("2026-12-13T10:00:00Z"));
  const r = applyChanges([v1], analysis, {}, {}, [{ itemId: budget, entryN: 2, value: "A fixed amount: 20k", kind: "option", sourceText: "2a 20k", confidence: "exact" }], "2a 20k", new Date("2026-12-13T11:00:00Z"));
  const back = restoreVersion(r.versions, "v1", analysis, new Date("2026-12-13T12:00:00Z"));
  return { analysis, answers: back.answers, sources: back.sources, versions: back.versions, qMode: "choices" };
};

describe("session storage", () => {
  it("uses the key briefready.session.v1", () => {
    expect(SESSION_KEY).toBe("briefready.session.v1");
    const s = memory();
    expect(saveSession(makeSession(), s)).toBe(true);
    expect([...s.m.keys()]).toEqual(["briefready.session.v1"]);
  });

  it("restores analysis, answers, sources and every version after a refresh", () => {
    const s = memory();
    const before = makeSession();
    saveSession(before, s);
    const after = loadSession(s)!;
    expect(after.analysis).toEqual(before.analysis);
    expect(after.versions.map((v) => v.label)).toEqual(["v1", "v2", "v3"]);
    expect(after.versions[1].answers).toEqual({ [budget]: "A fixed amount: 20k" });
    expect(after.versions[1].sources).toEqual({ [budget]: "option" });
    expect(after.versions[1].replyText).toBe("2a 20k");
    expect(after.versions[2].restoredFrom).toBe("v1");
    expect(after.answers).toEqual({});
  });

  it("New request clears it", () => {
    const s = memory();
    saveSession(makeSession(), s);
    clearSession(s);
    expect(s.m.size).toBe(0);
    expect(loadSession(s)).toBeNull();
  });

  it("empty or missing storage gives no session", () => {
    expect(loadSession(memory())).toBeNull();
    expect(loadSession(null)).toBeNull();
    expect(loadSession()).toBeNull(); // no window in the test environment
  });

  it("never throws when storage throws", () => {
    const boom = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("quota");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadSession(boom)).toBeNull();
    expect(saveSession(makeSession(), boom)).toBe(false);
    expect(() => clearSession(boom)).not.toThrow();
  });

  it("ignores corrupt or unexpected data", () => {
    for (const raw of ["", "{", "null", "[]", '{"analysis":1}', '{"analysis":{"text":"x","projectType":"Web","items":[],"quoteCheck":{}},"answers":{"i1":5},"sources":{},"versions":[]}']) {
      expect(parseSession(raw), raw).toBeNull();
    }
  });

  it("rejects a session whose quotes no longer match the request text", () => {
    const s = makeSession();
    const tampered = JSON.parse(JSON.stringify(s));
    const item = tampered.analysis.items.find((i: { quotes: unknown[] }) => i.quotes.length);
    item.quotes[0].text = "something the client never wrote";
    expect(parseSession(JSON.stringify(tampered))).toBeNull();
  });

  it("starts a v1 when versions are missing", () => {
    const s = makeSession();
    const p = parseSession(JSON.stringify({ ...s, versions: [], answers: { [budget]: "20k" }, sources: { [budget]: "typed" } }))!;
    expect(p.versions).toHaveLength(1);
    expect(p.versions[0].answers).toEqual({ [budget]: "20k" });
  });
});
