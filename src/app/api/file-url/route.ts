import { NextResponse } from "next/server";

import { apiErrorResponse } from "@/lib/api-error";
import { createSignedFileUrl } from "@/lib/s3";
import type { ApiErrorBody } from "@/lib/types";

export const runtime = "nodejs";

interface SignedUrlSuccess {
  url: string;
  expiresIn: number;
}

function invalidRequest(message: string): NextResponse<ApiErrorBody> {
  return NextResponse.json(
    { error: { code: "INVALID_REQUEST", message } },
    { status: 400, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(
  request: Request,
): Promise<NextResponse<SignedUrlSuccess | ApiErrorBody>> {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 4096) {
    return invalidRequest("The request body is too large.");
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return invalidRequest("The request body must be valid JSON.");
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return invalidRequest("The request body must be a JSON object.");
  }

  const { key, disposition } = body as {
    key?: unknown;
    disposition?: unknown;
  };

  if (typeof key !== "string" || !key.trim()) {
    return invalidRequest("A file key is required.");
  }

  if (disposition !== "inline" && disposition !== "attachment") {
    return invalidRequest("Disposition must be inline or attachment.");
  }

  try {
    const result = await createSignedFileUrl(key, disposition);
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
