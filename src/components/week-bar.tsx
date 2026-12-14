"use client";

import { useEffect, useRef } from "react";
import { plan, weekMeta } from "@/lib/training";
import { useStore } from "./store";

export function WeekBar() {
  const { week, setWeek } = useStore();
  const current = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    current.current?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [week]);

  const meta = weekMeta(week);

  return (
    <div className="week-block">
      <div className="weeks" role="tablist" aria-label="שבועות">
        {plan.weeksMeta.map((item) => (
          <button
            key={item.n}
            ref={item.n === week ? current : undefined}
            type="button"
            role="tab"
            aria-selected={item.n === week}
            data-kind={item.kind}
            data-on={item.n === week}
            className="week-chip"
            onClick={() => setWeek(item.n)}
          >
            {item.n}
          </button>
        ))}
      </div>
      <p className="week-caption">
        שבוע {week} · {meta.block} · {meta.name}
      </p>
    </div>
  );
}
