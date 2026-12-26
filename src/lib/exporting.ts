import type { FrameAsset } from "./rendering";

export const DEFAULT_EXPORT_FORMAT = "png";

export type ExportKind = "png" | "zip";

export type ExportableScreenshot = {
  name: string;
};

export type FormatExportNameInput = {
  baseName: string;
  frame: FrameAsset;
  extension: string;
};

export type GetUniqueExportNameInput = {
  screenshot: ExportableScreenshot;
  frame: FrameAsset;
  usedNames: Set<string>;
  extension?: string;
};

export function getExportKind(screenshotCount: number): ExportKind {
  return screenshotCount === 1 ? "png" : "zip";
}

export function formatExportName(input: FormatExportNameInput): string {
  const base = input.baseName.replace(/\.[^.]+$/, "");
  const slug = `${base}-${input.frame.name}-${input.frame.color}-${input.frame.width}x${input.frame.height}`
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `${slug || "mockup"}.${input.extension.replace(/^\./, "")}`;
}

export function getUniqueExportName(input: GetUniqueExportNameInput) {
  const firstName = formatExportName({
    baseName: input.screenshot.name,
    frame: input.frame,
    extension: input.extension ?? DEFAULT_EXPORT_FORMAT,
  });
  let candidate = firstName;
  let suffix = 2;

  while (input.usedNames.has(candidate)) {
    candidate = addNameSuffix(firstName, suffix);
    suffix += 1;
  }

  input.usedNames.add(candidate);
  return candidate;
}

function addNameSuffix(name: string, suffix: number) {
  const extensionIndex = name.lastIndexOf(".");
  if (extensionIndex <= 0) {
    return `${name}-${suffix}`;
  }
  return `${name.slice(0, extensionIndex)}-${suffix}${name.slice(extensionIndex)}`;
}

export function canvasToPngBlob(canvas: HTMLCanvasElement) {
  const { promise, resolve, reject } = Promise.withResolvers<Blob>();
  canvas.toBlob((blob) => {
    if (blob) {
      resolve(blob);
    } else {
      reject(new Error("Canvas export failed"));
    }
  }, "image/png");
  return promise;
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
