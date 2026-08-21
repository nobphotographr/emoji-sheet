import { describe, expect, it } from "vitest";
import { buildPlaybackIndexes, sampleIndexes } from "./discord";

describe("Discord GIF sequencing", () => {
  it("creates a loop or ping-pong sequence", () => {
    expect(buildPlaybackIndexes(4, "loop")).toEqual([0, 1, 2, 3]);
    expect(buildPlaybackIndexes(4, "pingpong")).toEqual([0, 1, 2, 3, 2, 1]);
  });

  it("samples long animations without exceeding the target frame count", () => {
    expect(sampleIndexes([0, 1, 2, 3, 4, 5, 6, 7], 4)).toEqual([0, 2, 4, 6]);
    expect(sampleIndexes([0, 1, 2], 8)).toEqual([0, 1, 2]);
  });
});
