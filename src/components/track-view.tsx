"use client";

import { useState } from "react";
import {
  doneVolume,
  epley,
  formatKg,
  latestWeigh,
  logKey,
  plan,
  plannedVolume,
  pretty,
  weekSummary,
  weightOf,
  MUSCLES,
  type WeighIn,
} from "@/lib/training";
import { useStore } from "./store";
import { WeekBar } from "./week-bar";

function parseKg(raw: string) {
  const cleaned = raw.replace(",", ".").trim();
  if (cleaned === "") return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n < 30 || n > 250) return undefined;
  return Math.round(n * 10) / 10;
}

function KgField({
  value,
  onCommit,
  label,
}: {
  value: number | null;
  onCommit: (kg: number | null) => void;
  label: string;
}) {
  const [text, setText] = useState(value == null ? "" : formatKg(value));
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setText(value == null ? "" : formatKg(value));
  }
  return (
    <input
      aria-label={label}
      inputMode="decimal"
      dir="ltr"
      value={text}
      placeholder="—"
      onChange={(event) => setText(event.target.value)}
      onBlur={() => {
        const next = parseKg(text);
        if (next === undefined) {
          setText(value == null ? "" : formatKg(value));
          return;
        }
        onCommit(next);
      }}
    />
  );
}

function Spark({ weights }: { weights: WeighIn[] }) {
  const points = [plan.startKg];
  for (let week = 1; week <= 12; week++) {
    const value = weightOf(weights, week, "sunday")?.kg ?? weightOf(weights, week, "friday")?.kg;
    if (value != null) points.push(value);
  }
  if (points.length < 2) return null;
  const min = Math.min(...points) - 0.4;
  const max = Math.max(...points) + 0.4;
  const width = 320;
  const height = 78;
  const coords = points.map((kg, index) => {
    const x = (index / (points.length - 1)) * (width - 12) + 6;
    const y = height - 10 - ((kg - min) / (max - min || 1)) * (height - 20);
    return [x, y] as const;
  });
  const d = coords.map((point, index) => `${index === 0 ? "M" : "L"}${point[0].toFixed(1)},${point[1].toFixed(1)}`).join(" ");
  return (
    <svg className="spark" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="משקל הגוף מהפתיחה ועד השקילה האחרונה">
      <path d={d} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {coords.map((point, index) => (
        <circle key={index} cx={point[0]} cy={point[1]} r={index === coords.length - 1 ? 3.5 : 2.2} fill="currentColor" />
      ))}
    </svg>
  );
}

export function TrackView({ onOpen }: { onOpen: (day: number, week?: number) => void }) {
  const { week, setWeek, logs, weights, saveWeight, ready, offline, saved } = useStore();
  const [copied, setCopied] = useState(false);
  const latest = latestWeigh(weights);
  const ordered = [...weights].sort((a, b) => a.week - b.week || (a.which === "friday" ? -1 : 1));
  const previous = ordered.length > 1 ? ordered[ordered.length - 2] : null;
  const fromStart = latest ? Math.round((latest.kg - plan.startKg) * 10) / 10 : null;
  const fromPrev = latest && previous ? Math.round((latest.kg - previous.kg) * 10) / 10 : null;
  const planned = plannedVolume(week);
  const done = doneVolume(logs, week);
  const maxSets = Math.max(20, ...Object.values(planned));

  async function copyWeek() {
    const text = weekSummary(logs, week);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      setCopied(false);
    }
  }

  function signed(n: number) {
    return `${n > 0 ? "+" : ""}${formatKg(n)}`;
  }

  return (
    <div className="screen">
      <header className="top">
        <div>
          <h1>מעקב</h1>
          <p>שקילה, נפח, והרמות המרכזיות</p>
        </div>
        <p className="save-state">{!ready ? "טוען" : offline ? "ממתין לרשת" : saved ? "נשמר" : ""}</p>
      </header>
      <WeekBar />
      <section className="panel">
        <p className="kicker">משקל גוף</p>
        <div className="stat-row">
          <div>
            <small>פתיחה</small>
            <strong dir="ltr">{plan.startKg}</strong>
          </div>
          <div>
            <small>אחרון</small>
            <strong dir="ltr">{latest ? formatKg(latest.kg) : "—"}</strong>
          </div>
          <div>
            <small>מהפתיחה</small>
            <strong dir="ltr">{fromStart == null ? "—" : signed(fromStart)}</strong>
          </div>
          <div>
            <small>מהקודם</small>
            <strong dir="ltr">{fromPrev == null ? "—" : signed(fromPrev)}</strong>
          </div>
        </div>
        <Spark weights={weights} />
        <div className="weigh-table">
          <div className="weigh-head">
            <span>שבוע</span>
            <span>שישי</span>
            <span>ראשון</span>
          </div>
          {plan.weeksMeta.map((item) => {
            const friday = weightOf(weights, item.n, "friday");
            const sunday = weightOf(weights, item.n, "sunday");
            return (
              <div key={item.n} className="weigh-row" data-on={item.n === week}>
                <span>{item.n}</span>
                <KgField label={`שבוע ${item.n} שישי`} value={friday?.kg ?? null} onCommit={(kg) => saveWeight(item.n, "friday", kg)} />
                <KgField label={`שבוע ${item.n} ראשון`} value={sunday?.kg ?? null} onCommit={(kg) => saveWeight(item.n, "sunday", kg)} />
              </div>
            );
          })}
        </div>
      </section>
      <section className="panel">
        <p className="kicker">סטים בשבוע {week}</p>
        <p className="fine">הפס המלא הוא מה שהתוכנית קבעה. המילוי הוא סטים שסומנו, או התרגיל אם מולאו כן, משקל או חזרות.</p>
        {MUSCLES.map((muscle) => {
          const goal = planned[muscle] ?? 0;
          const got = done[muscle] ?? 0;
          return (
            <div key={muscle} className="vol">
              <div className="vol-label">
                <span>{muscle}</span>
                <span dir="ltr">
                  {got}/{goal}
                </span>
              </div>
              <div className="vol-track">
                <span style={{ width: `${Math.min(100, (goal / maxSets) * 100)}%` }} />
                <b style={{ width: `${Math.min(100, (got / maxSets) * 100)}%` }} />
              </div>
            </div>
          );
        })}
      </section>
      <section className="panel">
        <p className="kicker">תרגילים מרכזיים</p>
        <p className="fine">1RM משוער לפי משקל × (1 + חזרות/30), מהסט האחרון שרשמת.</p>
        {plan.mains.map((lift) => {
          const cells = plan.weeksMeta.map((item) => {
            const entry = logs.get(logKey(item.n, lift.day, lift.slot));
            const slot = plan.days[lift.day - 1].exercises[lift.slot].weeks[item.n - 1];
            const estimate =
              entry?.actualKg != null && entry.reps != null ? epley(entry.actualKg, entry.reps) : null;
            return { week: item.n, entry, slot, estimate };
          });
          const estimates = cells.map((cell) => cell.estimate).filter((value): value is number => value != null);
          const best = estimates.length ? Math.max(...estimates) : null;
          const last = [...cells].reverse().find((cell) => cell.estimate != null) ?? null;
          const current = cells[week - 1];
          const actual = current?.entry?.actualKg;
          return (
            <article key={lift.name} className="lift">
              <header>
                <h3>{lift.name}</h3>
                <p>
                  נקודת פתיחה {lift.startLabel}
                  {lift.startE1rm != null ? ` · e1RM ${formatKg(lift.startE1rm)}` : ""}
                </p>
              </header>
              <div className="cells">
                {cells.map((cell) => (
                  <button
                    key={cell.week}
                    type="button"
                    data-hit={cell.entry?.hit ?? "empty"}
                    onClick={() => {
                      setWeek(cell.week);
                      onOpen(lift.day);
                    }}
                    aria-label={`${lift.name} שבוע ${cell.week}`}
                  >
                    {cell.week}
                  </button>
                ))}
              </div>
              <p className="fine">
                יעד השבוע {pretty(current?.slot.weight ?? "")}
                {actual != null
                  ? ` · בוצע ${formatKg(actual)}×${current?.entry?.reps ?? "—"}`
                  : " · אין ביצוע"}
                {last?.estimate != null ? ` · אחרון ${formatKg(last.estimate)}` : ""}
                {best != null ? ` · שיא ${formatKg(best)}` : ""}
              </p>
            </article>
          );
        })}
      </section>
      <button type="button" className="primary copy" onClick={() => void copyWeek()}>
        {copied ? "הועתק" : `העתקת שבוע ${week}`}
      </button>
    </div>
  );
}
