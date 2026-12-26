import "server-only";

import { NextResponse } from "next/server";

import { DatabaseError } from "@/lib/db";
import { toStorageError } from "@/lib/s3";
import { TranscriptionError } from "@/lib/transcription/errors";
import type { ApiErrorBody } from "@/lib/types";

export function apiErrorResponse(error: unknown): NextResponse<ApiErrorBody> {
  const normalized =
    error instanceof DatabaseError || error instanceof TranscriptionError
      ? error
      : toStorageError(error);
  const body: ApiErrorBody = {
    error: {
      code: normalized.code,
      message: normalized.message,
      ...(normalized.missing ? { missing: normalized.missing } : {}),
    },
  };

  return NextResponse.json(body, {
    status: normalized.status,
    headers: { "Cache-Control": "no-store" },
  });
}
