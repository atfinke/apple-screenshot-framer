import type { FrameAsset, ScreenshotSize } from "./rendering";

export const styles = ["Dynamic Island", "Classic notch", "Rounded screen", "No frame"] as const;
export type PhoneStyle = (typeof styles)[number];
export const finishes = [
  { name: "Silver", color: "#d6d6d4" },
  { name: "Graphite", color: "#434449" },
  { name: "Natural titanium", color: "#c1b5a4" },
  { name: "Deep blue", color: "#405271" },
  { name: "Cosmic orange", color: "#ed8647" },
];

export function phoneAsset(size: ScreenshotSize, style: PhoneStyle, finish: string): FrameAsset {
  const unit = Math.min(size.width, size.height) / 400;
  const rim = style === "No frame" ? 0 : Math.round(16 * unit);
  const buttons = rim ? Math.round(4 * unit) : 0;
  const landscape = size.width > size.height;
  const left = rim + (landscape ? 0 : buttons);
  const top = rim + (landscape ? buttons : 0);
  return {
    id: "built-in",
    name: style,
    color: rim ? finish : "",
    width: size.width + left * 2,
    height: size.height + top * 2,
    screen: { width: size.width, height: size.height, left, top },
  };
}

// Construct the hardware in portrait coordinates. Only the case rotates for landscape shots.
export function drawPhone(
  ctx: CanvasRenderingContext2D,
  asset: FrameAsset,
  image: CanvasImageSource,
  style: PhoneStyle,
  color: string,
) {
  const { screen } = asset;
  if (style === "No frame") {
    ctx.drawImage(image, 0, 0);
    return;
  }
  const landscape = screen.width > screen.height;
  const unit = Math.min(screen.width, screen.height) / 400;
  const w = (landscape ? asset.height : asset.width) / unit;
  const h = (landscape ? asset.width : asset.height) / unit;
  const inset = Math.min(screen.left, screen.top) / unit;
  const radius = style === "Classic notch" ? 45 : 60;
  const rect = (
    x: number,
    y: number,
    width: number,
    height: number,
    r: number,
    fill: string | CanvasGradient,
  ) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, r);
    ctx.fill();
  };
  function hardwareTransform() {
    if (landscape) {
      ctx.translate(0, asset.height);
      ctx.rotate(-Math.PI / 2);
    }
    ctx.scale(unit, unit);
  }
  ctx.save();
  hardwareTransform();
  const metal = ctx.createLinearGradient(0, 0, 0, h);
  for (const [offset, shade] of [
    [0, "#ffffffbf"],
    [0.012, "#00000040"],
    [0.035, "#00000077"],
    [0.062, "#ffffffbb"],
    [0.09, "#00000022"],
    [0.32, "#ffffff33"],
    [0.69, "#00000035"],
    [0.91, "#ffffff33"],
    [0.937, "#ffffffbc"],
    [0.966, "#00000090"],
    [0.99, "#ffffff55"],
    [1, "#00000088"],
  ] as const)
    metal.addColorStop(offset, shade);
  // Side buttons, antenna bands, polished rim, glass border
  for (const [x, y, length] of [
    [0, 0.19, 0.045],
    [0, 0.28, 0.082],
    [0, 0.38, 0.082],
    [w - 7, 0.315, 0.125],
  ]) {
    const edge = ctx.createLinearGradient(x, 0, x + 7, 0);
    edge.addColorStop(0, "#282827");
    edge.addColorStop(0.3, color);
    edge.addColorStop(0.7, color);
    edge.addColorStop(1, "#222");
    rect(x + 0.5, y * h, 6, length * h, 2, edge);
  }
  function shell(depth: number, fill: string | CanvasGradient) {
    rect(4 + depth, depth, w - 8 - depth * 2, h - depth * 2, radius + inset - depth, fill);
  }
  shell(0, "#535355");
  shell(0.9, color);
  shell(1.4, "#ffffff70");
  shell(2.1, color);
  shell(0.7, metal);
  for (const y of [h * 0.114, h * 0.886]) {
    for (const x of [4, w - 10]) rect(x, y, 6, 5, 0, "#0003");
  }
  shell(5, "#252528");
  shell(5.8, "#545458");
  shell(6.6, "#070709");
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(screen.left, screen.top, screen.width, screen.height, radius * unit);
  ctx.clip();
  ctx.drawImage(image, screen.left, screen.top);
  ctx.restore();
  ctx.save();
  hardwareTransform();
  if (style === "Dynamic Island") {
    rect(w / 2 - 62, inset + 11, 124, 36, 18, "#030304");
    const lens = ctx.createRadialGradient(w / 2 + 43, inset + 28, 0, w / 2 + 44, inset + 29, 7);
    lens.addColorStop(0, "#263249");
    lens.addColorStop(0.55, "#080919");
    lens.addColorStop(1, "#15151b");
    rect(w / 2 + 37, inset + 22, 14, 14, 7, lens);
  } else if (style === "Classic notch") {
    rect(w / 2 - 90, inset - 9, 180, 40, 20, "#070709");
  }
  ctx.restore();
}
