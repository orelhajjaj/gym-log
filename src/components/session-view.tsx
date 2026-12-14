"use client";

import { useEffect, useRef, useState } from "react";
import { NumStep } from "./num-step";
import { useStore } from "./store";
import {
  banner,
  checkKey,
  dayPlan,
  formatKg,
  logKey,
  plan,
  pretty,
  progressionHint,
  repLow,
  restClock,
  targetView,
  weekMeta,
  type Log,
} from "@/lib/training";

function beep(ctxRef: { current: AudioContext | null }) {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  const ctx = ctxRef.current ?? new AudioCtx();
  ctxRef.current = ctx;
  void ctx.resume();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = 784;
  osc.connect(gain);
  gain.connect(ctx.destination);
  const t = ctx.currentTime;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
  osc.start(t);
  osc.stop(t + 0.34);
}

export function SessionView({ day, onBack }: { day: number; onBack: () => void }) {
  const { week, logs, elbows, saveLog, saveElbow, saved, offline } = useStore();
  const session = dayPlan(day);
  const meta = weekMeta(week);
  const firstOpen = (() => {
    for (let slot = 0; slot < session.exercises.length; slot++) {
      if (!logs.get(logKey(week, day, slot))?.hit) return slot;
    }
    return 0;
  })();
  const [slot, setSlot] = useState(firstOpen);
  const [swapping, setSwapping] = useState(false);
  const [cueOpen, setCueOpen] = useState(false);
  const [note, setNote] = useState("");
  const [restUntil, setRestUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [restDone, setRestDone] = useState(false);
  const audio = useRef<AudioContext | null>(null);
  const beeped = useRef(false);
  const logsRef = useRef(logs);
  logsRef.current = logs;

  const exercise = session.exercises[slot];
  const prescribed = exercise.weeks[week - 1];
  const stored = logs.get(logKey(week, day, slot));
  const name = stored?.exerciseName || exercise.name;
  const view = targetView(exercise, prescribed, name);
  const log: Log = stored ?? {
    week,
    day,
    slot,
    exerciseName: exercise.name,
    hit: null,
    actualKg: null,
    reps: null,
    setsDone: 0,
    note: "",
  };
  const prev = logs.get(logKey(week - 1, day, slot));
  const prevSlot = exercise.weeks[week - 2];
  const hint =
    prev && prev.exerciseName === name && prevSlot
      ? progressionHint(week, prevSlot, prev, view.jump, view.bodyweight, view.perHand)
      : null;
  const line = banner(prescribed, meta.kind);
  const partner =
    exercise.superset === "A1"
      ? session.exercises[slot + 1]
      : exercise.superset === "A2"
        ? session.exercises[slot - 1]
        : null;
  const elbow = elbows.get(checkKey(week, day));
  const left = restUntil == null ? 0 : Math.max(0, restUntil - now);

  useEffect(() => {
    if (restUntil == null) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [restUntil]);

  useEffect(() => {
    if (restUntil == null) return;
    if (left > 0) {
      beeped.current = false;
      return;
    }
    if (!beeped.current) {
      beeped.current = true;
      beep(audio);
      setRestDone(true);
    }
  }, [left, restUntil]);

  useEffect(() => {
    let released = false;
    let lock: WakeLockSentinel | null = null;
    const ask = () => {
      navigator.wakeLock
        ?.request("screen")
        .then((next) => {
          if (released) void next.release();
          else lock = next;
        })
        .catch(() => undefined);
    };
    ask();
    const onVis = () => {
      if (document.visibilityState === "visible") ask();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      released = true;
      document.removeEventListener("visibilitychange", onVis);
      void lock?.release();
    };
  }, []);

  useEffect(() => {
    setSwapping(false);
    setCueOpen(false);
    setNote(logsRef.current.get(logKey(week, day, slot))?.note ?? "");
  }, [slot, day, week]);

  function patch(partial: Partial<Log>) {
    saveLog({ ...log, exerciseName: name, ...partial });
  }

  function leave(next: number | null) {
    const current = logs.get(logKey(week, day, slot))?.note ?? "";
    if (note !== current) patch({ note });
    if (next == null) onBack();
    else setSlot(next);
  }

  function chooseSwap(nextName: string) {
    setSwapping(false);
    if (nextName === name) return;
    saveLog({
      week,
      day,
      slot,
      exerciseName: nextName,
      hit: null,
      actualKg: null,
      reps: null,
      setsDone: 0,
      note: "",
    });
  }

  function tapSet(index: number) {
    const want = index + 1;
    const setsDone = log.setsDone >= want ? index : want;
    patch({ setsDone });
    if (setsDone > log.setsDone) {
      beep(audio);
      setRestDone(false);
      setRestUntil(Date.now() + prescribed.rest * 1000);
      setNow(Date.now());
    } else {
      setRestUntil(null);
      setRestDone(false);
    }
  }

  const swaps = plan.swaps[exercise.muscle] ?? [];
  const restLabel = left > 0 ? restClock(Math.ceil(left / 1000)) : restDone ? "יאללה" : "";

  return (
    <div className="screen session">
      <header className="session-top">
        <button type="button" className="text-btn" onClick={() => leave(null)}>
          חזרה
        </button>
        <p>
          שבוע {week} · {session.code}
        </p>
        <p className="save-state">{offline ? "ממתין לרשת" : saved ? "נשמר" : `${slot + 1}/6`}</p>
      </header>
      <div className="slot-row" role="tablist" aria-label="תרגילים">
        {session.exercises.map((item, index) => {
          const filled = Boolean(logs.get(logKey(week, day, index))?.hit);
          return (
            <button
              key={item.name}
              type="button"
              className="slot-dot"
              data-on={index === slot}
              data-done={filled}
              onClick={() => leave(index)}
              aria-label={`תרגיל ${index + 1}`}
            >
              {index + 1}
            </button>
          );
        })}
      </div>
      {left > 0 || restDone ? (
        <div className={`rest-bar ${restDone ? "rest-done" : ""}`}>
          <strong dir="ltr">{restLabel}</strong>
          <span>{restDone ? "המנוחה נגמרה" : "מנוחה"}</span>
          <button type="button" onClick={() => { setRestUntil(null); setRestDone(false); }}>
            דלג
          </button>
          {left > 0 && (
            <button type="button" dir="ltr" onClick={() => setRestUntil((value) => (value ?? Date.now()) + 15_000)}>
              +15
            </button>
          )}
        </div>
      ) : null}
      {swapping ? (
        <div className="swap-list">
          <p className="kicker">החלפה · {exercise.muscle}</p>
          <h2>מה יש בחדר</h2>
          <button type="button" className="swap-row" data-on={name === exercise.name} onClick={() => chooseSwap(exercise.name)}>
            <span>{exercise.name}</span>
            <small>התרגיל בתוכנית</small>
          </button>
          {swaps
            .filter((option) => option.name !== exercise.name)
            .map((option) => (
              <button key={option.name} type="button" className="swap-row" data-on={name === option.name} onClick={() => chooseSwap(option.name)}>
                <span>{option.name}</span>
                <small>{option.bodyweight ? "משקל גוף" : `בסיס ${formatKg(option.base)}`}</small>
              </button>
            ))}
          <button type="button" className="text-btn swap-close" onClick={() => setSwapping(false)}>
            סגור
          </button>
        </div>
      ) : (
        <>
          <p className="kicker">{exercise.muscle}</p>
          <h2 className="lift-name">{name}</h2>
          {view.swapped && <p className="fine">במקום {exercise.name}. מתחילים מהבסיס של התרגיל החדש.</p>}
          {partner && (
            <p className="superset">
              {exercise.superset} · סופרסט עם {partner.name}
            </p>
          )}
          {line && <p className="banner">{line}</p>}
          <p className="target-caption">{view.swapped ? "בסיס להתחלה" : "יעד התוכנית"}</p>
          <p className={view.word ? "hero hero-word" : "hero"} dir="ltr">
            {view.hero}
          </p>
          {!view.word && <p className="unit">{view.unit}</p>}
          {hint && <p className="hint">{hint}</p>}
          <p className="prescription" dir="ltr">
            {prescribed.sets} × {pretty(prescribed.reps)} · {restClock(prescribed.rest)}
          </p>
          {slot === 0 && (
            <p className="ramp">
              לפני הראשי
              <span dir="ltr">50% × 8</span>
              <span dir="ltr">70% × 5</span>
              <span dir="ltr">85% × 2</span>
              <span>חימום מרפק: 45 שניות, 3 פעמים.</span>
            </p>
          )}
          {!view.swapped && (
            <button type="button" className="text-btn cue-toggle" onClick={() => setCueOpen((open) => !open)}>
              {cueOpen ? "סגור הסבר" : "איך מבצעים"}
            </button>
          )}
          {cueOpen && !view.swapped && <p className="cue">{exercise.cue}</p>}
          <div className="sets" aria-label="סטים">
            {Array.from({ length: prescribed.sets }, (_, index) => (
              <button
                key={index}
                type="button"
                className="set-btn"
                data-on={log.setsDone > index}
                aria-pressed={log.setsDone > index}
                aria-label={`סט ${index + 1}`}
                onClick={() => tapSet(index)}
              >
                {index + 1}
              </button>
            ))}
          </div>
          <div className="elbow">
            <span>כאב מרפק</span>
            <div>
              {[0, 1, 2, 3, 4, 5].map((level) => (
                <button
                  key={level}
                  type="button"
                  data-on={elbow === level}
                  onClick={() => saveElbow(week, day, elbow === level ? null : level)}
                >
                  {level === 5 ? "5+" : level}
                </button>
              ))}
            </div>
          </div>
          {elbow != null && elbow >= 4 && (
            <p className="pain">מעל 3 מתוך 10: מורידים משקל או מחליפים. כאב חד — עוצרים.</p>
          )}
          <p className="field-label">הגעת ליעד?</p>
          <div className="hit-row">
            <button type="button" className="hit yes" data-on={log.hit === "yes"} onClick={() => patch({ hit: log.hit === "yes" ? null : "yes" })}>
              כן
            </button>
            <button type="button" className="hit no" data-on={log.hit === "no"} onClick={() => patch({ hit: log.hit === "no" ? null : "no" })}>
              לא
            </button>
          </div>
          <NumStep
            label={view.bodyweight ? "משקל נוסף" : "משקל בפועל"}
            value={log.actualKg}
            step={view.jump}
            seed={view.seed}
            suffix={view.bodyweight ? "ק״ג" : view.unit}
            onChange={(actualKg) => patch({ actualKg })}
          />
          <NumStep
            label={meta.kind === "test" && line ? "חזרות בסט האחרון" : "חזרות בסט האחרון"}
            value={log.reps}
            step={1}
            seed={repLow(prescribed.reps)}
            suffix=""
            onChange={(reps) => patch({ reps })}
          />
          <label className="note">
            הערה
            <textarea
              rows={2}
              maxLength={300}
              value={note}
              placeholder="רשות"
              onChange={(event) => setNote(event.target.value)}
              onBlur={() => {
                if (note !== log.note) patch({ note });
              }}
            />
          </label>
          <div className="session-actions">
            <button type="button" className="ghost" onClick={() => setSwapping(true)}>
              החלף תרגיל
            </button>
            {slot > 0 && (
              <button type="button" className="ghost" onClick={() => leave(slot - 1)}>
                הקודם
              </button>
            )}
            <button
              type="button"
              className="primary"
              onClick={() => leave(slot < session.exercises.length - 1 ? slot + 1 : null)}
            >
              {slot < session.exercises.length - 1 ? (exercise.superset === "A1" ? "לסופרסט" : "הבא") : "סיום"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
