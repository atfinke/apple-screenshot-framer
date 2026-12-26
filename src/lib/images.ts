import type { FrameAsset, ScreenshotSize } from "./rendering";

type PsdLayerLike = {
  right?: number;
  bottom?: number;
  name?: string;
  left?: number;
  top?: number;
  children?: PsdLayerLike[];
  imageData?: ImageData;
  mask?: {
    right?: number;
    bottom?: number;
    left?: number;
    top?: number;
    imageData?: ImageData;
  };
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

// Inspect the mask geometry without decoding full-resolution layer pixels.
export async function matchesScreen(file: File, size: ScreenshotSize) {
  const layers = await readLayers(file, true);
  const screen = findScreen(layers);
  const hardware = findHardware(layers, true);
  const bounds = screen?.mask ?? hardware?.mask ?? screen;
  if (!bounds) return false;
  return (
    (bounds.right ?? 0) - (bounds.left ?? 0) === size.width &&
    (bounds.bottom ?? 0) - (bounds.top ?? 0) === size.height
  );
}

function findScreen(layers: PsdLayerLike[]) {
  return (
    layers.find((layer) => /^screen$/i.test(layer.name ?? "")) ??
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

  const frameCanvas = document.createElement("canvas");
  frameCanvas.width = hardware.imageData.width;
  frameCanvas.height = hardware.imageData.height;
  const frameContext = frameCanvas.getContext("2d");
  if (!frameContext) {
    throw new Error("Canvas 2D context is unavailable");
  }
  frameContext.putImageData(hardware.imageData, 0, 0);

  let maskBitmap: ImageBitmap;
  let screenLeft: number;
  let screenTop: number;
  let screenWidth: number;
  let screenHeight: number;

  if (maskLayer?.imageData) {
    // Raster-mask path: iPhone/MacBook/iPad/iMac/Studio Display
    const sourceMask = maskLayer.imageData;
    const maskCanvas = document.createElement("canvas");
    maskCanvas.width = sourceMask.width;
    maskCanvas.height = sourceMask.height;
    const maskContext = maskCanvas.getContext("2d");
    if (!maskContext) {
      throw new Error("Canvas 2D context is unavailable");
    }
    const maskData = maskContext.createImageData(sourceMask.width, sourceMask.height);
    for (let index = 0; index < sourceMask.data.length; index += 4) {
      const alpha = maskFromHardware ? 255 - sourceMask.data[index] : sourceMask.data[index];
      maskData.data[index] = 255;
      maskData.data[index + 1] = 255;
      maskData.data[index + 2] = 255;
      maskData.data[index + 3] = alpha;
    }
    maskContext.putImageData(maskData, 0, 0);
    maskBitmap = await createImageBitmap(maskCanvas);
    screenLeft = (maskLayer.left ?? 0) - hwLeft;
    screenTop = (maskLayer.top ?? 0) - hwTop;
    screenWidth = sourceMask.width;
    screenHeight = sourceMask.height;
  } else if (screen?.imageData) {
    // No-mask path: Apple TV — Screen layer position + dimensions define the screen rect.
    // Composite uses a solid white mask (screenshot fills the rect, no clipping needed).
    screenLeft = (screen.left ?? 0) - hwLeft;
    screenTop = (screen.top ?? 0) - hwTop;
    screenWidth = screen.imageData.width;
    screenHeight = screen.imageData.height;
    const maskCanvas = document.createElement("canvas");
    maskCanvas.width = screenWidth;
    maskCanvas.height = screenHeight;
    const maskContext = maskCanvas.getContext("2d");
    if (!maskContext) {
      throw new Error("Canvas 2D context is unavailable");
    }
    maskContext.fillStyle = "#fff";
    maskContext.fillRect(0, 0, screenWidth, screenHeight);
    maskBitmap = await createImageBitmap(maskCanvas);
  } else {
    throw new Error("PSD needs a Screen layer or a Hardware layer with a raster mask");
  }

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
      left: screenLeft,
      top: screenTop,
      width: screenWidth,
      height: screenHeight,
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
