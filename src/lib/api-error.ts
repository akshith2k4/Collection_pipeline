import "server-only";

import { NextResponse } from "next/server";

import { toStorageError } from "@/lib/s3";
import type { ApiErrorBody } from "@/lib/types";

export function apiErrorResponse(error: unknown): NextResponse<ApiErrorBody> {
  const storageError = toStorageError(error);
  const body: ApiErrorBody = {
    error: {
      code: storageError.code,
      message: storageError.message,
      ...(storageError.missing ? { missing: storageError.missing } : {}),
    },
  };

  return NextResponse.json(body, {
    status: storageError.status,
    headers: { "Cache-Control": "no-store" },
  });
}
