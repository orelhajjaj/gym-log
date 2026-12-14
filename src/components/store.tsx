"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { checkKey, logKey, type Log, type WeighIn } from "@/lib/training";
import { emptySaved, liveWeights, merge, normalize, syncWithGist, SyncError, type Link, type Saved } from "@/lib/sync";

export type SyncState = "local" | "syncing" | "synced" | "offline" | "denied";

type Store = {
  week: number;
  setWeek: (week: number) => void;
  logs: Map<string, Log>;
  weights: WeighIn[];
  elbows: Map<string, number | null>;
  ready: boolean;
  offline: boolean;
  saved: boolean;
  status: string;
  sync: SyncState;
  syncedAt: number | null;
  logUrl: string | null;
  connect: (code: string) => void;
  disconnect: () => void;
  syncNow: () => void;
  saveLog: (log: Log) => void;
  saveWeight: (week: number, which: "friday" | "sunday", kg: number | null) => void;
  saveElbow: (week: number, day: number, elbow: number | null) => void;
};

const Ctx = createContext<Store | null>(null);
const DATA = "training-log-data-v1";
const LINK = "training-log-sync-v1";

function load(): Saved {
  try {
    const raw = localStorage.getItem(DATA);
    return raw ? normalize(JSON.parse(raw)) : emptySaved();
  } catch {
    return emptySaved();
  }
}

function loadLink(): Link | null {
  try {
    const raw = localStorage.getItem(LINK);
    const parsed = raw ? (JSON.parse(raw) as Link) : null;
    return parsed && typeof parsed.token === "string" && parsed.token ? parsed : null;
  } catch {
    return null;
  }
}

function storeLink(link: Link | null) {
  if (link) localStorage.setItem(LINK, JSON.stringify(link));
  else localStorage.removeItem(LINK);
}

function cleanCode(raw: string) {
  const text = raw.trim();
  const match = text.match(/sync=([A-Za-z0-9_]+)/);
  return (match ? match[1] : text).replace(/[^A-Za-z0-9_]/g, "");
}

export function useStore() {
  const value = useContext(Ctx);
  if (!value) throw new Error("store");
  return value;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [week, setWeekState] = useState(1);
  const [logs, setLogs] = useState<Map<string, Log>>(new Map());
  const [weights, setWeights] = useState<WeighIn[]>([]);
  const [elbows, setElbows] = useState<Map<string, number | null>>(new Map());
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(false);
  const [sync, setSync] = useState<SyncState>("local");
  const [syncedAt, setSyncedAt] = useState<number | null>(null);
  const [logUrl, setLogUrl] = useState<string | null>(null);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const state = useRef<Saved>(emptySaved());
  const link = useRef<Link | null>(null);
  const running = useRef(false);
  const again = useRef(false);

  const apply = (data: Saved) => {
    const map = new Map<string, Log>();
    for (const row of data.logs) {
      const { t: _t, ...log } = row;
      map.set(logKey(log.week, log.day, log.slot), log);
    }
    const elbowMap = new Map<string, number | null>();
    for (const row of data.elbows) elbowMap.set(checkKey(row.week, row.day), row.elbow);
    setLogs(map);
    setWeights(liveWeights(data));
    setElbows(elbowMap);
    setWeekState(data.week);
  };

  const writeLocal = () => {
    try {
      localStorage.setItem(DATA, JSON.stringify(state.current));
    } catch {
      return;
    }
  };

  const runSync = useCallback(async () => {
    if (!link.current) return;
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    setSync("syncing");
    try {
      const sent = JSON.stringify(state.current);
      const result = await syncWithGist(link.current, state.current);
      if (!link.current) return;
      link.current = result.link;
      storeLink(result.link);
      setLogUrl(result.link.url ?? null);
      const changedMeanwhile = JSON.stringify(state.current) !== sent;
      state.current = changedMeanwhile ? merge(state.current, result.saved) : result.saved;
      if (changedMeanwhile) again.current = true;
      else {
        writeLocal();
        apply(state.current);
      }
      setSync("synced");
      setSyncedAt(Date.now());
    } catch (error) {
      setSync(error instanceof SyncError && error.status === 401 ? "denied" : "offline");
    } finally {
      running.current = false;
      if (again.current) {
        again.current = false;
        void runSync();
      }
    }
  }, []);

  const schedulePush = useCallback(() => {
    if (!link.current) return;
    if (pushTimer.current) clearTimeout(pushTimer.current);
    pushTimer.current = setTimeout(() => void runSync(), 800);
  }, [runSync]);

  const persist = (patch: Partial<Saved>) => {
    state.current = { ...state.current, ...patch };
    writeLocal();
    setSaved(true);
    if (savedTimer.current) clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setSaved(false), 1400);
    schedulePush();
  };

  useEffect(() => {
    const data = load();
    state.current = data;
    apply(data);
    const fromHash = window.location.hash.match(/sync=([A-Za-z0-9_]+)/);
    if (fromHash) {
      const current = loadLink();
      storeLink(current?.token === fromHash[1] ? current : { token: fromHash[1] });
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    link.current = loadLink();
    setLogUrl(link.current?.url ?? null);
    setReady(true);
    try {
      void navigator.storage?.persist?.();
    } catch {
      /* storage persistence is best effort */
    }
    if (link.current) void runSync();
    const wake = () => {
      if (document.visibilityState === "visible") void runSync();
    };
    const online = () => void runSync();
    window.addEventListener("online", online);
    document.addEventListener("visibilitychange", wake);
    const tick = window.setInterval(wake, 60_000);
    return () => {
      window.removeEventListener("online", online);
      document.removeEventListener("visibilitychange", wake);
      window.clearInterval(tick);
    };
  }, [runSync]);

  const connect = useCallback(
    (code: string) => {
      const token = cleanCode(code);
      if (!token) return;
      link.current = { token };
      storeLink(link.current);
      void runSync();
    },
    [runSync],
  );

  const disconnect = useCallback(() => {
    link.current = null;
    storeLink(null);
    setLogUrl(null);
    setSync("local");
    setSyncedAt(null);
  }, []);

  const syncNow = useCallback(() => void runSync(), [runSync]);

  const setWeek = useCallback((next: number) => {
    setWeekState(next);
    persist({ week: next, weekT: Date.now() });
  }, []);

  const saveLog = useCallback((log: Log) => {
    const key = logKey(log.week, log.day, log.slot);
    setLogs((prev) => new Map(prev).set(key, log));
    persist({
      logs: [...state.current.logs.filter((row) => logKey(row.week, row.day, row.slot) !== key), { ...log, t: Date.now() }],
    });
  }, []);

  const saveWeight = useCallback((nextWeek: number, which: "friday" | "sunday", kg: number | null) => {
    const next = [
      ...state.current.weights.filter((row) => !(row.week === nextWeek && row.which === which)),
      { week: nextWeek, which, kg, t: Date.now() },
    ];
    setWeights(liveWeights({ ...state.current, weights: next }));
    persist({ weights: next });
  }, []);

  const saveElbow = useCallback((nextWeek: number, day: number, elbow: number | null) => {
    setElbows((prev) => new Map(prev).set(checkKey(nextWeek, day), elbow));
    persist({
      elbows: [
        ...state.current.elbows.filter((row) => !(row.week === nextWeek && row.day === day)),
        { week: nextWeek, day, elbow, t: Date.now() },
      ],
    });
  }, []);

  const status = !ready
    ? "טוען"
    : sync === "syncing"
      ? "מסנכרן…"
      : sync === "offline"
        ? "שמור בטלפון · ממתין לרשת"
        : sync === "denied"
          ? "הסנכרון נותק"
          : saved && sync === "local"
            ? "נשמר בטלפון"
            : sync === "synced"
              ? "מסונכרן ✓"
              : "";

  return (
    <Ctx.Provider
      value={{
        week,
        setWeek,
        logs,
        weights,
        elbows,
        ready,
        offline: sync === "offline",
        saved,
        status,
        sync,
        syncedAt,
        logUrl,
        connect,
        disconnect,
        syncNow,
        saveLog,
        saveWeight,
        saveElbow,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
