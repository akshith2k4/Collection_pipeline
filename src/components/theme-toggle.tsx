"use client";

import { Moon, Sun } from "@phosphor-icons/react";

const THEME_KEY = "call-archive-theme";

export function ThemeToggle() {
  function toggleTheme() {
    const root = document.documentElement;
    const next = root.dataset.theme === "dark" ? "light" : "dark";

    root.dataset.theme = next;

    try {
      localStorage.setItem(THEME_KEY, next);
    } catch {
      return;
    }
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle light or dark theme"
      title="Toggle light or dark theme"
      className="grid size-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-ink-soft transition hover:border-line-strong hover:bg-raised hover:text-ink"
    >
      <Sun
        size={18}
        weight="regular"
        aria-hidden="true"
        className="hidden dark:block"
      />
      <Moon
        size={18}
        weight="regular"
        aria-hidden="true"
        className="block dark:hidden"
      />
    </button>
  );
}
