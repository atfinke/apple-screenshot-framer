import { describe, expect, it } from "vitest";
import { layout, outputAsset } from "./composition";
import { phoneAsset } from "./phone";
import { matchesScreen } from "./images";
import { writePsd } from "ag-psd";

const defaults = { padding: 0, shadow: false, background: "Transparent" };
const portrait = { width: 1206, height: 2622 };
const landscape = { width: 2622, height: 1206 };

describe("Built-in frame geometry", () => {
  it("keeps screen pixels intact in both orientations", () => {
    const phone = phoneAsset(portrait, "Dynamic Island", "Silver");
    const rotated = phoneAsset(landscape, "Dynamic Island", "Silver");
    expect(phone.screen).toMatchObject(portrait);
    expect(rotated.screen).toEqual({ ...landscape, top: phone.screen.left, left: phone.screen.top });
    expect([rotated.width, rotated.height]).toEqual([phone.height, phone.width]);
    expect(phone.width).toBe(1326);
    expect(phone.height).toBe(2718);
  });
  it("removes all extra space when no frame is selected", () => {
    const original = phoneAsset(landscape, "No frame", "Silver");
    expect(original.screen).toEqual({ ...landscape, left: 0, top: 0 });
    expect(layout(original, defaults)).toEqual({ ...landscape, margin: 0 });
  });
});

describe("Output size", () => {
  it("preserves the original asset by default", () => {
    const original = phoneAsset(portrait, "Classic notch", "Graphite");
    expect(outputAsset(original, defaults)).toEqual(original);
  });
  it("applies the same margin on all sides and shifts every overlay with the screen", () => {
    const asset = {
      ...phoneAsset(portrait, "Rounded screen", "Graphite"),
      statusBar: { left: 235, top: 124, width: 926, height: 39 },
    };
    const result = outputAsset(asset, { ...defaults, padding: 15 });
    const margin = Math.round(asset.width * 0.15);
    expect(result.width).toBe(asset.width + margin * 2);
    expect(result.height).toBe(asset.height + margin * 2);
    expect(result.screen).toEqual({ ...portrait, left: 60 + margin, top: 48 + margin });
    expect(result.statusBar).toEqual({ ...asset.statusBar, left: 235 + margin, top: 124 + margin });
  });
  it("reserves room for shadows on the short side in either orientation", () => {
    const appearance = { ...defaults, shadow: true };
    expect(layout(portrait, appearance).margin).toBe(169);
    expect(layout(landscape, appearance).margin).toBe(169);
  });
});

describe("PSD matching", () => {
  const pixels = { width: 6, height: 8, data: new Uint8ClampedArray(6 * 8 * 4).fill(255) };
  it.each(["Screen", "Hardware"])(
    "uses the %s mask size instead of the PSD document size",
    async (name) => {
      const psd = writePsd({
        width: 20,
        height: 30,
        children: [{ name, mask: { left: 3, top: 4, imageData: pixels }, imageData: pixels }],
      });
      const file = new File([psd], "test.psd");
      expect(await matchesScreen(file, { width: 6, height: 8 })).toBe(true);
      expect(await matchesScreen(file, { width: 8, height: 6 })).toBe(false);
      expect(await matchesScreen(file, { width: 20, height: 30 })).toBe(false);
    },
  );
  it("supports a placeholder without a raster mask", async () => {
    const psd = writePsd({
      width: 10,
      height: 10,
      children: [{ name: "Placeholder", imageData: pixels }],
    });
    expect(await matchesScreen(new File([psd], "tv.psd"), pixels)).toBe(true);
  });
});
