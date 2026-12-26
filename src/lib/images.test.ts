import { writePsd } from "ag-psd";
import { afterEach, describe, expect, it, vi } from "vitest";

import { matchesScreen, parseFrameFromPsd } from "./images";

function pixels(width: number, height: number) {
  return { width, height, data: new Uint8ClampedArray(width * height * 4).fill(255) };
}

function laptopPsd() {
  const mask = pixels(12, 12);
  // The display starts at (5, 5) within the offset hardware mask.
  [0, 127, 255, 0, 0, 0, 0, 0].forEach((value, i) => {
    const offset = ((5 + Math.floor(i / 4)) * mask.width + 5 + (i % 4)) * 4;
    mask.data.fill(value, offset, offset + 3);
  });
  return new File(
    [
      writePsd({
        width: 10,
        height: 8,
        children: [
          { name: "Screen: 4 x 2", left: 4, top: 3, imageData: pixels(4, 2) },
          {
            name: "Hardware: MacBook Pro",
            left: 1,
            top: 1,
            imageData: pixels(8, 6),
            mask: { left: -1, top: -2, imageData: mask },
          },
        ],
      }),
    ],
    "laptop.psd",
  );
}

describe("PSDs with a full-document hardware mask", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("matches the actual display instead of the entire hardware mask", async () => {
    const file = laptopPsd();
    expect(await matchesScreen(file, { width: 4, height: 2 })).toBe(true);
    expect(await matchesScreen(file, { width: 12, height: 12 })).toBe(false);
  });

  it("crops and inverts the mask while preserving the camera notch and antialiasing", async () => {
    // Capture the pixels handed to the canvas without requiring a DOM in Node.
    vi.stubGlobal("document", {
      createElement() {
        const canvas = {
          imageData: pixels(0, 0),
          getContext: () => ({
            createImageData: pixels,
            putImageData(data: ImageData) {
              canvas.imageData = data;
            },
          }),
        };
        return canvas;
      },
    });
    vi.stubGlobal("createImageBitmap", (canvas: { imageData: ImageData }) =>
      Promise.resolve(canvas.imageData),
    );

    const frame = await parseFrameFromPsd(laptopPsd());
    expect(frame.asset.screen).toEqual({ left: 3, top: 2, width: 4, height: 2 });
    const mask = frame.maskImage as unknown as ImageData;
    expect([mask.width, mask.height]).toEqual([4, 2]);
    expect([...mask.data.filter((_, i) => i % 4 === 3)]).toEqual([255, 128, 0, 255, 255, 255, 255, 255]);
  });
});
