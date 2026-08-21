import { GIFEncoder, applyPalette, quantize } from "gifenc";
import type { FitMode, PlaybackMode } from "./lib";

export const DISCORD_SIZE = 128;
export const DISCORD_LIMIT_BYTES = 256 * 1024;

type Attempt = {
  maxFrames: number;
  colors: number;
  detailSize: number;
};

export type DiscordGifResult = {
  blob: Blob;
  byteSize: number;
  frameCount: number;
  colors: number;
  detailSize: number;
  effectiveFps: number;
  withinLimit: boolean;
};

export function buildPlaybackIndexes(frameCount: number, mode: PlaybackMode) {
  const forward = Array.from({ length: frameCount }, (_, index) => index);
  if (mode !== "pingpong" || frameCount <= 2) return forward;
  return [...forward, ...forward.slice(1, -1).reverse()];
}

export function sampleIndexes(indexes: number[], maxFrames: number) {
  if (indexes.length <= maxFrames) return indexes;
  return Array.from({ length: maxFrames }, (_, position) => {
    const sourcePosition = Math.round((position / maxFrames) * indexes.length) % indexes.length;
    return indexes[sourcePosition];
  });
}

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Discord GIF用の画像を読み込めませんでした。"));
    image.src = url;
  });
}

function renderFrame(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  fit: FitMode,
  paddingPercent: number,
  detailSize: number,
) {
  context.clearRect(0, 0, DISCORD_SIZE, DISCORD_SIZE);
  const detailX = (DISCORD_SIZE - detailSize) / 2;
  const padding = detailSize * (paddingPercent / 100);
  const available = Math.max(1, detailSize - padding * 2);
  const scale = fit === "cover"
    ? Math.max(available / image.naturalWidth, available / image.naturalHeight)
    : Math.min(available / image.naturalWidth, available / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  const x = detailX + (detailSize - width) / 2;
  const y = detailX + (detailSize - height) / 2;

  context.save();
  context.beginPath();
  context.rect(detailX, detailX, detailSize, detailSize);
  context.clip();
  context.drawImage(image, x, y, width, height);
  context.restore();
  return context.getImageData(0, 0, DISCORD_SIZE, DISCORD_SIZE);
}

function encodeAttempt(
  images: HTMLImageElement[],
  indexes: number[],
  originalSequenceLength: number,
  fps: number,
  fit: FitMode,
  padding: number,
  attempt: Attempt,
) {
  const canvas = document.createElement("canvas");
  canvas.width = DISCORD_SIZE;
  canvas.height = DISCORD_SIZE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("お使いのブラウザではGIFを生成できません。");

  const gif = GIFEncoder();
  const durationMs = (originalSequenceLength / fps) * 1000;
  const delay = durationMs / indexes.length;

  indexes.forEach((sourceIndex) => {
    const imageData = renderFrame(context, images[sourceIndex], fit, padding, attempt.detailSize);
    const palette = quantize(imageData.data, attempt.colors, {
      format: "rgba4444",
      oneBitAlpha: 127,
      clearAlpha: true,
      clearAlphaThreshold: 127,
      clearAlphaColor: 0,
    });
    const indexed = applyPalette(imageData.data, palette, "rgba4444");
    const transparentIndex = palette.findIndex((color) => color.length === 4 && color[3] === 0);
    gif.writeFrame(indexed, DISCORD_SIZE, DISCORD_SIZE, {
      palette,
      delay,
      repeat: 0,
      transparent: transparentIndex >= 0,
      transparentIndex: Math.max(0, transparentIndex),
      dispose: transparentIndex >= 0 ? 2 : 0,
    });
  });

  gif.finish();
  const bytes = gif.bytes();
  const safeBytes = new Uint8Array(bytes);
  return {
    blob: new Blob([safeBytes.buffer], { type: "image/gif" }),
    byteSize: safeBytes.byteLength,
    frameCount: indexes.length,
    colors: attempt.colors,
    detailSize: attempt.detailSize,
    effectiveFps: indexes.length / (durationMs / 1000),
    withinLimit: safeBytes.byteLength < DISCORD_LIMIT_BYTES,
  } satisfies DiscordGifResult;
}

export async function createDiscordGif(options: {
  urls: string[];
  fps: number;
  playback: PlaybackMode;
  fit: FitMode;
  padding: number;
}) {
  const images = await Promise.all(options.urls.map(loadImage));
  const sequence = buildPlaybackIndexes(images.length, options.playback);
  const attempts: Attempt[] = [
    { maxFrames: 126, colors: 128, detailSize: 128 },
    { maxFrames: 64, colors: 96, detailSize: 128 },
    { maxFrames: 48, colors: 64, detailSize: 128 },
    { maxFrames: 32, colors: 64, detailSize: 128 },
    { maxFrames: 24, colors: 48, detailSize: 128 },
    { maxFrames: 16, colors: 48, detailSize: 128 },
    { maxFrames: 12, colors: 32, detailSize: 112 },
    { maxFrames: 8, colors: 32, detailSize: 96 },
    { maxFrames: 6, colors: 24, detailSize: 80 },
    { maxFrames: 4, colors: 16, detailSize: 64 },
  ];

  let smallest: DiscordGifResult | null = null;
  for (const attempt of attempts) {
    const indexes = sampleIndexes(sequence, Math.min(attempt.maxFrames, sequence.length));
    const result = encodeAttempt(
      images,
      indexes,
      sequence.length,
      options.fps,
      options.fit,
      options.padding,
      attempt,
    );
    if (!smallest || result.byteSize < smallest.byteSize) smallest = result;
    if (result.withinLimit) return result;
    await new Promise((resolve) => window.setTimeout(resolve, 0));
  }

  if (!smallest) throw new Error("Discord GIFを生成できませんでした。");
  return smallest;
}
