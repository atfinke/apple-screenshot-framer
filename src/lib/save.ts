import { zipSync } from "fflate";
import { canvasToPngBlob, downloadBlob, getExportKind, getUniqueExportName } from "./exporting";
import {
  compose,
  deviceAsset,
  drawDevice,
  outputAsset,
  type Appearance,
  type Device,
  type Shot,
} from "./composition";
import { screenshotFitsFrame } from "./rendering";

export async function renderPng(shot: Shot, device: Device, appearance: Appearance) {
  const layer = document.createElement("canvas");
  const output = document.createElement("canvas");
  try {
    if (
      device.psd &&
      !screenshotFitsFrame({
        frame: device.psd.asset,
        screenshotWidth: shot.width,
        screenshotHeight: shot.height,
      })
    ) {
      throw new Error("Screenshot doesn't fit the selected bezel.");
    }
    drawDevice(layer, shot, device);
    if (appearance.background === "Transparent" && !appearance.padding && !appearance.shadow) {
      return await canvasToPngBlob(layer);
    }
    compose(output, layer, appearance);
    return await canvasToPngBlob(output);
  } finally {
    layer.width = output.width = 0;
  }
}

export async function save(
  shots: Shot[],
  device: Device,
  appearance: Appearance,
  progress: (message: string) => void,
) {
  const usedNames = new Set<string>();
  const entries: Record<string, Uint8Array> = {};
  const batch = getExportKind(shots.length) === "zip";
  for (const [index, shot] of shots.entries()) {
    progress(batch ? "Exporting " + (index + 1) + " of " + shots.length + "…" : "Exporting…");
    const frame = outputAsset(deviceAsset(shot, device), appearance);
    const name = getUniqueExportName({ screenshot: shot, frame, usedNames });
    const blob = await renderPng(shot, device, appearance);
    if (!batch) return downloadBlob(blob, name);
    entries[name] = new Uint8Array(await blob.arrayBuffer());
  }
  // PNG data is already compressed.
  const zip = zipSync(entries, { level: 0 });
  downloadBlob(
    new Blob([new Uint8Array(zip)], { type: "application/zip" }),
    "apple-screenshot-framer-export.zip",
  );
}
