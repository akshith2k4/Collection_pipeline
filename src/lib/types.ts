export type FileCategory = "audio" | "document" | "image" | "video" | "other";

export type PreviewKind = "audio" | "image" | "pdf" | "video";

export type Section = "all" | FileCategory;

export interface StoredFile {
  key: string;
  name: string;
  folder: string;
  extension: string;
  category: FileCategory;
  previewKind: PreviewKind | null;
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

export interface FilesResponse {
  files: StoredFile[];
  storage: StorageInfo;
  fetchedAt: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    missing?: string[];
  };
}
