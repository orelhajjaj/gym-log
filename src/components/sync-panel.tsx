"use client";

import { useState } from "react";
import { useStore } from "./store";

function clock(ms: number) {
  return new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit" }).format(ms);
}

export function SyncPanel({ compact = false }: { compact?: boolean }) {
  const { sync, syncedAt, logUrl, connect, disconnect, syncNow } = useStore();
  const [code, setCode] = useState("");
  const connected = sync !== "local" && sync !== "denied";

  if (connected) {
    return (
      <section className="sync-card" data-state={sync}>
        <div>
          <p className="kicker">סנכרון</p>
          <p>
            {sync === "syncing"
              ? "מסנכרן…"
              : sync === "offline"
                ? "אין רשת. נשמר בטלפון ויישלח כשתחזור רשת."
                : `מסונכרן ליומן${syncedAt ? ` · ${clock(syncedAt)}` : ""}`}
          </p>
          {logUrl && (
            <a href={logUrl} target="_blank" rel="noreferrer">
              פתיחת היומן
            </a>
          )}
        </div>
        <div className="sync-actions">
          <button type="button" onClick={syncNow}>
            סנכרן
          </button>
          {!compact && (
            <button type="button" className="ghost" onClick={disconnect}>
              ניתוק
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="sync-card" data-state={sync}>
      <p className="kicker">{sync === "denied" ? "הסנכרון נותק" : "שמור רק בטלפון הזה"}</p>
      <p>הדבק את קוד הסנכרון פעם אחת, וכל מה שתמלא יישמר אוטומטית ביומן שלך.</p>
      <form
        className="sync-form"
        onSubmit={(event) => {
          event.preventDefault();
          connect(code);
          setCode("");
        }}
      >
        <input
          dir="ltr"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          placeholder="קוד סנכרון"
          aria-label="קוד סנכרון"
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
        <button type="submit" disabled={!code.trim()}>
          חיבור
        </button>
      </form>
    </section>
  );
}
