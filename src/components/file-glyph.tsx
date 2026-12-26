import { FileAudio } from "@phosphor-icons/react";

const SIZES = {
  sm: { box: "size-8 rounded-lg", icon: 16 },
  md: { box: "size-10 rounded-xl", icon: 20 },
  lg: { box: "size-14 rounded-2xl", icon: 28 },
} as const;

interface FileGlyphProps {
  size?: keyof typeof SIZES;
  className?: string;
}

export function FileGlyph({ size = "md", className = "" }: FileGlyphProps) {
  const dimension = SIZES[size];

  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center bg-accent-soft text-accent ${dimension.box} ${className}`}
    >
      <FileAudio size={dimension.icon} weight="duotone" />
    </span>
  );
}
