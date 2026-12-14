"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { checkKey, logKey, type Log, type WeighIn } from "@/lib/training";

type Store = {
  week: number;
  setWeek: (week: number) => void;
  logs: Map<string, Log>;
  weights: WeighIn[];
  elbows: Map<string, number | null>;
  ready: boolean;
  offline: boolean;
  saved: boolean;
  saveLog: (log: Log) => void;
  saveWeight: (week: number, which: "friday" | "sunday", kg: number | null) => void;
  saveElbow: (week: number, day: number, elbow: number | null) => void;
};

type Saved = {
  week: number;
  logs: Log[];
  weights: WeighIn[];
  elbows: { week: number; day: number; elbow: number | null }[];
};

const Ctx = createContext<Store | null>(null);
const DATA = "training-log-data-v1";

function load(): Saved {
  try {
    const raw = localStorage.getItem(DATA);
    const parsed = raw ? (JSON.parse(raw) as Partial<Saved>) : {};
    return {
      week: typeof parsed.week === "number" && parsed.week >= 1 && parsed.week <= 12 ? parsed.week : 1,
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
      weights: Array.isArray(parsed.weights) ? parsed.weights : [],
      elbows: Array.isArray(parsed.elbows) ? parsed.elbows : [],
    };
  } catch {
    return { week: 1, logs: [], weights: [], elbows: [] };
  }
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
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const state = useRef<Saved>({ week: 1, logs: [], weights: [], elbows: [] });

  const persist = (patch: Partial<Saved>) => {
    state.current = { ...state.current, ...patch };
    try {
      localStorage.setItem(DATA, JSON.stringify(state.current));
    } catch {
      return;
    }
    setSaved(true);
    if (savedTimer.current) clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setSaved(false), 1400);
  };

  useEffect(() => {
    const data = load();
    state.current = data;
    const map = new Map<string, Log>();
    for (const log of data.logs) map.set(logKey(log.week, log.day, log.slot), log);
    const elbowMap = new Map<string, number | null>();
    for (const row of data.elbows) elbowMap.set(checkKey(row.week, row.day), row.elbow);
    setLogs(map);
    setWeights(data.weights.filter((row) => row.kg != null));
    setElbows(elbowMap);
    setWeekState(data.week);
    setReady(true);
    try {
      navigator.storage?.persist?.();
    } catch {
      return;
    }
  }, []);

  const setWeek = useCallback((next: number) => {
    setWeekState(next);
    persist({ week: next });
  }, []);

  const saveLog = useCallback((log: Log) => {
    const key = logKey(log.week, log.day, log.slot);
    setLogs((prev) => new Map(prev).set(key, log));
    persist({
      logs: [...state.current.logs.filter((row) => logKey(row.week, row.day, row.slot) !== key), log],
    });
  }, []);

  const saveWeight = useCallback((nextWeek: number, which: "friday" | "sunday", kg: number | null) => {
    const rest = state.current.weights.filter((row) => !(row.week === nextWeek && row.which === which));
    const next = kg == null ? rest : [...rest, { week: nextWeek, which, kg }];
    setWeights(next);
    persist({ weights: next });
  }, []);

  const saveElbow = useCallback((nextWeek: number, day: number, elbow: number | null) => {
    setElbows((prev) => new Map(prev).set(checkKey(nextWeek, day), elbow));
    persist({
      elbows: [
        ...state.current.elbows.filter((row) => !(row.week === nextWeek && row.day === day)),
        { week: nextWeek, day, elbow },
      ],
    });
  }, []);

  return (
    <Ctx.Provider
      value={{ week, setWeek, logs, weights, elbows, ready, offline: false, saved, saveLog, saveWeight, saveElbow }}
    >
      {children}
    </Ctx.Provider>
  );
}
