"use client";

import { useState } from "react";
import { GuideView } from "./guide-view";
import { HomeView } from "./home-view";
import { SessionView } from "./session-view";
import { StoreProvider } from "./store";
import { TrackView } from "./track-view";

type Tab = "home" | "track" | "guide";

function Shell() {
  const [tab, setTab] = useState<Tab>("home");
  const [session, setSession] = useState<number | null>(null);

  return (
    <div className="app">
      {session != null ? (
        <SessionView day={session} onBack={() => setSession(null)} />
      ) : (
        <>
          {tab === "home" && <HomeView onOpen={(day) => setSession(day)} />}
          {tab === "track" && <TrackView onOpen={(day) => setSession(day)} />}
          {tab === "guide" && <GuideView />}
          <nav className="nav">
            {(
              [
                ["home", "אימון"],
                ["track", "מעקב"],
                ["guide", "מדריך"],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" data-on={tab === id} onClick={() => setTab(id)}>
                {label}
              </button>
            ))}
          </nav>
        </>
      )}
    </div>
  );
}

export function PhoneApp() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}
