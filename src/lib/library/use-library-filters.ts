"use client";

import { useDeferredValue, useMemo, useState } from "react";

import {
  ALL_COLLECTORS,
  buildCollectorOptions,
  filterFiles,
  hasActiveFilters,
  sortFiles,
  type FilterCriteria,
  type SortKey,
} from "@/lib/library/filters";
import {
  DEFAULT_PAGE_SIZE,
  paginateFiles,
  type PageSize,
} from "@/lib/library/pagination";
import type { StoredFile } from "@/lib/types";

export function useLibraryFilters(files: StoredFile[]) {
  const [query, setQuery] = useState("");
  const [collectorFilter, setCollectorFilter] = useState(ALL_COLLECTORS);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [sort, setSort] = useState<SortKey>("newest");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSize>(DEFAULT_PAGE_SIZE);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const deferredQuery = useDeferredValue(query);

  function changeQuery(next: string) {
    setQuery(next);
    setPage(1);
  }

  function changeSort(next: SortKey) {
    setSort(next);
    setPage(1);
  }

  function changePageSize(next: PageSize) {
    setPageSize(next);
    setPage(1);
  }

  function changeCollectorFilter(next: string) {
    setCollectorFilter(next);
    setPage(1);
  }

  function changeFromDate(next: string) {
    setFromDate(next);
    setPage(1);
  }

  function changeToDate(next: string) {
    setToDate(next);
    setPage(1);
  }

  function clearFilters() {
    setQuery("");
    setCollectorFilter(ALL_COLLECTORS);
    setFromDate("");
    setToDate("");
    setPage(1);
  }

  const collectorOptions = useMemo(
    () => buildCollectorOptions(files),
    [files],
  );

  const filteredFiles = useMemo(() => {
    const criteria: FilterCriteria = {
      query: deferredQuery,
      collectorFilter,
      fromDate,
      toDate,
    };

    return filterFiles(files, criteria);
  }, [collectorFilter, deferredQuery, files, fromDate, toDate]);

  const sortedFiles = useMemo(
    () => sortFiles(filteredFiles, sort),
    [filteredFiles, sort],
  );

  const pagination = useMemo(
    () => paginateFiles(sortedFiles, page, pageSize),
    [page, pageSize, sortedFiles],
  );

  const filtersAreActive = hasActiveFilters({
    query,
    collectorFilter,
    fromDate,
    toDate,
  });

  return {
    query,
    collectorFilter,
    fromDate,
    toDate,
    sort,
    pageSize,
    selectedKey,
    changeQuery,
    changeSort,
    changeCollectorFilter,
    changeFromDate,
    changeToDate,
    changePageSize,
    setPage,
    setSelectedKey,
    clearFilters,
    collectorOptions,
    filteredFiles,
    sortedFiles,
    pagination,
    hasActiveFilters: filtersAreActive,
  };
}
