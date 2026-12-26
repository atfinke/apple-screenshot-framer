import { describe, expect, it } from "vitest";

import {
  DEFAULT_EXPORT_FORMAT,
  formatExportName,
  getExportKind,
  getUniqueExportName,
  type ExportableScreenshot,
} from "./exporting";
import type { FrameAsset } from "./rendering";

const frame: FrameAsset = {
  id: "iphone-17-pro-silver",
  name: "iPhone 17 Pro",
  color: "Silver",
  width: 1350,
  height: 2760,
  screen: {
    left: 72,
    top: 69,
    width: 1206,
    height: 2622,
  },
};

describe("getExportKind", () => {
  it("uses png for one screenshot and zip for batches", () => {
    expect(getExportKind(1)).toBe("png");
    expect(getExportKind(10)).toBe("zip");
  });
});

describe("formatExportName", () => {
  it("uses stable readable names for exported mockups", () => {
    expect(
      formatExportName({
        baseName: "Badges Screenshot.PNG",
        frame,
        extension: DEFAULT_EXPORT_FORMAT,
      }),
    ).toBe("badges-screenshot-iphone-17-pro-silver-1350x2760.png");
  });
});

describe("getUniqueExportName", () => {
  it("keeps zip entries unique when screenshots have duplicate names", () => {
    const screenshot: ExportableScreenshot = {
      name: "home.png",
    };
    const usedNames = new Set<string>();

    expect(getUniqueExportName({ screenshot, frame, usedNames })).toBe(
      "home-iphone-17-pro-silver-1350x2760.png",
    );
    expect(getUniqueExportName({ screenshot, frame, usedNames })).toBe(
      "home-iphone-17-pro-silver-1350x2760-2.png",
    );
  });

  it("keeps long duplicate PNG names extractable while preserving dimensions", () => {
    const screenshot = { name: "a".repeat(247) + ".png" };
    const usedNames = new Set<string>();
    const names = Array.from({ length: 12 }, () =>
      getUniqueExportName({ screenshot, frame, usedNames }),
    );
    expect(usedNames.size).toBe(12);
    expect(names[0]).toMatch(/^a+.*-iphone-17-pro-silver-1350x2760\.png$/);
    expect(names[11]).toMatch(/-1350x2760-12\.png$/);
    for (const name of names) {
      expect(new TextEncoder().encode(name).length).toBeLessThanOrEqual(255);
    }
  });
});
