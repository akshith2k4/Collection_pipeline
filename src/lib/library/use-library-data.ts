"use client";

import { useCallback, useEffect, useState } from "react";

import {
  fetchLibraryFiles,
  toErrorInfo,
  type ErrorInfo,
} from "@/lib/library/api";
import type {
  StorageInfo,
  StoredFile,
  TranscriptionRecord,
} from "@/lib/types";

export type LibraryStatus = "loading" | "ready" | "error";

export interface LibraryData {
  status: LibraryStatus;
  files: StoredFile[];
  transcriptions: Record<string, TranscriptionRecord>;
  storage: StorageInfo | null;
  fetchedAt: string | null;
  error: ErrorInfo | null;
  refreshing: boolean;
  refresh: () => void;
  setTranscription: (record: TranscriptionRecord) => void;
}

export function useLibraryData(): LibraryData {
  const [status, setStatus] = useState<LibraryStatus>("loading");
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [transcriptions, setTranscriptions] = useState<
    Record<string, TranscriptionRecord>
  >({});
  const [storage, setStorage] = useState<StorageInfo | null>(null);
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    async function loadLibrary() {
      try {
        const payload = await fetchLibraryFiles(controller.signal);

        setFiles(payload.files);
        setTranscriptions(payload.transcriptions);
        setStorage(payload.storage);
        setFetchedAt(payload.fetchedAt);
        setError(null);
        setStatus("ready");
      } catch (caught) {
        if (controller.signal.aborted) return;
        setError(toErrorInfo(caught));
        setStatus("error");
      } finally {
        if (!controller.signal.aborted) setRefreshing(false);
      }
    }

    void loadLibrary();

    return () => controller.abort();
  }, [reloadKey]);

  const refresh = useCallback(() => {
    if (status === "loading" || refreshing) return;

    setRefreshing(true);

    if (status === "error") {
      setError(null);
      setStatus("loading");
    }

    setReloadKey((key) => key + 1);
  }, [refreshing, status]);

  const setTranscription = useCallback((record: TranscriptionRecord) => {
    setTranscriptions((current) => ({
      ...current,
      [record.key]: record,
    }));
  }, []);

  return {
    status,
    files,
    transcriptions,
    storage,
    fetchedAt,
    error,
    refreshing,
    refresh,
    setTranscription,
  };
}
