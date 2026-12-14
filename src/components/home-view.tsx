"use client";

import { useEffect, useState } from "react";
import {
  dayName,
  dayPlan,
  hitsFilled,
  isBoxingDay,
  jerusalemWeekday,
  plan,
  scheduledDay,
  weightOf,
} from "@/lib/training";
import { useStore } from "./store";
import { SyncPanel } from "./sync-panel";
import { WeekBar } from "./week-bar";

export function HomeView({ onOpen }: { onOpen: (day: number) => void }) {
  const { week, logs, weights, ready, status, sync } = useStore();
  const [weekday, setWeekday] = useState<number | null>(null);
  const [install, setInstall] = useState(false);

  useEffect(() => {
    const tick = () => setWeekday(jerusalemWeekday());
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    if (standalone || localStorage.getItem("training-log-install") === "hide") return;
    if (window.matchMedia("(pointer: coarse)").matches) setInstall(true);
  }, []);

  const scheduled = weekday == null ? null : scheduledDay(weekday);
  const openDays = [1, 2, 3].filter((day) => hitsFilled(logs, week, day) < 6);
  const cta = scheduled != null && openDays.includes(scheduled) ? scheduled : openDays[0] ?? null;
  const friday = weightOf(weights, week, "friday");
  const sunday = weightOf(weights, week, "sunday");

  return (
    <div className="screen">
      <header className="top">
        <div className="brand">
          <span className="mark" aria-hidden="true" />
          <div>
            <h1>אימון</h1>
            <p>{plan.title} · 12 שבועות</p>
          </div>
        </div>
        <p className="save-state" aria-live="polite">
          {status}
        </p>
      </header>
      {(sync === "local" || sync === "denied") && <SyncPanel compact />}
      <WeekBar />
      {install && (
        <div className="install">
          <p>באייפון: שתף, ואז הוסף למסך הבית. נפתח במסך מלא, בלי סרגל הדפדפן.</p>
          <button
            type="button"
            onClick={() => {
              localStorage.setItem("training-log-install", "hide");
              setInstall(false);
            }}
          >
            הבנתי
          </button>
        </div>
      )}
      {weekday != null && isBoxingDay(weekday) && (
        <section className="note-card">
          <p className="kicker">היום יום {dayName(weekday)}</p>
          <h2>אגרוף או תאילנדי</h2>
          <p>אחרי אימון כוח קשה — ספארינג קל או טכניקה. B או גוף מלא לא ביום שלפני ספארינג קשה.</p>
        </section>
      )}
      {weekday === 6 && (
        <section className="note-card">
          <p className="kicker">היום שבת</p>
          <h2>מנוחה</h2>
          <p>אם פספסת אימון השבוע, אפשר להשלים אותו מכאן.</p>
        </section>
      )}
      {cta != null && (
        <button type="button" className="hero-card" onClick={() => onOpen(cta)}>
          <span className="kicker">
            {scheduled === cta ? `היום יום ${dayName(weekday ?? 0)}` : "נשאר להשלים"}
          </span>
          <strong>
            {dayPlan(cta).code} · {dayPlan(cta).focus}
          </strong>
          <span className="hero-meta">
            {hitsFilled(logs, week, cta)}/6 מולאו · {dayPlan(cta).when}
          </span>
          <span className="go">לאימון</span>
        </button>
      )}
      {cta == null && ready && (
        <section className="note-card done-card">
          <p className="kicker">שבוע {week}</p>
          <h2>שלושת האימונים מלאים</h2>
          <p>כן ולא רשומים על כל תרגיל. אפשר לעבור לשבוע הבא למעלה.</p>
        </section>
      )}
      <div className="day-list">
        {plan.days.map((day) => {
          const filled = hitsFilled(logs, week, day.id);
          return (
            <button key={day.id} type="button" className="day-row" onClick={() => onOpen(day.id)}>
              <span className="day-code">{day.code}</span>
              <span className="day-copy">
                <strong>{day.focus}</strong>
                <small>
                  {day.when}
                  {scheduled === day.id ? " · היום" : ""}
                </small>
              </span>
              <span className="day-count" dir="ltr">
                {filled}/6
              </span>
            </button>
          );
        })}
      </div>
      <section className="weight-strip">
        <div>
          <p className="kicker">שקילה השבוע</p>
          <p className="weight-line">
            <span>
              שישי <b dir="ltr">{friday ? friday.kg : "—"}</b>
            </span>
            <span>
              ראשון <b dir="ltr">{sunday ? sunday.kg : "—"}</b>
            </span>
          </p>
        </div>
        <p className="fine">פתיחה {plan.startKg} ק״ג. המילוי המלא נמצא במעקב.</p>
      </section>
    </div>
  );
}
