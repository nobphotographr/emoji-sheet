import { describe, expect, it } from "vitest";
import { getCellSize, getGridSize, makeDiscordFileName, makeFileName, nextPreviewIndex, sanitizeBaseName } from "./lib";

describe("sprite sheet helpers", () => {
  it("selects the official grid tier", () => {
    expect(getGridSize(1)).toBe(1);
    expect(getGridSize(4)).toBe(2);
    expect(getGridSize(5)).toBe(4);
    expect(getGridSize(16)).toBe(4);
    expect(getGridSize(17)).toBe(8);
    expect(getGridSize(64)).toBe(8);
    expect(getCellSize(17)).toBe(128);
  });

  it("builds a safe VRChat-readable filename", () => {
    expect(sanitizeBaseName("  my emoji.png ")).toBe("my-emoji");
    expect(makeFileName("My Emoji", 12, 10)).toBe("My-Emoji_12frames_10fps.png");
    expect(makeDiscordFileName("My Emoji")).toBe("My-Emoji-discord.gif");
  });

  it("loops and ping-pongs preview indexes", () => {
    expect(nextPreviewIndex(2, 1, 3, "loop")).toEqual({ index: 0, direction: 1 });
    expect(nextPreviewIndex(2, 1, 3, "pingpong")).toEqual({ index: 1, direction: -1 });
    expect(nextPreviewIndex(0, -1, 3, "pingpong")).toEqual({ index: 1, direction: 1 });
  });
});
