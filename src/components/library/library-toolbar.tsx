import {
  ArrowsDownUp,
  CaretDown,
  MagnifyingGlass,
  X,
} from "@phosphor-icons/react";
import type { RefObject } from "react";

import {
  ALL_COLLECTORS,
  SORT_OPTIONS,
  UNASSIGNED_COLLECTOR,
  type CollectorOptions,
  type SortKey,
} from "@/lib/library/filters";

interface LibraryToolbarProps {
  searchRef: RefObject<HTMLInputElement | null>;
  query: string;
  sort: SortKey;
  collectorFilter: string;
  collectorOptions: CollectorOptions;
  fromDate: string;
  toDate: string;
  resultLabel: string;
  hasActiveFilters: boolean;
  onQueryChange: (value: string) => void;
  onSortChange: (value: SortKey) => void;
  onCollectorFilterChange: (value: string) => void;
  onFromDateChange: (value: string) => void;
  onToDateChange: (value: string) => void;
  onClearFilters: () => void;
}

export function LibraryToolbar({
  searchRef,
  query,
  sort,
  collectorFilter,
  collectorOptions,
  fromDate,
  toDate,
  resultLabel,
  hasActiveFilters,
  onQueryChange,
  onSortChange,
  onCollectorFilterChange,
  onFromDateChange,
  onToDateChange,
  onClearFilters,
}: LibraryToolbarProps) {
  return (
    <div className="border-b border-line p-4 sm:p-5">
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <MagnifyingGlass
            size={17}
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint"
          />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                if (query) {
                  onQueryChange("");
                } else {
                  event.currentTarget.blur();
                }
              }
            }}
            placeholder="Search by user, name, or number..."
            aria-label="Search recordings"
            autoComplete="off"
            spellCheck={false}
            className="search-input h-11 w-full rounded-xl border border-line bg-bg pl-10 pr-11 text-sm text-ink placeholder:text-faint transition focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                onQueryChange("");
                searchRef.current?.focus();
              }}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-muted-surface hover:text-ink"
            >
              <X size={14} weight="bold" aria-hidden="true" />
            </button>
          ) : (
            <kbd
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded-md border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-faint sm:block"
            >
              /
            </kbd>
          )}
        </div>

        <div className="relative lg:w-[12.5rem] lg:shrink-0">
          <ArrowsDownUp
            size={15}
            weight="bold"
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
          />
          <label htmlFor="file-sort" className="sr-only">
            Sort recordings
          </label>
          <select
            id="file-sort"
            value={sort}
            onChange={(event) => onSortChange(event.target.value as SortKey)}
            className="h-11 w-full appearance-none rounded-xl border border-line bg-bg pl-9 pr-9 text-[13px] font-medium text-ink-soft transition hover:border-line-strong focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <CaretDown
            size={13}
            weight="bold"
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
          />
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-end">
        <div className="relative min-w-0 sm:w-[13rem]">
          <label htmlFor="collector-filter" className="sr-only">
            Filter by user
          </label>
          <select
            id="collector-filter"
            value={collectorFilter}
            onChange={(event) => onCollectorFilterChange(event.target.value)}
            className="h-10 w-full appearance-none rounded-xl border border-line bg-bg pl-3 pr-8 text-xs font-medium text-ink-soft transition hover:border-line-strong focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
          >
            <option value={ALL_COLLECTORS}>All users</option>
            {collectorOptions.names.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
            {collectorOptions.hasUnassigned ? (
              <option value={UNASSIGNED_COLLECTOR}>Unassigned</option>
            ) : null}
          </select>
          <CaretDown
            size={12}
            weight="bold"
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor="from-date"
            className="flex items-center gap-1.5 text-xs text-muted"
          >
            <span>From</span>
            <input
              id="from-date"
              type="date"
              value={fromDate}
              max={toDate || undefined}
              onChange={(event) => onFromDateChange(event.target.value)}
              className="h-10 rounded-xl border border-line bg-bg px-2.5 text-xs text-ink-soft transition hover:border-line-strong focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
            />
          </label>
          <label
            htmlFor="to-date"
            className="flex items-center gap-1.5 text-xs text-muted"
          >
            <span>To</span>
            <input
              id="to-date"
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(event) => onToDateChange(event.target.value)}
              className="h-10 rounded-xl border border-line bg-bg px-2.5 text-xs text-ink-soft transition hover:border-line-strong focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
            />
          </label>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <p aria-live="polite" className="min-w-0 truncate text-xs text-muted">
          {resultLabel}
        </p>

        {hasActiveFilters ? (
          <button
            type="button"
            onClick={onClearFilters}
            className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-accent transition-colors hover:text-accent-hover"
          >
            <X size={12} weight="bold" aria-hidden="true" />
            Clear filters
          </button>
        ) : null}
      </div>
    </div>
  );
}
