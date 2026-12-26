import type { FrameAsset, ScreenshotSize } from "./rendering";

type PsdBounds = {
  right?: number;
  bottom?: number;
  left?: number;
  top?: number;
  imageData?: ImageData;
};

type PsdLayerLike = PsdBounds & {
  name?: string;
  children?: PsdLayerLike[];
  mask?: PsdBounds;
};

export type LoadedImage = {
  source: ImageBitmap;
  width: number;
  height: number;
};

export type ScreenshotItem = LoadedImage & {
  id: string;
  name: string;
  url: string;
};

export type LoadedFrame = {
  asset: FrameAsset;
  frameImage: ImageBitmap;
  maskImage: ImageBitmap;
  statusBarImage?: ImageBitmap;
};

export async function loadBitmapFromFile(file: File): Promise<ScreenshotItem> {
  const loaded = await loadBitmapFromBlob(file);
  return {
    ...loaded,
    id: crypto.randomUUID(),
    name: file.name,
    url: URL.createObjectURL(file),
  };
}

async function loadBitmapFromBlob(blob: Blob): Promise<LoadedImage> {
  const bitmap = await createImageBitmap(blob);
  return {
    source: bitmap,
    width: bitmap.width,
    height: bitmap.height,
  };
}

async function readLayers(file: File, metadataOnly: boolean) {
  const { initializeCanvas, readPsd } = await import("ag-psd");
  initializeCanvas((width, height) => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    return canvas;
  });

  const psd = readPsd(await file.arrayBuffer(), {
    skipLayerImageData: metadataOnly,
    useImageData: true,
    skipCompositeImageData: true,
    skipThumbnail: true,
    skipLinkedFilesData: true,
  });
  return flattenLayers((psd.children ?? []) as PsdLayerLike[]);
}

function rect(layer?: PsdBounds) {
  if (!layer) return;
  const { left = 0, top = 0, right = left, bottom = top } = layer;
  const width = layer.imageData?.width ?? right - left;
  const height = layer.imageData?.height ?? bottom - top;
  if (width > 0 && height > 0) return { left, top, width, height };
}

// Use the same geometry for metadata matching and full rendering. Some MacBook
// PSDs mask the entire document and define the smaller display on a Screen layer.
function screenBounds(screen?: PsdLayerLike, hardware?: PsdLayerLike) {
  const screenMask = rect(screen?.mask);
  if (screenMask) return screenMask;
  const mask = rect(hardware?.mask);
  const display = rect(screen);
  if (!mask || !display) return mask ?? display;
  const contained =
    display.left >= mask.left &&
    display.top >= mask.top &&
    display.left + display.width <= mask.left + mask.width &&
    display.top + display.height <= mask.top + mask.height;
  return contained ? display : mask;
}

export async function matchesScreen(file: File, size: ScreenshotSize) {
  const layers = await readLayers(file, true);
  const bounds = screenBounds(findScreen(layers), findHardware(layers, true));
  return bounds?.width === size.width && bounds.height === size.height;
}

function findScreen(layers: PsdLayerLike[]) {
  return (
    layers.find((layer) => /^screen(?:\s*:|$)/i.test(layer.name ?? "")) ??
    layers.find((layer) => /^placeholder$/i.test(layer.name ?? ""))
  );
}

function findHardware(layers: PsdLayerLike[], metadataOnly = false) {
  return (
    layers.find((layer) => /^hardware$/i.test(layer.name ?? "")) ??
    layers.find((layer) => /hardware|frame|bezel/i.test(layer.name ?? "")) ??
    // iPad/iMac/Studio Display PSDs name the hardware layer after the device —
    // fall back to any non-Screen layer that has both image data and a raster mask.
    layers.find(
      (layer) =>
        (metadataOnly || !!layer.imageData) &&
        (metadataOnly ? !!layer.mask : !!layer.mask?.imageData) &&
        !/screen|placeholder/i.test(layer.name ?? ""),
    )
  );
}

export async function parseFrameFromPsd(file: File): Promise<LoadedFrame> {
  const layers = await readLayers(file, false);
  const screen = findScreen(layers);
  const hardware = findHardware(layers);
  const statusBar = findStatusBarLayer(layers);

  if (!hardware?.imageData) {
    throw new Error("PSD needs a Hardware or frame layer");
  }

  // iPhone-style: Screen layer carries the raster mask (white = show screenshot).
  // MacBook-style: Hardware layer carries the raster mask (white = show hardware, so invert for screenshot).
  const maskFromHardware = !screen?.mask?.imageData && !!hardware.mask?.imageData;
  const maskLayer = screen?.mask?.imageData
    ? screen.mask
    : hardware.mask?.imageData
      ? hardware.mask
      : null;

  const hwLeft = hardware.left ?? 0;
  const hwTop = hardware.top ?? 0;

  const bounds = screenBounds(screen, hardware);
  if (!bounds || (!maskLayer?.imageData && !screen?.imageData)) {
    throw new Error("PSD needs a Screen layer or a Hardware layer with a raster mask");
  }

  const frameCanvas = imageDataToCanvas(hardware.imageData);
  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = bounds.width;
  maskCanvas.height = bounds.height;
  const maskContext = maskCanvas.getContext("2d");
  if (!maskContext) {
    throw new Error("Canvas 2D context is unavailable");
  }

  if (maskLayer?.imageData) {
    const source = maskLayer.imageData;
    const x = bounds.left - (maskLayer.left ?? 0);
    const y = bounds.top - (maskLayer.top ?? 0);
    const maskData = maskContext.createImageData(bounds.width, bounds.height);
    maskData.data.fill(255);
    // Copy only the display area, preserving camera cutouts and antialiased edges.
    let target = 3;
    for (let row = 0; row < bounds.height; row++) {
      let index = ((row + y) * source.width + x) * 4;
      for (let col = 0; col < bounds.width; col++) {
        maskData.data[target] = maskFromHardware ? 255 - source.data[index] : source.data[index];
        index += 4;
        target += 4;
      }
    }
    maskContext.putImageData(maskData, 0, 0);
  } else {
    // Apple TV uses a rectangular Screen without a mask.
    maskContext.fillStyle = "#fff";
    maskContext.fillRect(0, 0, bounds.width, bounds.height);
  }
  const maskBitmap = await createImageBitmap(maskCanvas);

  const [frameBitmap, statusBarBitmap] = await Promise.all([
    createImageBitmap(frameCanvas),
    statusBar?.imageData ? createImageBitmap(imageDataToCanvas(statusBar.imageData)) : undefined,
  ]);
  const asset: FrameAsset = {
    id: `custom-${crypto.randomUUID()}`,
    name: file.name.replace(/\.[^.]+$/, ""),
    color: "PSD",
    width: hardware.imageData.width,
    height: hardware.imageData.height,
    screen: {
      left: bounds.left - hwLeft,
      top: bounds.top - hwTop,
      width: bounds.width,
      height: bounds.height,
    },
    ...(statusBar?.imageData
      ? {
          statusBar: {
            left: (statusBar.left ?? 0) - hwLeft,
            top: (statusBar.top ?? 0) - hwTop,
            width: statusBar.imageData.width,
            height: statusBar.imageData.height,
          },
        }
      : {}),
  };

  return {
    asset,
    frameImage: frameBitmap,
    maskImage: maskBitmap,
    statusBarImage: statusBarBitmap,
  };
}

function flattenLayers(layers: PsdLayerLike[]): PsdLayerLike[] {
  const result: PsdLayerLike[] = [];
  for (const layer of layers) {
    result.push(layer);
    if (layer.children) {
      result.push(...flattenLayers(layer.children));
    }
  }
  return result;
}

function findStatusBarLayer(layers: PsdLayerLike[]): PsdLayerLike | undefined {
  return layers.find((layer) => /^status\s*bar$/i.test(layer.name ?? ""));
}

function imageDataToCanvas(imageData: ImageData) {
  const canvas = document.createElement("canvas");
  canvas.width = imageData.width;
  canvas.height = imageData.height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D context is unavailable");
  }
  context.putImageData(imageData, 0, 0);
  return canvas;
}
