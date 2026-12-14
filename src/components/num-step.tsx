"use client";

import { useEffect, useState } from "react";
import { formatKg, snap } from "@/lib/training";

export function NumStep({
  label,
  value,
  step,
  seed,
  suffix,
  onChange,
}: {
  label: string;
  value: number | null;
  step: number;
  seed: number | null;
  suffix: string;
  onChange: (value: number | null) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const jump = step > 0 ? step : 1;

  useEffect(() => {
    if (!editing) setText(value == null ? "" : formatKg(value));
  }, [value, editing]);

  function commit(raw: string) {
    const cleaned = raw.replace(",", ".").trim();
    setEditing(false);
    if (cleaned === "") {
      onChange(null);
      return;
    }
    const n = Number(cleaned);
    if (!Number.isFinite(n) || n < 0 || n > 500) return;
    onChange(Math.round(n * 100) / 100);
  }

  function bump(dir: 1 | -1) {
    if (value == null) {
      if (dir < 0) return;
      onChange(seed ?? jump);
      return;
    }
    const next = snap(value + dir * jump, jump);
    onChange(next <= 0 && dir < 0 ? 0 : next);
  }

  return (
    <div className="step">
      <span className="step-label">{label}</span>
      <div className="step-row">
        <button type="button" className="step-btn" onClick={() => bump(-1)} aria-label={`פחות ${label}`}>
          −
        </button>
        {editing ? (
          <input
            className="step-input"
            dir="ltr"
            inputMode="decimal"
            autoFocus
            value={text}
            aria-label={label}
            onChange={(event) => setText(event.target.value)}
            onBlur={(event) => commit(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") commit((event.target as HTMLInputElement).value);
            }}
          />
        ) : (
          <button type="button" className="step-value" dir="ltr" onClick={() => setEditing(true)}>
            {value == null ? "—" : formatKg(value)}
            <small>{suffix}</small>
          </button>
        )}
        <button type="button" className="step-btn" onClick={() => bump(1)} aria-label={`יותר ${label}`}>
          +
        </button>
      </div>
    </div>
  );
}
