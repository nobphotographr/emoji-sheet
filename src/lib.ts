export type FitMode = "contain" | "cover";
export type PlaybackMode = "loop" | "pingpong";

export const MAX_FRAMES = 64;
export const SHEET_SIZE = 1024;

export function getGridSize(frameCount: number) {
  if (frameCount <= 1) return 1;
  if (frameCount <= 4) return 2;
  if (frameCount <= 16) return 4;
  return 8;
}

export function getCellSize(frameCount: number) {
  return SHEET_SIZE / getGridSize(frameCount);
}

export function sanitizeBaseName(value: string) {
  const clean = value
    .trim()
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

  return clean || "MyEmoji";
}

export function makeFileName(baseName: string, frameCount: number, fps: number) {
  return `${sanitizeBaseName(baseName)}_${frameCount}frames_${fps}fps.png`;
}

export function makeDiscordFileName(baseName: string) {
  return `${sanitizeBaseName(baseName)}-discord.gif`;
}

export function nextPreviewIndex(
  currentIndex: number,
  direction: 1 | -1,
  frameCount: number,
  mode: PlaybackMode,
) {
  if (frameCount <= 1) return { index: 0, direction: 1 as const };

  if (mode === "loop") {
    return { index: (currentIndex + 1) % frameCount, direction: 1 as const };
  }

  const next = currentIndex + direction;
  if (next >= frameCount) {
    return { index: frameCount - 2, direction: -1 as const };
  }
  if (next < 0) {
    return { index: 1, direction: 1 as const };
  }
  return { index: next, direction };
}
