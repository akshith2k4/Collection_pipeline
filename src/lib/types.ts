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
