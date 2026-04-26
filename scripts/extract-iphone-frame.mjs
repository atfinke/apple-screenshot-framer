import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";
import { initializeCanvas, readPsd } from "ag-psd";

import { rotatePngClockwise, rotateRectClockwise } from "./frame-geometry.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");

const psdPath = process.argv[2];
if (!psdPath) {
  console.error("Usage: node scripts/extract-iphone-frame.mjs <path/to/iPhone 17 Pro - Silver - Landscape.psd>");
  process.exit(1);
}

const outputDir = path.join(projectRoot, "public", "frames", "iphone-17-pro-silver");

initializeCanvas(
  () => {
    throw new Error("Canvas should not be needed in ImageData extraction mode");
  },
  (width, height) => ({
    width,
    height,
    data: new Uint8ClampedArray(width * height * 4),
  }),
);

function walk(layers, result = []) {
  for (const layer of layers || []) {
    result.push(layer);
    if (layer.children) {
      walk(layer.children, result);
    }
  }
  return result;
}

function makePng(width, height) {
  return new PNG({ width, height });
}

function sourceOver(dst, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= dst.width || y >= dst.height || a <= 0) {
    return;
  }

  const idx = (y * dst.width + x) * 4;
  const sa = a / 255;
  const da = dst.data[idx + 3] / 255;
  const outA = sa + da * (1 - sa);
  if (outA <= 0) {
    return;
  }

  dst.data[idx] = Math.round((r * sa + dst.data[idx] * da * (1 - sa)) / outA);
  dst.data[idx + 1] = Math.round((g * sa + dst.data[idx + 1] * da * (1 - sa)) / outA);
  dst.data[idx + 2] = Math.round((b * sa + dst.data[idx + 2] * da * (1 - sa)) / outA);
  dst.data[idx + 3] = Math.round(outA * 255);
}

function blitLayer(dst, layer) {
  const img = layer.imageData;
  for (let y = 0; y < img.height; y += 1) {
    for (let x = 0; x < img.width; x += 1) {
      const src = (y * img.width + x) * 4;
      sourceOver(
        dst,
        layer.left + x,
        layer.top + y,
        img.data[src],
        img.data[src + 1],
        img.data[src + 2],
        img.data[src + 3],
      );
    }
  }
}

function extractAssets() {
  if (!fs.existsSync(psdPath)) {
    throw new Error(`PSD not found: ${psdPath}`);
  }

  const psd = readPsd(fs.readFileSync(psdPath), {
    useImageData: true,
    skipCompositeImageData: true,
    skipThumbnail: true,
    skipLinkedFilesData: true,
  });
  const layers = walk(psd.children);
  const screen =
    layers.find((layer) => /^screen$/i.test(layer.name || "")) ||
    layers.find((layer) => /screen/i.test(layer.name || ""));
  const hardware =
    layers.find((layer) => /^hardware$/i.test(layer.name || "")) ||
    layers.find((layer) => /hardware/i.test(layer.name || ""));

  if (!screen?.mask?.imageData) {
    throw new Error("Could not find a decoded Screen layer mask");
  }
  if (!hardware?.imageData) {
    throw new Error("Could not find a decoded Hardware layer");
  }

  fs.mkdirSync(outputDir, { recursive: true });

  const sourceFrame = makePng(psd.width, psd.height);
  blitLayer(sourceFrame, hardware);
  const frame = rotatePngClockwise(sourceFrame);
  fs.writeFileSync(path.join(outputDir, "frame.png"), PNG.sync.write(frame));

  const sourceMask = screen.mask.imageData;
  const mask = makePng(sourceMask.width, sourceMask.height);
  for (let y = 0; y < sourceMask.height; y += 1) {
    for (let x = 0; x < sourceMask.width; x += 1) {
      const idx = (y * sourceMask.width + x) * 4;
      const alpha = sourceMask.data[idx];
      mask.data[idx] = 255;
      mask.data[idx + 1] = 255;
      mask.data[idx + 2] = 255;
      mask.data[idx + 3] = alpha;
    }
  }
  const rotatedMask = rotatePngClockwise(mask);
  fs.writeFileSync(path.join(outputDir, "screen-mask.png"), PNG.sync.write(rotatedMask));

  const screenRect = rotateRectClockwise(
    {
      left: screen.mask.left,
      top: screen.mask.top,
      width: sourceMask.width,
      height: sourceMask.height,
    },
    { width: psd.width, height: psd.height },
  );

  const metadata = {
    id: "iphone-17-pro-silver",
    name: "iPhone 17 Pro",
    color: "Silver",
    frameUrl: "/frames/iphone-17-pro-silver/frame.png",
    maskUrl: "/frames/iphone-17-pro-silver/screen-mask.png",
    width: frame.width,
    height: frame.height,
    screen: screenRect,
  };

  fs.writeFileSync(
    path.join(outputDir, "metadata.json"),
    `${JSON.stringify(metadata, null, 2)}\n`,
  );
  console.log(JSON.stringify(metadata, null, 2));
}

extractAssets();
