import { connection, NextResponse } from "next/server";

import { apiErrorResponse } from "@/lib/api-error";
import { listStoredFiles } from "@/lib/s3";
import type { FilesResponse } from "@/lib/types";

export const runtime = "nodejs";

export async function GET(): Promise<NextResponse<FilesResponse | unknown>> {
  await connection();

  try {
    const result = await listStoredFiles();
    return NextResponse.json(result, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return apiErrorResponse(error);
  }
}
