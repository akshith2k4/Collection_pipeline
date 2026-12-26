import { connection, NextResponse } from "next/server";

import { apiErrorResponse } from "@/lib/api-error";
import { startRecordingTranscription, refreshRecordingTranscription } from "@/lib/transcription/service";
import type { ApiErrorBody, TranscriptionRecord } from "@/lib/types";

interface TranscriptionResponse {
  transcription: TranscriptionRecord;
}

function invalidRequest(message: string): NextResponse<ApiErrorBody> {
  return NextResponse.json(
    { error: { code: "INVALID_REQUEST", message } },
    { status: 400, headers: { "Cache-Control": "no-store" } },
  );
}

function validateKey(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  if (value.length > 1024 || value.includes("\0")) return null;
  return value;
}

export async function GET(
  request: Request,
): Promise<NextResponse<TranscriptionResponse | ApiErrorBody>> {
  await connection();

  const key = validateKey(new URL(request.url).searchParams.get("key"));
  if (!key) return invalidRequest("A valid recording key is required.");

  try {
    const transcription = await refreshRecordingTranscription(key);
    if (!transcription) {
      return NextResponse.json(
        {
          error: {
            code: "TRANSCRIPTION_NOT_FOUND",
            message: "No transcription exists for that recording yet.",
          },
        },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      { transcription },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}

export async function POST(
  request: Request,
): Promise<NextResponse<TranscriptionResponse | ApiErrorBody>> {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 8192) {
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

  const { key: rawKey, force } = body as {
    key?: unknown;
    force?: unknown;
  };
  const key = validateKey(rawKey);
  if (!key) return invalidRequest("A valid recording key is required.");
  if (force !== undefined && typeof force !== "boolean") {
    return invalidRequest("Force must be a boolean.");
  }

  try {
    const transcription = await startRecordingTranscription(key, {
      force: force === true,
    });
    return NextResponse.json(
      { transcription },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiErrorResponse(error);
  }
}
