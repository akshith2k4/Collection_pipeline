import { ArrowClockwise, CloudSlash } from "@phosphor-icons/react";

import type { ErrorInfo } from "@/lib/library/api";

interface ErrorPanelProps {
  error: ErrorInfo;
  onRetry: () => void;
  retrying: boolean;
}

export function ErrorPanel({ error, onRetry, retrying }: ErrorPanelProps) {
  let hint = "Check the server logs and your S3 settings.";

  if (error.code === "CONFIG_MISSING") {
    hint =
      "Add the missing values to .env.local in the project root, then restart the dev server.";
  } else if (error.code === "CONFIG_INVALID") {
    hint = "Check S3_ENDPOINT in .env.local.";
  } else if (error.code === "ACCESS_DENIED" || error.code === "AUTH_FAILED") {
    hint = "Update the server credentials or IAM policy described in README.md.";
  } else if (
    error.code === "BUCKET_NOT_FOUND" ||
    error.code === "REGION_MISMATCH"
  ) {
    hint = "Check S3_BUCKET and S3_REGION in .env.local.";
  } else if (error.code === "UNREACHABLE") {
    hint = "Check S3_ENDPOINT, network access, and S3_REGION.";
  }

  return (
    <section
      aria-labelledby="library-error-title"
      className="mt-8 overflow-hidden rounded-3xl border border-line bg-surface"
    >
      <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:gap-6 sm:p-7">
        <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-danger-soft text-danger">
          <CloudSlash size={24} weight="duotone" aria-hidden="true" />
        </div>

        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.18em] text-danger">
            Connection problem
          </p>
          <h2
            id="library-error-title"
            className="mt-2 text-xl font-semibold tracking-[-0.02em] text-ink"
          >
            Couldn&apos;t load the library
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
            {error.message}
          </p>

          {error.missing && error.missing.length > 0 ? (
            <div className="mt-4">
              <p className="text-xs font-medium text-ink-soft">
                Missing environment variables
              </p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {error.missing.map((name) => (
                  <li key={name}>
                    <code className="inline-flex rounded-lg border border-line bg-bg px-2 py-1 font-mono text-[11px] text-ink-soft">
                      {name}
                    </code>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <p className="mt-3 text-xs leading-relaxed text-muted">{hint}</p>

          <button
            type="button"
            onClick={onRetry}
            disabled={retrying}
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-full border border-line bg-raised px-4 text-[13px] font-medium text-ink transition hover:border-line-strong disabled:cursor-wait disabled:opacity-65"
          >
            <ArrowClockwise
              size={15}
              weight="bold"
              aria-hidden="true"
              className={retrying ? "animate-spin" : ""}
            />
            {retrying ? "Checking..." : "Try again"}
          </button>
        </div>
      </div>
    </section>
  );
}
