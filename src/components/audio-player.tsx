"use client";

import { Pause, Play, Waveform, WarningCircle } from "@phosphor-icons/react";
import { useRef, useState, type CSSProperties } from "react";

import { formatDuration } from "@/lib/format";

const SPEEDS = [1, 1.25, 1.5, 2] as const;

interface AudioPlayerProps {
  src: string;
  title: string;
}

export function AudioPlayer({ src, title }: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [rate, setRate] = useState<number>(1);
  const [error, setError] = useState(false);

  const hasDuration = Number.isFinite(duration) && duration > 0;
  const progress =
    hasDuration && !error
      ? Math.min(100, Math.max(0, (currentTime / duration) * 100))
      : 0;

  function syncDuration(audio: HTMLAudioElement) {
    const next = audio.duration;
    setDuration(Number.isFinite(next) && next > 0 ? next : 0);
    setError(false);
  }

  function togglePlayback() {
    const audio = audioRef.current;
    if (!audio || error) return;

    if (audio.paused) {
      if (audio.ended) audio.currentTime = 0;
      audio
        .play()
        .catch(() => {
          setIsPlaying(false);
          setIsBuffering(false);
          setError(true);
        });
    } else {
      audio.pause();
    }
  }

  function seek(value: number) {
    const audio = audioRef.current;
    if (!audio || !hasDuration) return;

    const next = Math.min(duration, Math.max(0, value));
    audio.currentTime = next;
    setCurrentTime(next);
  }

  function changeRate(next: number) {
    const audio = audioRef.current;
    setRate(next);
    if (audio) {
      audio.playbackRate = next;
      audio.preservesPitch = true;
    }
  }

  function retry() {
    const audio = audioRef.current;
    setError(false);
    setCurrentTime(0);
    setDuration(0);
    setIsBuffering(false);
    if (audio) {
      audio.load();
      audio.playbackRate = rate;
    }
  }

  const statusLabel = error
    ? "Playback unavailable"
    : isBuffering
      ? "Buffering"
      : isPlaying
        ? "Now playing"
        : "Call recording";

  return (
    <div className="audio-deck rounded-2xl p-4 sm:p-5">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        className="hidden"
        onLoadedMetadata={(event) => syncDuration(event.currentTarget)}
        onDurationChange={(event) => syncDuration(event.currentTarget)}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setIsBuffering(false);
        }}
        onWaiting={() => setIsBuffering(true)}
        onCanPlay={() => setIsBuffering(false)}
        onPlaying={() => setIsBuffering(false)}
        onError={() => {
          setIsPlaying(false);
          setIsBuffering(false);
          setError(true);
        }}
      />

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={togglePlayback}
          disabled={error}
          aria-label={isPlaying ? "Pause recording" : "Play recording"}
          className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-on-accent transition hover:bg-accent-hover active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-55"
        >
          {isPlaying ? (
            <Pause size={20} weight="fill" aria-hidden="true" />
          ) : (
            <Play size={20} weight="fill" aria-hidden="true" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 font-mono text-[10px] font-medium uppercase tracking-[0.15em] text-muted">
            <Waveform
              size={14}
              weight="bold"
              aria-hidden="true"
              className={isPlaying ? "animate-pulse" : ""}
            />
            <span className="truncate">{statusLabel}</span>
          </div>
          <p
            className="mt-1 truncate text-sm font-medium text-ink"
            title={title}
          >
            {title}
          </p>
        </div>

        <div
          role="group"
          aria-label="Playback speed"
          className="flex shrink-0 items-center rounded-full border border-line bg-bg p-0.5"
        >
          {SPEEDS.map((speed) => {
            const active = rate === speed;
            return (
              <button
                key={speed}
                type="button"
                onClick={() => changeRate(speed)}
                aria-pressed={active}
                className={`rounded-full px-1.5 py-1 font-mono text-[10px] font-semibold tabular-nums transition-colors sm:px-2 ${
                  active
                    ? "bg-accent text-on-accent"
                    : "text-muted hover:text-ink"
                }`}
              >
                {speed}x
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-4">
        <input
          type="range"
          min={0}
          max={hasDuration ? duration : 1}
          step={0.05}
          value={hasDuration ? Math.min(currentTime, duration) : 0}
          onChange={(event) => seek(Number(event.target.value))}
          disabled={!hasDuration || error}
          aria-label="Seek through recording"
          className="audio-range"
          style={{ "--progress": `${progress}%` } as CSSProperties}
        />
        <div className="mt-1 flex items-center justify-between font-mono text-[11px] tabular-nums text-muted">
          <span>{formatDuration(currentTime)}</span>
          <span>{hasDuration ? formatDuration(duration) : "--:--"}</span>
        </div>
      </div>

      {error ? (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-danger/30 bg-danger-soft px-3 py-2.5 text-xs leading-relaxed text-danger">
          <span className="flex items-start gap-2">
            <WarningCircle
              size={16}
              weight="regular"
              aria-hidden="true"
              className="mt-px shrink-0"
            />
            This recording could not be played in the browser.
          </span>
          <button
            type="button"
            onClick={retry}
            className="shrink-0 rounded-full border border-danger/35 px-2.5 py-1 text-[11px] font-semibold transition hover:bg-danger/10"
          >
            Retry
          </button>
        </div>
      ) : null}
    </div>
  );
}
