export function LibrarySkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading recordings">
      <div className="mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line xl:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="bg-surface p-4 sm:p-5">
            <div className="skeleton h-3 w-20" />
            <div className="skeleton mt-4 h-7 w-24" />
            <div className="skeleton mt-3 h-3 w-28" />
          </div>
        ))}
      </div>

      <div className="mt-6 overflow-hidden rounded-3xl border border-line bg-surface">
        <div className="border-b border-line p-4 sm:p-5">
          <div className="flex gap-3">
            <div className="skeleton h-11 flex-1" />
            <div className="skeleton hidden h-11 w-44 sm:block" />
          </div>
        </div>
        {[0, 1, 2, 3, 4, 5].map((item) => (
          <div
            key={item}
            className="flex items-center gap-4 border-b border-line px-4 py-4 last:border-b-0 sm:px-5"
          >
            <div className="skeleton size-10 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
              <div className="skeleton h-3.5 w-2/5 min-w-32" />
              <div className="skeleton mt-2.5 h-3 w-1/4 min-w-24" />
            </div>
            <div className="skeleton hidden h-3 w-14 sm:block" />
            <div className="skeleton size-8 shrink-0 rounded-full" />
          </div>
        ))}
      </div>

      <span className="sr-only">Loading recordings from S3...</span>
    </div>
  );
}
