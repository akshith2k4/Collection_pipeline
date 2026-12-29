export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZE_OPTIONS)[number];
export const DEFAULT_PAGE_SIZE: PageSize = 10;

export interface LibraryPagination<T> {
  totalPages: number;
  currentPage: number;
  pageFiles: T[];
  startIndex: number;
  endIndex: number;
}

export function paginateFiles<T>(
  files: T[],
  page: number,
  pageSize: number,
): LibraryPagination<T> {
  const totalPages = Math.max(1, Math.ceil(files.length / pageSize));
  const currentPage = Math.min(page, totalPages);

  return {
    totalPages,
    currentPage,
    pageFiles: files.slice(
      (currentPage - 1) * pageSize,
      currentPage * pageSize,
    ),
    startIndex: files.length === 0 ? 0 : (currentPage - 1) * pageSize + 1,
    endIndex: Math.min(currentPage * pageSize, files.length),
  };
}
