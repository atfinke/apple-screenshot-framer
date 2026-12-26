import { type FrameAsset, renderExactFrameToCanvas, type ScreenshotSize } from "./rendering";
import { drawPhone, finishes, phoneAsset, type PhoneStyle } from "./phone";
import type { LoadedFrame } from "./images";

export const backgrounds = [
  { name: "Transparent", colors: [] },
  { name: "White", colors: ["#ffffff"] },
  { name: "Midnight", colors: ["#222431"] },
  { name: "Blue mist", colors: ["#baf4ff", "#5179ff"] },
  { name: "Iris", colors: ["#f7ceff", "#9562fb"] },
  { name: "Sunset", colors: ["#ffe28f", "#ff627f"] },
  { name: "Lagoon", colors: ["#cafada", "#21b8b6"] },
];

export type Appearance = {
  background: string;
  padding: number;
  shadow: boolean;
};

export type Device = {
  psd: LoadedFrame | null;
  statusBar: boolean;
  style: PhoneStyle;
  finish: (typeof finishes)[number];
};

export type Shot = ScreenshotSize & { source: CanvasImageSource; name: string };

export function deviceAsset(shot: ScreenshotSize, device: Device) {
  return device.psd?.asset ?? phoneAsset(shot, device.style, device.finish.name);
}

export function drawDevice(canvas: HTMLCanvasElement, shot: Shot, device: Device) {
  const frame = deviceAsset(shot, device);
  if (device.psd) {
    renderExactFrameToCanvas(canvas, {
      ...device.psd,
      frame,
      screenshot: shot.source,
      screenshotWidth: shot.width,
      screenshotHeight: shot.height,
      includeStatusBar: device.statusBar,
    });
  } else {
    canvas.width = frame.width;
    canvas.height = frame.height;
    drawPhone(canvas.getContext("2d")!, frame, shot.source, device.style, device.finish.color);
  }
}

export function layout(size: ScreenshotSize, appearance: Appearance) {
  const unit = Math.min(size.width, size.height);
  // Reserve enough transparent space for the shadow even with zero user padding.
  const margin = Math.round(unit * (appearance.padding / 100 + (appearance.shadow ? 0.14 : 0)));
  return { width: size.width + 2 * margin, height: size.height + 2 * margin, margin };
}

export function outputAsset(asset: FrameAsset, appearance: Appearance): FrameAsset {
  const { width, height, margin } = layout(asset, appearance);
  const offset = (bounds: FrameAsset["screen"]) => ({
    ...bounds,
    left: bounds.left + margin,
    top: bounds.top + margin,
  });
  return {
    ...asset,
    width,
    height,
    screen: offset(asset.screen),
    ...(asset.statusBar ? { statusBar: offset(asset.statusBar) } : {}),
  };
}

export function compose(
  canvas: HTMLCanvasElement,
  layer: HTMLCanvasElement,
  appearance: Appearance,
  scale = 1,
) {
  const { width, height, margin } = layout(layer, appearance);
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.scale(canvas.width / width, canvas.height / height);
  ctx.imageSmoothingQuality = "high";
  const { background, shadow } = appearance;
  const colors = backgrounds.find((b) => b.name === background)?.colors ?? [background];
  if (colors.length) {
    if (colors.length === 1) {
      ctx.fillStyle = colors[0];
    } else {
      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, colors[0]);
      gradient.addColorStop(1, colors[1]);
      ctx.fillStyle = gradient;
    }
    ctx.fillRect(0, 0, width, height);
  }
  if (shadow) {
    const unit = Math.min(layer.width, layer.height) * scale;
    ctx.shadowBlur = unit * 0.058;
    ctx.shadowOffsetY = unit * 0.04;
    ctx.shadowColor = "rgba(14,20,39,.32)";
  }
  ctx.drawImage(layer, margin, margin);
}
