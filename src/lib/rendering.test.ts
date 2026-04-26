import { describe, expect, it } from "vitest";

import {
  frameSupportsStatusBar,
  getMismatchedScreenshotCount,
  screenshotFitsFrame,
  type FrameAsset,
} from "./rendering";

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

describe("frame sizing", () => {
  it("detects when a frame exposes an optional status bar overlay", () => {
    expect(frameSupportsStatusBar(frame)).toBe(false);
    expect(
      frameSupportsStatusBar({
        ...frame,
        statusBar: {
          left: 247,
          top: 145,
          width: 926,
          height: 39,
        },
      }),
    ).toBe(true);
  });

  it("only accepts screenshots that exactly match the selected frame screen", () => {
    expect(
      screenshotFitsFrame({
        screenshotWidth: 1206,
        screenshotHeight: 2622,
        frame,
      }),
    ).toBe(true);
    expect(
      screenshotFitsFrame({
        screenshotWidth: 2622,
        screenshotHeight: 1206,
        frame,
      }),
    ).toBe(false);
  });

  it("counts screenshots that would be invalid for a proposed frame", () => {
    expect(
      getMismatchedScreenshotCount({
        frame,
        screenshots: [
          { width: 1206, height: 2622 },
          { width: 2622, height: 1206 },
          { width: 1206, height: 2622 },
        ],
      }),
    ).toBe(1);
  });
});
