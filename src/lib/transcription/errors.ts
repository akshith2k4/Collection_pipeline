import "server-only";

export class TranscriptionError extends Error {
  readonly code: string;
  readonly status: number;
  readonly missing?: string[];

  constructor(code: string, message: string, status: number, missing?: string[]) {
    super(message);
    this.name = "TranscriptionError";
    this.code = code;
    this.status = status;
    this.missing = missing;
  }
}
