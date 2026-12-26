export type FrameAsset = {
  id: string;
  name: string;
  color: string;
  width: number;
  height: number;
  screen: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  statusBar?: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
};

export function frameSupportsStatusBar(frame: FrameAsset) {
  return Boolean(frame.statusBar);
}

export type ScreenshotFitsFrameInput = {
  screenshotWidth: number;
  screenshotHeight: number;
  frame: FrameAsset;
};

export function screenshotFitsFrame(input: ScreenshotFitsFrameInput) {
  return (
    input.screenshotWidth === input.frame.screen.width &&
    input.screenshotHeight === input.frame.screen.height
  );
}

export type ScreenshotSize = {
  width: number;
  height: number;
};

export type GetMismatchedScreenshotCountInput = {
  frame: FrameAsset;
  screenshots: ScreenshotSize[];
};

export function getMismatchedScreenshotCount(input: GetMismatchedScreenshotCountInput) {
  return input.screenshots.filter(
    (screenshot) =>
      !screenshotFitsFrame({
        screenshotWidth: screenshot.width,
        screenshotHeight: screenshot.height,
        frame: input.frame,
      }),
  ).length;
}

export type ExactFrameScene = {
  frame: FrameAsset;
  screenshot: CanvasImageSource;
  screenshotWidth: number;
  screenshotHeight: number;
  frameImage: CanvasImageSource;
  maskImage: CanvasImageSource;
  statusBarImage?: CanvasImageSource;
  includeStatusBar?: boolean;
};

export function renderExactFrameToCanvas(canvas: HTMLCanvasElement, scene: ExactFrameScene) {
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is unavailable");
  }

  if (canvas.width !== scene.frame.width || canvas.height !== scene.frame.height) {
    canvas.width = scene.frame.width;
    canvas.height = scene.frame.height;
  } else {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(scene.frameImage, 0, 0, scene.frame.width, scene.frame.height);

  if (
    !screenshotFitsFrame({
      screenshotWidth: scene.screenshotWidth,
      screenshotHeight: scene.screenshotHeight,
      frame: scene.frame,
    })
  ) {
    return;
  }

  const clippedScreenshot = document.createElement("canvas");
  clippedScreenshot.width = scene.frame.screen.width;
  clippedScreenshot.height = scene.frame.screen.height;
  const clippedContext = clippedScreenshot.getContext("2d");
  if (!clippedContext) {
    throw new Error("Canvas 2D context is unavailable");
  }

  clippedContext.drawImage(
    scene.screenshot,
    0,
    0,
    scene.frame.screen.width,
    scene.frame.screen.height,
  );
  clippedContext.globalCompositeOperation = "destination-in";
  clippedContext.drawImage(
    scene.maskImage,
    0,
    0,
    scene.frame.screen.width,
    scene.frame.screen.height,
  );
  ctx.drawImage(clippedScreenshot, scene.frame.screen.left, scene.frame.screen.top);
  clippedScreenshot.width = 0;

  if (scene.includeStatusBar && scene.statusBarImage && scene.frame.statusBar) {
    ctx.drawImage(
      scene.statusBarImage,
      scene.frame.statusBar.left,
      scene.frame.statusBar.top,
      scene.frame.statusBar.width,
      scene.frame.statusBar.height,
    );
  }
}
