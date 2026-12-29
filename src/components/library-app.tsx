"use client";

import { useRef } from "react";

import { FileInspector } from "@/components/file-inspector";
import { EmptyLibrary } from "@/components/library/empty-library";
import { ErrorPanel } from "@/components/library/error-panel";
import { FileRow } from "@/components/library/file-row";
import { LibraryFooter } from "@/components/library/library-footer";
import { LibraryPagination } from "@/components/library/library-pagination";
import { LibrarySkeleton } from "@/components/library/library-skeleton";
import { LibraryStats } from "@/components/library/library-stats";
import { LibraryToolbar } from "@/components/library/library-toolbar";
import { MobileHeader } from "@/components/library/mobile-header";
import { NoMatches } from "@/components/library/no-matches";
import { PageHeader } from "@/components/library/page-header";
import { Sidebar } from "@/components/library/sidebar";
import { formatNumber, pluralize } from "@/lib/format";
import { useLibraryData } from "@/lib/library/use-library-data";
import { useLibraryFilters } from "@/lib/library/use-library-filters";
import { useLibraryShortcuts } from "@/lib/library/use-library-shortcuts";

export function LibraryApp() {
  const {
    status,
    files,
    transcriptions,
    storage,
    fetchedAt,
    error,
    refreshing,
    refresh,
    setTranscription,
  } = useLibraryData();
  const filters = useLibraryFilters(files);
  const searchRef = useRef<HTMLInputElement>(null);

  useLibraryShortcuts(searchRef, filters.selectedKey, filters.setSelectedKey);

  const selectedFile = filters.selectedKey
    ? (files.find((file) => file.key === filters.selectedKey) ?? null)
    : null;
  const hasInspector = Boolean(status === "ready" && storage && selectedFile);
  const isBusy = refreshing || status === "loading";

  const resultLabel =
    filters.filteredFiles.length === files.length
      ? pluralize(files.length, "recording")
      : `${formatNumber(filters.filteredFiles.length)} of ${pluralize(files.length, "recording")}`;

  const layoutColumns = hasInspector
    ? "lg:grid-cols-[17rem_minmax(0,1fr)] 2xl:grid-cols-[17.5rem_minmax(0,1fr)_26.5rem]"
    : "lg:grid-cols-[17rem_minmax(0,1fr)] 2xl:grid-cols-[17.5rem_minmax(0,1fr)]";

  const { pageFiles, currentPage, totalPages, startIndex, endIndex } =
    filters.pagination;

  return (
    <div className={`min-h-dvh lg:grid ${layoutColumns}`}>
      <Sidebar
        storage={storage}
        total={files.length}
        loading={status === "loading"}
      />

      <div className="min-w-0">
        <MobileHeader />

        <main className="mx-auto w-full max-w-[78rem] px-4 pb-20 sm:px-6 lg:px-8 lg:pb-16 xl:px-10">
          <PageHeader busy={isBusy} onRefresh={refresh} />

          {status === "loading" ? <LibrarySkeleton /> : null}

          {status === "error" && error ? (
            <ErrorPanel
              error={error}
              onRetry={refresh}
              retrying={refreshing}
            />
          ) : null}

          {status === "ready" && storage ? (
            <>
              <LibraryStats files={files} />

              {files.length === 0 ? (
                <EmptyLibrary
                  storage={storage}
                  onRefresh={refresh}
                  refreshing={refreshing}
                />
              ) : (
                <section
                  aria-label="Stored recordings"
                  className="mt-6 overflow-hidden rounded-3xl border border-line bg-surface"
                >
                  <LibraryToolbar
                    searchRef={searchRef}
                    query={filters.query}
                    sort={filters.sort}
                    collectorFilter={filters.collectorFilter}
                    collectorOptions={filters.collectorOptions}
                    fromDate={filters.fromDate}
                    toDate={filters.toDate}
                    resultLabel={resultLabel}
                    hasActiveFilters={filters.hasActiveFilters}
                    onQueryChange={filters.changeQuery}
                    onSortChange={filters.changeSort}
                    onCollectorFilterChange={filters.changeCollectorFilter}
                    onFromDateChange={filters.changeFromDate}
                    onToDateChange={filters.changeToDate}
                    onClearFilters={filters.clearFilters}
                  />

                  {filters.sortedFiles.length === 0 ? (
                    <NoMatches onClear={filters.clearFilters} />
                  ) : (
                    <>
                      <ul className="divide-y divide-line">
                        {pageFiles.map((file, index) => (
                          <FileRow
                            key={file.key}
                            file={file}
                            index={index}
                            selected={filters.selectedKey === file.key}
                            transcription={transcriptions[file.key]}
                            onSelect={filters.setSelectedKey}
                          />
                        ))}
                      </ul>

                      <LibraryPagination
                        currentPage={currentPage}
                        totalPages={totalPages}
                        pageSize={filters.pageSize}
                        startIndex={startIndex}
                        endIndex={endIndex}
                        totalItems={filters.sortedFiles.length}
                        onPageChange={filters.setPage}
                        onPageSizeChange={filters.changePageSize}
                      />
                    </>
                  )}
                </section>
              )}

              {fetchedAt ? <LibraryFooter fetchedAt={fetchedAt} /> : null}
            </>
          ) : null}
        </main>
      </div>

      {status === "ready" && selectedFile && storage ? (
        <FileInspector
          key={selectedFile.key}
          file={selectedFile}
          storage={storage}
          transcription={transcriptions[selectedFile.key] ?? null}
          onTranscriptionChange={setTranscription}
          onClose={() => filters.setSelectedKey(null)}
        />
      ) : null}
    </div>
  );
}
