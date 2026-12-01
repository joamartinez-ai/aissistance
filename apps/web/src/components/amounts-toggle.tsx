"use client";

import { m } from "@/i18n";
import { useEffect, useState } from "react";

const KEY = "aiss:hide-amounts";

/** Switch that hides every amount (elements with class "amt") on the page; remembered per browser. */
export function AmountsToggle() {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    try {
      setHidden(localStorage.getItem(KEY) === "1");
    } catch {
      // Storage can be blocked; the toggle still works for this visit.
    }
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("hide-amounts", hidden);
    return () => document.documentElement.classList.remove("hide-amounts");
  }, [hidden]);
  return (
    <div className="flex items-center gap-2 text-sm text-muted">
      <button
        type="button"
        role="switch"
        aria-checked={hidden}
        aria-labelledby="hide-amounts-label"
        onClick={() => {
          const next = !hidden;
          setHidden(next);
          try {
            localStorage.setItem(KEY, next ? "1" : "0");
          } catch {
            // Ignore: the setting just won't be remembered.
          }
        }}
        className={`relative h-6 w-11 rounded-full transition ${hidden ? "bg-accent" : "bg-line"}`}
      >
        <span
          className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-surface shadow transition ${hidden ? "translate-x-5" : ""}`}
        />
      </button>
      <span id="hide-amounts-label">{m.finance.hideAmounts}</span>
    </div>
  );
}
