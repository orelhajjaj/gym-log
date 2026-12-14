"use client";

import { GUIDE, plan } from "@/lib/training";

export function GuideView() {
  return (
    <div className="screen">
      <header className="top">
        <div>
          <h1>מדריך</h1>
          <p>
            {plan.athlete} · {plan.age} · {plan.heightCm} ס״מ · פתיחה {plan.startKg} ק״ג
          </p>
        </div>
      </header>
      <p className="lead">מוט וראק, דאמבלים, ספסל שטוח, טבעות. בלי מכונות ובלי כבלים.</p>
      {GUIDE.map((section) => (
        <section key={section.title} className="guide">
          <h2>{section.title}</h2>
          {section.body.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </section>
      ))}
    </div>
  );
}
