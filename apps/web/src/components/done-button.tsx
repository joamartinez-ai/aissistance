"use client";

import { useState, useTransition } from "react";

/**
 * A round check button that runs a server action with the given fields, for one-tap "done".
 * It checks itself right away and unchecks if the action fails.
 */
export function CheckButton({
  label,
  action,
  fields,
}: {
  label: string;
  action: (fd: FormData) => Promise<void>;
  fields: Record<string, string>;
}) {
  const [pending, start] = useTransition();
  const [done, setDone] = useState(false);
  const checked = done || pending;
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={checked}
      onClick={() => {
        setDone(true);
        const fd = new FormData();
        for (const [k, v] of Object.entries(fields)) fd.set(k, v);
        start(async () => {
          try {
            await action(fd);
          } catch {
            setDone(false);
          }
        });
      }}
      className="group relative flex size-11 shrink-0 items-center justify-center rounded-full"
    >
      <span
        aria-hidden="true"
        className={`flex size-6 items-center justify-center rounded-full border-2 transition ${
          checked
            ? "border-accent bg-accent text-accent-ink"
            : "border-line text-accent group-hover:border-accent"
        }`}
      >
        <svg
          viewBox="0 0 16 16"
          className={`size-3.5 transition ${checked ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3.5 8.5l3 3 6-7" />
        </svg>
      </span>
    </button>
  );
}
