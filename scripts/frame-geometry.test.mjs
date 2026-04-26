import { describe, expect, it } from "vitest";
import { PNG } from "pngjs";

import { rotatePngClockwise, rotateRectClockwise } from "./frame-geometry.mjs";

function setPixel(png, x, y, rgba) {
  const idx = (y * png.width + x) * 4;
  png.data[idx] = rgba[0];
  png.data[idx + 1] = rgba[1];
  png.data[idx + 2] = rgba[2];
  png.data[idx + 3] = rgba[3];
}

function pixel(png, x, y) {
  const idx = (y * png.width + x) * 4;
  return Array.from(png.data.slice(idx, idx + 4));
}

describe("frame geometry", () => {
  it("rotates the landscape screen rect into the existing portrait frame coordinates", () => {
    expect(
      rotateRectClockwise(
        { left: 69, top: 72, width: 2622, height: 1206 },
        { width: 2760, height: 1350 },
      ),
    ).toEqual({ left: 72, top: 69, width: 1206, height: 2622 });
  });

  it("rotates PNG pixels clockwise", () => {
    const source = new PNG({ width: 3, height: 2 });
    setPixel(source, 0, 0, [255, 0, 0, 255]);
    setPixel(source, 1, 0, [0, 255, 0, 255]);
    setPixel(source, 2, 0, [0, 0, 255, 255]);
    setPixel(source, 0, 1, [255, 255, 255, 255]);
    setPixel(source, 1, 1, [0, 0, 0, 255]);
    setPixel(source, 2, 1, [255, 255, 0, 255]);

    const rotated = rotatePngClockwise(source);

    expect(rotated.width).toBe(2);
    expect(rotated.height).toBe(3);
    expect(pixel(rotated, 0, 0)).toEqual([255, 255, 255, 255]);
    expect(pixel(rotated, 1, 0)).toEqual([255, 0, 0, 255]);
    expect(pixel(rotated, 0, 1)).toEqual([0, 0, 0, 255]);
    expect(pixel(rotated, 1, 1)).toEqual([0, 255, 0, 255]);
    expect(pixel(rotated, 0, 2)).toEqual([255, 255, 0, 255]);
    expect(pixel(rotated, 1, 2)).toEqual([0, 0, 255, 255]);
  });
});
