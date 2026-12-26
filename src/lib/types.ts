export interface StoredFile {
  key: string;
  name: string;
  folder: string;
  extension: string;
  size: number;
  lastModified: string;
  etag: string | null;
  storageClass: string;
}

export interface StorageInfo {
  bucket: string;
  region: string;
  prefix: string;
}

export type TranscriptionStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed";

export interface TranscriptionRecord {
  key: string;
  status: TranscriptionStatus;
  provider: string;
  model: string;
  languageCode: string | null;
  transcript: string | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface FilesResponse {
  files: StoredFile[];
  storage: StorageInfo;
  fetchedAt: string;
  transcriptions: Record<string, TranscriptionRecord>;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    missing?: string[];
  };
}
