import raw from "@/data/plan.json";

export type WeekKind = "build" | "peak" | "deload" | "strength" | "intensity" | "test";

export type SlotPlan = {
  sets: number;
  reps: string;
  rest: number;
  weight: string;
  targetReps: number;
  jump: number;
  base: number;
  coeff: number;
  prefix: string | null;
  bodyweight: boolean;
};

export type SwapOpt = {
  name: string;
  perHand: boolean;
  jump: number;
  base: number;
  bodyweight: boolean;
};

export type ExercisePlan = {
  muscle: string;
  name: string;
  cue: string;
  perHand: boolean;
  superset: "A1" | "A2" | null;
  weeks: SlotPlan[];
};

export type DayPlan = {
  id: number;
  code: string;
  weekday: string;
  when: string;
  focus: string;
  exercises: ExercisePlan[];
};

export type WeekMeta = { n: number; block: string; name: string; kind: WeekKind };

export type MainLift = {
  name: string;
  day: number;
  slot: number;
  startE1rm: number | null;
  startLabel: string;
};

export type Plan = {
  athlete: string;
  title: string;
  weeksMeta: WeekMeta[];
  days: DayPlan[];
  swaps: Record<string, SwapOpt[]>;
  mains: MainLift[];
  startKg: number;
  heightCm: number;
  age: number;
};

export const plan = raw as Plan;

export type Hit = "yes" | "no" | null;

export type Log = {
  week: number;
  day: number;
  slot: number;
  exerciseName: string;
  hit: Hit;
  actualKg: number | null;
  reps: number | null;
  setsDone: number;
  note: string;
};

export type WeighIn = { week: number; which: "friday" | "sunday"; kg: number };

export const MUSCLES = ["חזה", "כתפיים", "גב", "רגליים", "ישבן וירך אחורית", "יד קדמית", "יד אחורית"];

const HINT_WEEKS = new Set([2, 3, 6, 7, 10, 11]);

export function logKey(week: number, day: number, slot: number) {
  return `${week}-${day}-${slot}`;
}

export function checkKey(week: number, day: number) {
  return `${week}-${day}`;
}

export function pretty(value: string) {
  return value.replace(/\s*-\s*/g, "–");
}

export function formatKg(n: number) {
  const rounded = Math.round(n * 100) / 100;
  if (Number.isInteger(rounded)) return String(rounded);
  return String(rounded);
}

export function snap(n: number, jump: number) {
  if (jump <= 0) return Math.round(n * 100) / 100;
  const snapped = Math.round(n / jump) * jump;
  return Math.max(0, Math.round(snapped * 100) / 100);
}

export function rangeEnds(weight: string): { low: number; high: number } | null {
  if (weight.includes("משקל")) return null;
  const parts = weight.split("-").map((part) => Number(part.trim()));
  if (parts.some((part) => !Number.isFinite(part))) return null;
  if (parts.length >= 2) return { low: parts[0], high: parts[parts.length - 1] };
  if (parts.length === 1) return { low: parts[0], high: parts[0] };
  return null;
}

export function repLow(reps: string): number | null {
  const match = reps.match(/(\d+)/);
  return match ? Number(match[1]) : null;
}

export function repCeiling(reps: string, targetReps: number): number | null {
  if (targetReps === 99) return null;
  const parts = reps.split("-").map((part) => Number(part.trim()));
  if (parts.length >= 2 && parts.every((part) => Number.isFinite(part))) return parts[parts.length - 1];
  if (targetReps > 0 && targetReps < 90) return targetReps;
  return null;
}

export function unitLabel(bodyweight: boolean, perHand: boolean) {
  if (bodyweight) return "משקל גוף";
  return perHand ? "ק״ג ליד" : "ק״ג";
}

export function restClock(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remain = seconds % 60;
  return `${minutes}:${String(remain).padStart(2, "0")}`;
}

export function epley(kg: number, reps: number) {
  if (kg <= 0 || reps <= 0) return null;
  return Math.round(kg * (1 + reps / 30) * 10) / 10;
}

export function jerusalemWeekday(date = new Date()) {
  const name = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jerusalem",
    weekday: "short",
  }).format(date);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(name);
}

export function dayName(weekday: number) {
  return ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"][weekday] ?? "";
}

export function scheduledDay(weekday: number): number | null {
  if (weekday === 0) return 1;
  if (weekday === 2) return 2;
  if (weekday === 4) return 3;
  return null;
}

export function isBoxingDay(weekday: number) {
  return weekday === 1 || weekday === 3 || weekday === 5;
}

export function weekMeta(week: number) {
  return plan.weeksMeta[week - 1];
}

export function dayPlan(day: number) {
  return plan.days[day - 1];
}

export function findSwap(muscle: string, name: string, original: string) {
  if (name === original) return null;
  return (plan.swaps[muscle] ?? []).find((option) => option.name === name) ?? null;
}

export type TargetView = {
  hero: string;
  word: boolean;
  unit: string;
  jump: number;
  perHand: boolean;
  bodyweight: boolean;
  swapped: boolean;
  seed: number | null;
};

export function targetView(exercise: ExercisePlan, slot: SlotPlan, name: string): TargetView {
  if (name === exercise.name) {
    const ends = rangeEnds(slot.weight);
    return {
      hero: slot.bodyweight ? "משקל גוף" : pretty(slot.weight),
      word: slot.bodyweight,
      unit: unitLabel(slot.bodyweight, exercise.perHand),
      jump: slot.jump,
      perHand: exercise.perHand,
      bodyweight: slot.bodyweight,
      swapped: false,
      seed: ends?.low ?? null,
    };
  }
  const swap = findSwap(exercise.muscle, name, exercise.name);
  if (!swap) {
    return {
      hero: "—",
      word: false,
      unit: "ק״ג",
      jump: 1,
      perHand: false,
      bodyweight: false,
      swapped: true,
      seed: null,
    };
  }
  if (swap.bodyweight) {
    return {
      hero: "משקל גוף",
      word: true,
      unit: "משקל גוף",
      jump: 1,
      perHand: false,
      bodyweight: true,
      swapped: true,
      seed: null,
    };
  }
  return {
    hero: formatKg(swap.base),
    word: false,
    unit: unitLabel(false, swap.perHand),
    jump: swap.jump || 1,
    perHand: swap.perHand,
    bodyweight: false,
    swapped: true,
    seed: swap.base,
  };
}

export function banner(slot: SlotPlan, kind: WeekKind) {
  if (kind === "test" && slot.prefix?.startsWith("מבחן")) {
    return "הסט האחרון הוא AMRAP מבוקר. רושמים את החזרות של הסט הזה.";
  }
  if (slot.prefix?.includes("80%")) return "דילואד: 80% עומס, עוצרים 3–4 חזרות לפני כשל.";
  if (slot.prefix?.startsWith("דילואד")) return "דילואד: 2 סטים, עוצרים 3–4 חזרות לפני כשל.";
  if (slot.prefix?.startsWith("שבוע שיא")) return "שבוע שיא: פחות סטים בעזר, כדי להישאר בשעה.";
  return null;
}

export function progressionHint(
  week: number,
  prevSlot: SlotPlan,
  prev: Log | undefined,
  jump: number,
  bodyweight: boolean,
  perHand: boolean,
) {
  if (!HINT_WEEKS.has(week) || !prev || prev.hit == null) return null;
  if (!bodyweight && prev.actualKg == null) return null;
  const ceiling = repCeiling(prevSlot.reps, prevSlot.targetReps);
  if (bodyweight || jump === 0) {
    if (prev.hit === "yes" && ceiling != null && prev.reps != null && prev.reps >= ceiling) {
      return "הגעת לראש הטווח במשקל גוף. אפשר להוסיף משקל קטן.";
    }
    return "לפי הביצוע: נשארים על משקל גוף.";
  }
  let delta: -1 | 0 | 1 = 0;
  if (prev.hit === "no") delta = -1;
  else if (ceiling != null && prev.reps != null && prev.reps >= ceiling) delta = 1;
  const kg = snap((prev.actualKg ?? 0) + delta * jump, jump);
  const unit = unitLabel(false, perHand);
  if (delta === 1) return `לפי הביצוע: קפיצה למעלה, ${formatKg(kg)} ${unit}`;
  if (delta === -1) return `לפי הביצוע: קפיצה למטה, ${formatKg(kg)} ${unit}`;
  return `לפי הביצוע: להישאר על ${formatKg(kg)} ${unit}`;
}

export function doneSets(log: Log | undefined, prescribed: number) {
  if (!log) return 0;
  if (log.setsDone > 0) return log.setsDone;
  if (log.hit || log.actualKg != null || log.reps != null) return prescribed;
  return 0;
}

export function hitsFilled(logs: Map<string, Log>, week: number, day: number) {
  let n = 0;
  for (let slot = 0; slot < 6; slot++) {
    if (logs.get(logKey(week, day, slot))?.hit) n += 1;
  }
  return n;
}

export function plannedVolume(week: number) {
  const totals: Record<string, number> = {};
  for (const day of plan.days) {
    day.exercises.forEach((exercise, index) => {
      const sets = exercise.weeks[week - 1]?.sets ?? 0;
      totals[exercise.muscle] = (totals[exercise.muscle] ?? 0) + sets;
      void index;
    });
  }
  return totals;
}

export function doneVolume(logs: Map<string, Log>, week: number) {
  const totals: Record<string, number> = {};
  for (const day of plan.days) {
    day.exercises.forEach((exercise, slot) => {
      const prescribed = exercise.weeks[week - 1]?.sets ?? 0;
      const sets = doneSets(logs.get(logKey(week, day.id, slot)), prescribed);
      totals[exercise.muscle] = (totals[exercise.muscle] ?? 0) + sets;
    });
  }
  return totals;
}

export function weightOf(weights: WeighIn[], week: number, which: "friday" | "sunday") {
  return weights.find((row) => row.week === week && row.which === which) ?? null;
}

export function latestWeigh(weights: WeighIn[]) {
  const ordered = [...weights].sort((a, b) => a.week - b.week || (a.which === "friday" ? -1 : 1));
  return ordered[ordered.length - 1] ?? null;
}

export function weekSummary(logs: Map<string, Log>, week: number) {
  const lines = [`שבוע ${week} · ${weekMeta(week).block} · ${weekMeta(week).name}`];
  for (const day of plan.days) {
    lines.push("");
    lines.push(`${day.code} · ${day.focus}`);
    day.exercises.forEach((exercise, slot) => {
      const log = logs.get(logKey(week, day.id, slot));
      const name = log?.exerciseName || exercise.name;
      const hit = log?.hit === "yes" ? "כן" : log?.hit === "no" ? "לא" : "—";
      const kg = log?.actualKg != null ? `${formatKg(log.actualKg)} ק״ג` : "—";
      const reps = log?.reps != null ? String(log.reps) : "—";
      lines.push(`${name} — הגעת ${hit} · ${kg} · ${reps} חזרות`);
    });
  }
  return lines.join("\n");
}

export const GUIDE: { title: string; body: string[] }[] = [
  {
    title: "איך השבוע מסודר",
    body: [
      "שלושה אימוני כוח, עד שעה. ראשון A — חזה, כתפיים, יד אחורית. שלישי B — גב, רגליים, יד קדמית. חמישי גוף מלא עם דדליפט.",
      "שני, רביעי ושישי הם לאגרוף או לתאילנדי. B או גוף מלא לא ביום שלפני ספארינג קשה. אחרי אימון כוח קשה — ספארינג קל או טכניקה.",
    ],
  },
  {
    title: "מה ממלאים אחרי כל תרגיל",
    body: [
      "יעד המשקל הוא מה שכתוב בגדול. עושים את הסטים במשקל הזה.",
      "אחר כך שלושה דברים, כמו בגיליון: הגעת ליעד (כן או לא), המשקל שבאמת הרמת, והחזרות בסט האחרון.",
      "הגעת לראש טווח החזרות — בשבוע הבא באותו בלוק המשקל עולה קפיצה אחת. לא הגעת — יורד קפיצה. באמצע — נשאר. דילגת על שבוע — נשאר המשקל האחרון.",
      "דילואד ומבחן לא מזיזים את הקפיצה. שם עובדים לפי היעד של השבוע.",
    ],
  },
  {
    title: "חימום",
    body: [
      "4 דקות אופניים או חתירה, ואז חימום מרפק: אמה על הברך, כף יד כלפי מטה, דוחפים 45 שניות, 3–4 פעמים. כאב עד 3 מתוך 10.",
      "לפני התרגיל הראשי: 50% ל־8, 70% ל־5, 85% ל־2. שני סטים קלים לפני התרגיל השני.",
      "לחוץ בזמן? מורידים את התרגיל האחרון, לא את המנוחה בתרגילים הראשיים.",
    ],
  },
  {
    title: "המרפק",
    body: [
      "רצועות בדדליפט ובחתירת T-bar. לא בודקים אחיזה.",
      "אחיזה ניטרלית איפה שאפשר: מתח על טבעות, חתירה. שורש כף יד ישר, לא מקופל אחורה, ואחיזה לא חונקת.",
      "כאב עד 3 מתוך 10 בזמן הסט, ושחוזר לבסיס עד למחרת — ממשיכים. כאב חד, או שגרוע יותר ביום שאחרי — מורידים משקל או מחליפים תרגיל.",
    ],
  },
  {
    title: "הבלוקים",
    body: [
      "שבועות 1–3 צבירה, 4 דילואד. 5–7 כוח, 8 דילואד. 9–11 עצימות, 12 מבחן.",
      "בשבועות 3, 6 ו־9 הראשי עולה ל־5 סטים והעזר יורד ל־2, כדי להישאר בשעה.",
      "דילואד הוא 80% עומס, 2 סטים, ועוצרים 3–4 חזרות לפני כשל.",
      "בשבוע 12 הסט האחרון בסקוואט, בלחיצת חזה ובדדליפט הוא AMRAP מבוקר — חזרה אחת בערך נשארת במיכל.",
    ],
  },
  {
    title: "מה לא עושים",
    body: [
      "בגלל המרפק ירדו: כפיפת מרפקים במוט ישר, מוט שוכב, JM פרס. לא מחזירים בלי אישור.",
      "ההחלפות באפליקציה הן רק למה שיש בחדר: מוט, דאמבלים, ספסל שטוח, טבעות. בלי מכונות ובלי כבלים.",
      "החלפת תרגיל מתחילה מהבסיס של התרגיל החדש, כמו בגיליון.",
    ],
  },
  {
    title: "התאוששות ושקילה",
    body: [
      "אמבטיית קרח מיד אחרי אימון כוח מחלישה את בניית השריר. קרח ביום מנוחה או קרדיו, או לפחות 4–6 שעות אחרי. סאונה אחרי אימון בסדר.",
      "שוקלים בשישי ובראשון. הפתיחה היא 84 ק״ג. בחיטוב המטרה היא לשמור על המשקלים. ירידה בחזרות בתוך גירעון היא לא כישלון.",
    ],
  },
];
