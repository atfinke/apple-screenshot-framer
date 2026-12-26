import { describe, expect, it } from "vitest";
import { makeBezelFileOption } from "./files";
import { APPLE_BEZEL_GROUPS, getAppleBezelSource, isAngledDuo, preferredBezel } from "./frameSources";

const models = APPLE_BEZEL_GROUPS.flatMap((group) => group.models);
const option = (name: string) => makeBezelFileOption(new File([], name));
const portrait = { width: 1206, height: 2622 };
const landscape = { width: 2622, height: 1206 };

describe("Apple model picker", () => {
  it("maps unique choices to Apple downloads", () => {
    expect(new Set(models.map((m) => m.id)).size).toBe(models.length);
    for (const item of models) {
      expect(getAppleBezelSource(item.id)).toBe(item);
      expect(new URL(item.href).origin).toBe("https://devimages-cdn.apple.com");
      expect(item.href.endsWith(".dmg")).toBe(true);
    }
    expect(getAppleBezelSource("iphone-air").href).toBe(getAppleBezelSource("iphone-17").href);
    expect(getAppleBezelSource("other").href).toContain("#product-bezels");
  });

  it("suggests a compatible package while respecting an explicit choice", () => {
    expect(getAppleBezelSource("", { width: 2736, height: 1260 }).id).toBe("iphone-air");
    expect(getAppleBezelSource("", { width: 2048, height: 2732 }).label).toBe("iPad Air 13″ (M4)");
    expect(getAppleBezelSource("", { width: 416, height: 496 }).label).toBe("Series 11 · 46 mm");
    expect(getAppleBezelSource("iphone-17", portrait).id).toBe("iphone-17");
  });

  it("distinguishes the base, Pro and Pro Max PSDs in a single download", () => {
    const max = option("iPhone 17 Pro Max - Cosmic Orange - Portrait.psd");
    const base = option("iPhone 17 - Black - Portrait.psd");
    const upright = option("iPhone 17 Pro - Silver - Portrait.psd");
    const wide = option("iPhone 17 Pro - Silver - Landscape.psd");
    const folder = [max, base, wide, upright];
    expect(preferredBezel(folder, "iphone-17", portrait)).toBe(base);
    expect(preferredBezel(folder, "iphone-17-pro", portrait)).toBe(upright);
    expect(preferredBezel(folder, "iphone-17-pro", landscape)).toBe(wide);
    expect(preferredBezel(folder, "iphone-17-pro-max")).toBe(max);
    expect(preferredBezel(folder, "", { width: 1320, height: 2868 })).toBe(max);
  });

  it("keeps the two Duo screens distinct and skips perspective templates", () => {
    const inner = option("iPhone Duo - Night Sky - Inner Open Portrait.psd");
    const outer = option("iPhone Duo - Star White - Outer Closed Portrait.psd");
    expect(preferredBezel([outer, inner], "iphone-duo-inner")).toBe(inner);
    expect(preferredBezel([inner, outer], "iphone-duo-outer")).toBe(outer);
    expect(isAngledDuo("iPhone Duo - Night Sky - Inner Partially Open Landscape.psd")).toBe(true);
    expect(isAngledDuo(inner.file.name)).toBe(false);
  });

  it("keeps renamed PSDs usable even when the chosen device is missing", () => {
    const renamed = option("Custom landscape.psd");
    expect(preferredBezel([option("other.psd"), renamed], "iphone-18-pro", landscape)).toBe(renamed);
  });
});
