"use client";

import { useEffect, type RefObject } from "react";

export function useLibraryShortcuts(
  searchRef: RefObject<HTMLInputElement | null>,
  selectedKey: string | null,
  setSelectedKey: (key: string | null) => void,
) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.key !== "/" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        !searchRef.current
      ) {
        return;
      }

      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      ) {
        return;
      }

      if (selectedKey && window.matchMedia("(max-width: 1535px)").matches) {
        return;
      }

      event.preventDefault();
      searchRef.current.focus();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [searchRef, selectedKey]);

  useEffect(() => {
    if (!selectedKey) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.key === "Escape" &&
        window.matchMedia("(max-width: 1535px)").matches
      ) {
        setSelectedKey(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedKey, setSelectedKey]);
}
