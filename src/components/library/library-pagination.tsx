import { CaretDown, CaretLeft, CaretRight } from "@phosphor-icons/react";

import { formatNumber } from "@/lib/format";
import {
  PAGE_SIZE_OPTIONS,
  type PageSize,
} from "@/lib/library/pagination";

interface LibraryPaginationProps {
  currentPage: number;
  totalPages: number;
  pageSize: PageSize;
  startIndex: number;
  endIndex: number;
  totalItems: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: PageSize) => void;
}

export function LibraryPagination({
  currentPage,
  totalPages,
  pageSize,
  startIndex,
  endIndex,
  totalItems,
  onPageChange,
  onPageSizeChange,
}: LibraryPaginationProps) {
  return (
    <div className="flex flex-col gap-3 border-t border-line px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <p className="min-w-0 truncate text-xs text-muted">
          Showing{" "}
          <span className="font-medium tabular-nums text-ink-soft">
            {startIndex}–{endIndex}
          </span>{" "}
          of{" "}
          <span className="font-medium tabular-nums text-ink-soft">
            {formatNumber(totalItems)}
          </span>
        </p>

        <label className="flex shrink-0 items-center gap-1.5 text-xs text-muted">
          <span>Per page</span>
          <span className="relative">
            <select
              value={pageSize}
              onChange={(event) =>
                onPageSizeChange(Number(event.target.value) as PageSize)
              }
              aria-label="Recordings per page"
              className="h-8 appearance-none rounded-lg border border-line bg-bg pl-2.5 pr-7 text-xs font-medium text-ink-soft transition hover:border-line-strong focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
            >
              {PAGE_SIZE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            <CaretDown
              size={11}
              weight="bold"
              aria-hidden="true"
              className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-muted"
            />
          </span>
        </label>
      </div>

      {totalPages > 1 ? (
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
            aria-label="Previous page"
            className="grid size-8 place-items-center rounded-lg border border-line bg-bg text-ink-soft transition hover:border-line-strong hover:bg-raised disabled:cursor-not-allowed disabled:opacity-35"
          >
            <CaretLeft size={14} weight="bold" aria-hidden="true" />
          </button>
          <span
            aria-live="polite"
            className="min-w-[5.25rem] text-center font-mono text-[11px] tabular-nums text-muted"
          >
            Page {currentPage} of {totalPages}
          </span>
          <button
            type="button"
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage >= totalPages}
            aria-label="Next page"
            className="grid size-8 place-items-center rounded-lg border border-line bg-bg text-ink-soft transition hover:border-line-strong hover:bg-raised disabled:cursor-not-allowed disabled:opacity-35"
          >
            <CaretRight size={14} weight="bold" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
