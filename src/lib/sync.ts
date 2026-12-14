import { dayPlan, logKey, type Log, type WeighIn } from "@/lib/training";

export type Stamped<T> = T & { t?: number };

export type Saved = {
  week: number;
  weekT?: number;
  logs: Stamped<Log>[];
  weights: Stamped<{ week: number; which: "friday" | "sunday"; kg: number | null }>[];
  elbows: Stamped<{ week: number; day: number; elbow: number | null }>[];
};

export type Link = { token: string; gistId?: string; url?: string };

const API = "https://api.github.com";
const DESCRIPTION = "Training log · אימון";
const FILE = "training-log.json";
const CSV = "training-log.csv";

export function emptySaved(): Saved {
  return { week: 1, logs: [], weights: [], elbows: [] };
}

export function normalize(raw: unknown): Saved {
  const value = (raw ?? {}) as Partial<Saved>;
  return {
    week: typeof value.week === "number" && value.week >= 1 && value.week <= 12 ? value.week : 1,
    weekT: typeof value.weekT === "number" ? value.weekT : 0,
    logs: Array.isArray(value.logs) ? value.logs : [],
    weights: Array.isArray(value.weights) ? value.weights : [],
    elbows: Array.isArray(value.elbows) ? value.elbows : [],
  };
}

function mergeBy<T extends { t?: number }>(a: T[], b: T[], key: (row: T) => string): T[] {
  const map = new Map<string, T>();
  for (const row of [...a, ...b]) {
    const k = key(row);
    const have = map.get(k);
    if (!have || (row.t ?? 0) >= (have.t ?? 0)) map.set(k, row);
  }
  return [...map.entries()].sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)).map((entry) => entry[1]);
}

export function merge(local: Saved, remote: Saved): Saved {
  const useLocalWeek = (local.weekT ?? 0) >= (remote.weekT ?? 0);
  return {
    week: useLocalWeek ? local.week : remote.week,
    weekT: Math.max(local.weekT ?? 0, remote.weekT ?? 0),
    logs: mergeBy(local.logs, remote.logs, (row) => logKey(row.week, row.day, row.slot)),
    weights: mergeBy(local.weights, remote.weights, (row) => `${row.week}-${row.which}`),
    elbows: mergeBy(local.elbows, remote.elbows, (row) => `${row.week}-${row.day}`),
  };
}

export function liveWeights(saved: Saved): WeighIn[] {
  return saved.weights
    .filter((row) => row.kg != null)
    .map((row) => ({ week: row.week, which: row.which, kg: row.kg as number }));
}

function cell(value: unknown) {
  const text = value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(saved: Saved) {
  const rows = [["שבוע", "אימון", "תרגיל #", "תרגיל", "הגעת", "משקל בפועל", "חזרות בסט האחרון", "סטים", "הערה"]];
  const logs = [...saved.logs].sort((a, b) => a.week - b.week || a.day - b.day || a.slot - b.slot);
  for (const log of logs) {
    const empty = log.hit == null && log.actualKg == null && log.reps == null && !log.setsDone && !log.note;
    if (empty) continue;
    rows.push([
      String(log.week),
      dayPlan(log.day)?.code ?? String(log.day),
      String(log.slot + 1),
      log.exerciseName,
      log.hit === "yes" ? "כן" : log.hit === "no" ? "לא" : "",
      log.actualKg == null ? "" : String(log.actualKg),
      log.reps == null ? "" : String(log.reps),
      String(log.setsDone || ""),
      log.note || "",
    ]);
  }
  rows.push([]);
  rows.push(["שבוע", "שקילה", "ק״ג"]);
  for (const row of liveWeights(saved).sort((a, b) => a.week - b.week || (a.which === "friday" ? -1 : 1))) {
    rows.push([String(row.week), row.which === "friday" ? "שישי" : "ראשון", String(row.kg)]);
  }
  return rows.map((row) => row.map(cell).join(",")).join("\n") + "\n";
}

export class SyncError extends Error {
  constructor(public status: number) {
    super(String(status));
  }
}

async function call(token: string, path: string, init: RequestInit = {}) {
  const response = await fetch(`${API}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "x-github-api-version": "2022-11-28",
      ...(init.body ? { "content-type": "application/json" } : {}),
    },
  });
  if (!response.ok) throw new SyncError(response.status);
  return response.json() as Promise<Record<string, unknown>>;
}

type Gist = { id: string; html_url: string; files: Record<string, { content?: string; truncated?: boolean; raw_url?: string }> };

async function findGist(token: string): Promise<Gist | null> {
  for (let page = 1; page <= 5; page++) {
    const list = (await call(token, `/gists?per_page=100&page=${page}`)) as unknown as Gist[] & { description?: string }[];
    const hit = (list as unknown as (Gist & { description: string })[]).find(
      (gist) => gist.description === DESCRIPTION && gist.files?.[FILE],
    );
    if (hit) return (await call(token, `/gists/${hit.id}`)) as unknown as Gist;
    if (list.length < 100) break;
  }
  return null;
}

async function readRemote(token: string, gist: Gist): Promise<Saved> {
  const file = gist.files?.[FILE];
  if (!file) return emptySaved();
  let text = file.content ?? "";
  if (file.truncated && file.raw_url) {
    const response = await fetch(file.raw_url, { cache: "no-store", headers: { authorization: `Bearer ${token}` } });
    text = await response.text();
  }
  try {
    return normalize(JSON.parse(text));
  } catch {
    return emptySaved();
  }
}

function files(saved: Saved) {
  return {
    [FILE]: { content: JSON.stringify(saved) },
    [CSV]: { content: toCsv(saved) },
  };
}

export async function syncWithGist(link: Link, local: Saved): Promise<{ saved: Saved; link: Link }> {
  let gist: Gist | null = null;
  if (link.gistId) {
    try {
      gist = (await call(link.token, `/gists/${link.gistId}`)) as unknown as Gist;
    } catch (error) {
      if (!(error instanceof SyncError) || error.status !== 404) throw error;
    }
  }
  if (!gist) gist = await findGist(link.token);
  if (!gist) {
    const created = (await call(link.token, "/gists", {
      method: "POST",
      body: JSON.stringify({ description: DESCRIPTION, public: false, files: files(local) }),
    })) as unknown as Gist;
    return { saved: local, link: { token: link.token, gistId: created.id, url: created.html_url } };
  }
  const remote = await readRemote(link.token, gist);
  const merged = merge(local, remote);
  if (JSON.stringify(merged) !== JSON.stringify(remote)) {
    await call(link.token, `/gists/${gist.id}`, { method: "PATCH", body: JSON.stringify({ files: files(merged) }) });
  }
  return { saved: merged, link: { token: link.token, gistId: gist.id, url: gist.html_url } };
}
