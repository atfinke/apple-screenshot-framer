import {
  Download,
  ExternalLink,
  ImagePlus,
  Layers,
  MonitorSmartphone,
  Upload,
  X,
  type LucideIcon,
} from "lucide-react";
import { zipSync } from "fflate";
import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";

function useDeferredFlag(delayMs: number) {
  const [flag, setFlag] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const begin = useCallback(() => {
    timer.current = setTimeout(() => setFlag(true), delayMs);
  }, [delayMs]);
  const end = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    setFlag(false);
  }, []);
  return [flag, begin, end] as const;
}

import { DEFAULT_EXPORT_FORMAT, getExportKind, getUniqueExportName } from "./lib/exporting";
import {
  APPLE_BEZEL_SOURCES,
  DEFAULT_APPLE_BEZEL_SOURCE_ID,
  FRAME_SETUP_STEPS,
  getAppleBezelSource,
} from "./lib/frameSources";
import {
  loadBitmapFromFile,
  parseFrameFromPsd,
  type LoadedFrame,
  type ScreenshotItem,
} from "./lib/images";
import {
  frameSupportsStatusBar,
  getMismatchedScreenshotCount,
  renderExactFrameToCanvas,
  screenshotFitsFrame,
} from "./lib/rendering";

type BezelFileOption = {
  id: string;
  label: string;
  file: File;
};

type FileSystemEntryLike = {
  isDirectory: boolean;
  isFile: boolean;
  name: string;
};

type FileSystemFileEntryLike = FileSystemEntryLike & {
  file: (success: (file: File) => void, failure?: (error: DOMException) => void) => void;
};

type FileSystemDirectoryEntryLike = FileSystemEntryLike & {
  createReader: () => {
    readEntries: (
      success: (entries: FileSystemEntryLike[]) => void,
      failure?: (error: DOMException) => void,
    ) => void;
  };
};

const PSD_ACCEPT = ".psd,application/octet-stream,image/vnd.adobe.photoshop";
const SCREENSHOT_ACCEPT = "image/png,image/jpeg";

function App() {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const screenshotFileInputRef = useRef<HTMLInputElement | null>(null);
  const bezelFileInputRef = useRef<HTMLInputElement | null>(null);
  const exportBlobCacheRef = useRef<Map<string, Blob>>(new Map());
  const frameCacheRef = useRef<Map<string, LoadedFrame>>(new Map());
  const cacheWarmRunIdRef = useRef(0);
  const [screenshots, setScreenshots] = useState<ScreenshotItem[]>([]);
  const [selectedScreenshotId, setSelectedScreenshotId] = useState<string | null>(null);
  const [activeFrame, setActiveFrame] = useState<LoadedFrame | null>(null);
  const [bezelFiles, setBezelFiles] = useState<BezelFileOption[]>([]);
  const [selectedBezelFileId, setSelectedBezelFileId] = useState("");
  const [appleBezelSourceId, setAppleBezelSourceId] = useState(DEFAULT_APPLE_BEZEL_SOURCE_ID);
  const [includeStatusBar, setIncludeStatusBar] = useState(false);
  const [screenshotImportError, setScreenshotImportError] = useState("");
  const [bezelImportError, setBezelImportError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isDraggingBezels, setIsDraggingBezels] = useState(false);
  const [isDraggingCanvas, setIsDraggingCanvas] = useState(false);
  const [isImporting, beginImporting, endImporting] = useDeferredFlag(500);
  const [isExporting, beginExporting, endExporting] = useDeferredFlag(500);

  const selectedScreenshot =
    screenshots.find((item) => item.id === selectedScreenshotId) ?? screenshots[0] ?? null;
  const selectedAppleBezelSource = getAppleBezelSource(appleBezelSourceId);
  const mismatchedScreenshots = activeFrame
    ? screenshots.filter(
        (screenshot) =>
          !screenshotFitsFrame({
            screenshotWidth: screenshot.width,
            screenshotHeight: screenshot.height,
            frame: activeFrame.asset,
          }),
      )
    : [];
  const selectedScreenshotFits =
    selectedScreenshot && activeFrame
      ? screenshotFitsFrame({
          screenshotWidth: selectedScreenshot.width,
          screenshotHeight: selectedScreenshot.height,
          frame: activeFrame.asset,
        })
      : false;
  const activeFrameSupportsStatusBar = Boolean(
    activeFrame && frameSupportsStatusBar(activeFrame.asset),
  );
  const canSelectBezelFile = bezelFiles.length > 0 && !isImporting;
  const canImportScreenshots = Boolean(activeFrame) && !isImporting;

  const renderFramedScreenshot = useCallback(
    (canvas: HTMLCanvasElement, screenshot: ScreenshotItem) => {
      if (!activeFrame) {
        return;
      }
      renderExactFrameToCanvas(canvas, {
        frame: activeFrame.asset,
        screenshot: screenshot.source,
        screenshotWidth: screenshot.width,
        screenshotHeight: screenshot.height,
        frameImage: activeFrame.frameImage,
        maskImage: activeFrame.maskImage,
        statusBarImage: activeFrame.statusBarImage,
        includeStatusBar: includeStatusBar && activeFrameSupportsStatusBar,
      });
    },
    [activeFrame, activeFrameSupportsStatusBar, includeStatusBar],
  );

  const getExportCacheKey = useCallback(
    (screenshot: ScreenshotItem) => {
      const statusBarKey =
        includeStatusBar && activeFrameSupportsStatusBar ? "status-on" : "status-off";
      return `${activeFrame?.asset.id ?? "no-frame"}::${statusBarKey}::${screenshot.id}`;
    },
    [activeFrame?.asset.id, activeFrameSupportsStatusBar, includeStatusBar],
  );

  const renderScreenshotToBlob = useCallback(
    async (screenshot: ScreenshotItem) => {
      if (!activeFrame) {
        throw new Error("No frame selected");
      }

      const cacheKey = getExportCacheKey(screenshot);
      const cached = exportBlobCacheRef.current.get(cacheKey);
      if (cached) {
        return cached;
      }

      const canvas = document.createElement("canvas");
      renderFramedScreenshot(canvas, screenshot);
      const blob = await canvasToPngBlob(canvas);
      exportBlobCacheRef.current.set(cacheKey, blob);
      return blob;
    },
    [activeFrame, getExportCacheKey, renderFramedScreenshot],
  );

  // useCallback because this is a dependency of two useEffect hooks below
  const importScreenshotFiles = useCallback(async (files: File[]) => {
    if (!activeFrame) {
      setScreenshotImportError("Import Bezel PSDs First");
      return;
    }

    const imageFiles = files.filter(isScreenshotFile);
    if (!imageFiles.length) {
      if (files.length > 0) {
        setScreenshotImportError("Only PNG and JPEG images are supported.");
      }
      return;
    }

    beginImporting();
    try {
      let selectedFirstImport = false;
      let rejectedCount = 0;
      for (const file of imageFiles) {
        const loaded = await loadBitmapFromFile(file);
        if (
          !screenshotFitsFrame({
            screenshotWidth: loaded.width,
            screenshotHeight: loaded.height,
            frame: activeFrame.asset,
          })
        ) {
          rejectedCount += 1;
          URL.revokeObjectURL(loaded.url);
          loaded.source.close();
          await yieldToBrowser();
          continue;
        }

        setScreenshots((current) => [...current, loaded]);
        if (!selectedFirstImport) {
          setSelectedScreenshotId(loaded.id);
          selectedFirstImport = true;
        }
        await yieldToBrowser();
      }
      setScreenshotImportError(
        rejectedCount
          ? `Rejected ${rejectedCount} wrong-size ${rejectedCount === 1 ? "screenshot" : "screenshots"}. Required ${activeFrame.asset.screen.width} x ${activeFrame.asset.screen.height}.`
          : "",
      );
    } catch (error) {
      console.error(error);
      setScreenshotImportError(error instanceof Error ? error.message : "Failed to import screenshots");
    } finally {
      endImporting();
    }
  }, [activeFrame]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    if (!activeFrame) {
      canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    if (!selectedScreenshot) {
      canvas.width = activeFrame.asset.width;
      canvas.height = activeFrame.asset.height;
      return;
    }
    renderFramedScreenshot(canvas, selectedScreenshot);
  }, [activeFrame, renderFramedScreenshot, selectedScreenshot]);

  useEffect(() => {
    const cache = frameCacheRef.current;
    return () => {
      for (const frame of cache.values()) {
        frame.frameImage.close();
        frame.maskImage.close();
        frame.statusBarImage?.close();
      }
    };
  }, []);

  useEffect(() => {
    exportBlobCacheRef.current.clear();
  }, [activeFrame?.asset.id, activeFrameSupportsStatusBar, includeStatusBar]);

  useEffect(() => {
    if (!activeFrame || screenshots.length === 0) {
      return;
    }

    // Captured for TypeScript narrowing — activeFrame can change between await points
    const frame = activeFrame;
    const queueId = (cacheWarmRunIdRef.current += 1);
    let cancelled = false;

    async function warmRenderCache() {
      for (const screenshot of screenshots) {
        if (cancelled || queueId !== cacheWarmRunIdRef.current) {
          return;
        }
        if (
          !screenshotFitsFrame({
            screenshotWidth: screenshot.width,
            screenshotHeight: screenshot.height,
            frame: frame.asset,
          }) ||
          exportBlobCacheRef.current.has(getExportCacheKey(screenshot))
        ) {
          continue;
        }

        await yieldToBrowser();
        if (cancelled || queueId !== cacheWarmRunIdRef.current) {
          return;
        }
        await renderScreenshotToBlob(screenshot);
        await yieldToBrowser();
      }
    }

    void warmRenderCache();
    return () => {
      cancelled = true;
    };
  }, [activeFrame, getExportCacheKey, renderScreenshotToBlob, screenshots]);

  async function importBezelFiles(files: File[]) {
    const importedPsdFiles = files.filter(isPsdFile).map(makeBezelFileOption);
    if (!importedPsdFiles.length) {
      if (files.length > 0) {
        setBezelImportError("Only PSD files are supported.");
      }
      return;
    }

    const nextBezelFiles = mergeBezelFileOptions(bezelFiles, importedPsdFiles);
    const selectedBezelFileStillExists = nextBezelFiles.some(
      (file) => file.id === selectedBezelFileId,
    );
    setBezelFiles(nextBezelFiles);
    if (!selectedBezelFileStillExists) {
      setSelectedBezelFileId("");
    }
    const portraitFiles = importedPsdFiles.filter((f) =>
      f.label.toLowerCase().includes("portrait"),
    );
    const defaultFile = [...(portraitFiles.length ? portraitFiles : importedPsdFiles)].sort(
      compareBezelFiles,
    )[0];
    await importPsdFrameFromOption(defaultFile);
  }

  async function importDroppedBezels(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setIsDraggingBezels(false);
    await importBezelFiles(await getFilesFromDataTransfer(event.dataTransfer));
  }

  async function selectBezelFile(id: string) {
    const option = bezelFiles.find((file) => file.id === id);
    if (option) {
      await importPsdFrameFromOption(option);
    }
  }

  async function importPsdFrameFromOption(option: BezelFileOption) {
    beginImporting();
    setBezelImportError("");
    try {
      let frame = frameCacheRef.current.get(option.id);
      if (!frame) {
        frame = await parseFrameFromPsd(option.file);
        frameCacheRef.current.set(option.id, frame);
      }
      if (applyLoadedFrame(frame)) {
        setSelectedBezelFileId(option.id);
      }
    } catch (error) {
      console.error(error);
      setBezelImportError(error instanceof Error ? error.message : "Failed to import bezel");
    } finally {
      endImporting();
    }
  }

  function applyLoadedFrame(frame: LoadedFrame) {
    const mismatchCount = getMismatchedScreenshotCount({
      frame: frame.asset,
      screenshots,
    });
    if (mismatchCount > 0 && !confirmFrameChange(frame.asset, mismatchCount)) {
      return false;
    }

    if (mismatchCount > 0) {
      clearScreenshots();
    }

    setActiveFrame(frame);
    setScreenshotImportError("");
    return true;
  }

  function confirmFrameChange(frame: LoadedFrame["asset"], mismatchCount: number) {
    const screenshotLabel = mismatchCount === 1 ? "screenshot" : "screenshots";
    return window.confirm(
      `This bezel requires screenshots sized ${frame.screen.width} x ${frame.screen.height}. ` +
        `${mismatchCount} current ${screenshotLabel} will not match. ` +
        "Clear existing screenshots and switch bezels? Cancel keeps the current bezel.",
    );
  }

  async function exportScreenshots() {
    if (!screenshots.length || !activeFrame || mismatchedScreenshots.length > 0) {
      return;
    }
    beginExporting();
    try {
      const exportKind = getExportKind(screenshots.length);
      const usedNames = new Set<string>();

      if (exportKind === "png") {
        const screenshot = screenshots[0];
        const blob = await renderScreenshotToBlob(screenshot);
        downloadBlob(
          blob,
          getUniqueExportName({
            screenshot,
            frame: activeFrame.asset,
            usedNames,
            extension: DEFAULT_EXPORT_FORMAT,
          }),
        );
        return;
      }

      const zipEntries: Record<string, Uint8Array> = {};
      for (const screenshot of screenshots) {
        await yieldToBrowser();
        const blob = await renderScreenshotToBlob(screenshot);
        const entryName = getUniqueExportName({
          screenshot,
          frame: activeFrame.asset,
          usedNames,
          extension: DEFAULT_EXPORT_FORMAT,
        });
        zipEntries[entryName] = new Uint8Array(await blob.arrayBuffer());
        await yieldToBrowser();
      }

      const zipped = zipSync(zipEntries);
      const zipBuffer = new ArrayBuffer(zipped.byteLength);
      new Uint8Array(zipBuffer).set(zipped);
      downloadBlob(new Blob([zipBuffer], { type: "application/zip" }), "apple-screenshot-framer-export.zip");
    } catch (error) {
      console.error(error);
    } finally {
      endExporting();
    }
  }

  function removeScreenshot(id: string) {
    deleteRenderedScreenshot(id, exportBlobCacheRef.current);
    setScreenshots((current) => {
      const next = current.filter((item) => item.id !== id);
      const removed = current.find((item) => item.id === id);
      if (removed) {
        if (removed.url.startsWith("blob:")) {
          URL.revokeObjectURL(removed.url);
        }
        removed.source.close();
      }
      if (selectedScreenshotId === id) {
        setSelectedScreenshotId(next[0]?.id ?? null);
      }
      return next;
    });
  }

  function clearScreenshots() {
    exportBlobCacheRef.current.clear();
    setScreenshotImportError("");
    setSelectedScreenshotId(null);
    setScreenshots((current) => {
      for (const screenshot of current) {
        if (screenshot.url.startsWith("blob:")) {
          URL.revokeObjectURL(screenshot.url);
        }
        screenshot.source.close();
      }
      return [];
    });
  }

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="flex h-14 items-center justify-between border-b border-border bg-background/95 px-5">
        <div className="flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-md border border-border bg-card">
            <MonitorSmartphone className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold leading-none">Apple Screenshot Framer</h1>
            <p className="mt-1 text-xs text-muted-foreground">Free Apple Screenshot Framing</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <a
            className="btn btn-secondary"
            href="https://github.com/atfinke/apple-screenshot-framer"
            rel="noreferrer"
            target="_blank"
          >
            <ExternalLink className="h-4 w-4" />
            GitHub
          </a>
          <button
            className="btn btn-primary"
            type="button"
            disabled={
              !screenshots.length ||
              !activeFrame ||
              isExporting ||
              isImporting ||
              mismatchedScreenshots.length > 0
            }
            onClick={() => void exportScreenshots()}
          >
            <Download className="h-4 w-4" />
            Download
          </button>
        </div>
      </header>

      <section className="app-grid">
        <aside className="border-r border-border bg-sidebar p-4">
          <input
            ref={bezelFileInputRef}
            className="hidden"
            type="file"
            multiple
            accept={PSD_ACCEPT}
            onChange={(event) => {
              void importBezelFiles(Array.from(event.currentTarget.files ?? []));
              event.currentTarget.value = "";
            }}
          />
          <section>
            <div
              className={`setup-panel${isDraggingBezels ? " setup-panel-active" : ""}`}
              onDragOver={(event) => {
                event.preventDefault();
                setIsDraggingBezels(true);
              }}
              onDragLeave={() => setIsDraggingBezels(false)}
              onDrop={(event) => void importDroppedBezels(event)}
            >
              {FRAME_SETUP_STEPS.map((step, index) => (
                <div className="setup-step" key={step.id}>
                  <div className="setup-step-number">{index + 1}</div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{step.title}</p>
                    {step.description ? (
                      <p className="mt-1 text-xs leading-5 text-muted-foreground">
                        {step.description}
                      </p>
                    ) : null}
                    {step.id === "download-apple" ? (
                      <>
                        <label className="field mt-3">
                          <span>Device</span>
                          <select
                            value={appleBezelSourceId}
                            onChange={(event) => setAppleBezelSourceId(event.currentTarget.value)}
                          >
                            {APPLE_BEZEL_SOURCES.map((source) => (
                              <option key={source.id} value={source.id}>
                                {source.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <a
                          className="btn btn-secondary mt-3 w-full"
                          href={selectedAppleBezelSource.href}
                          rel="noreferrer"
                          target="_blank"
                        >
                          <ExternalLink className="h-4 w-4" />
                          {selectedAppleBezelSource.directDownload
                            ? step.actionLabel
                            : "Open Apple Page"}
                        </a>
                      </>
                    ) : (
                      <>
                        <button
                          className="btn btn-primary mt-3 w-full"
                          type="button"
                          disabled={isImporting}
                          onClick={() => bezelFileInputRef.current?.click()}
                        >
                          <Upload className="h-4 w-4" />
                          {step.actionLabel}
                        </button>
                        <label
                          className={`field mt-3${!canSelectBezelFile ? " field-disabled" : ""}`}
                        >
                          <span>PSD File</span>
                          <select
                            value={selectedBezelFileId}
                            disabled={!canSelectBezelFile}
                            onChange={(event) => void selectBezelFile(event.currentTarget.value)}
                          >
                            {bezelFiles.length ? (
                              <>
                                <option value="" disabled>
                                  Select Imported PSD
                                </option>
                                {bezelFiles.map((file) => (
                                  <option key={file.id} value={file.id}>
                                    {file.label}
                                  </option>
                                ))}
                              </>
                            ) : (
                              <option value="">Import Bezel PSDs First</option>
                            )}
                          </select>
                        </label>
                        <label
                          className={`checkbox-row mt-3${!activeFrameSupportsStatusBar ? " checkbox-row-disabled" : ""}`}
                        >
                          <input
                            type="checkbox"
                            checked={activeFrameSupportsStatusBar && includeStatusBar}
                            disabled={!activeFrameSupportsStatusBar}
                            onChange={(event) => setIncludeStatusBar(event.currentTarget.checked)}
                          />
                          <span>Include Status Bar</span>
                        </label>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {bezelImportError ? (
            <p className="mt-2 text-xs text-amber-700">{bezelImportError}</p>
          ) : null}

          <div
            className={`drop-zone mt-4${isDragging ? " drop-zone-active" : ""}${!canImportScreenshots ? " drop-zone-disabled" : ""}`}
            onDragOver={(event) => {
              event.preventDefault();
              if (canImportScreenshots) {
                setIsDragging(true);
              }
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setIsDragging(false);
              void getFilesFromDataTransfer(event.dataTransfer).then((files) =>
                importScreenshotFiles(files),
              );
            }}
          >
            <input
              ref={screenshotFileInputRef}
              className="hidden"
              type="file"
              accept={SCREENSHOT_ACCEPT}
              multiple
              disabled={!canImportScreenshots}
              onChange={(event) => {
                void importScreenshotFiles(Array.from(event.currentTarget.files ?? []));
                event.currentTarget.value = "";
              }}
            />
            <ImagePlus className="h-7 w-7 text-muted-foreground" />
            <div>
              <p className="text-sm font-medium">Import Screenshots</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {activeFrame
                  ? `Required Size: ${activeFrame.asset.screen.width} x ${activeFrame.asset.screen.height}`
                  : "Import Bezel PSDs First"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Drop PNG or JPEG Files</p>
              {screenshotImportError ? (
                <p className="mt-2 text-xs text-amber-700">{screenshotImportError}</p>
              ) : null}
              {selectedScreenshot && activeFrame && !selectedScreenshotFits ? (
                <p className="mt-2 text-xs text-amber-700">
                  Selected: {selectedScreenshot.width} x {selectedScreenshot.height}
                </p>
              ) : null}
            </div>
            <button
              className="btn btn-secondary w-full"
              type="button"
              disabled={!canImportScreenshots}
              onClick={() => screenshotFileInputRef.current?.click()}
            >
              <Upload className="h-4 w-4" />
              Import Screenshots
            </button>
          </div>

          <div className="mt-4 space-y-2">
            <PanelTitle icon={Layers} title="Screenshots" count={screenshots.length} />
            <div className="space-y-2">
              {screenshots.map((item) => (
                <div
                  className={`thumb-row${item.id === selectedScreenshot?.id ? " thumb-row-active" : ""}`}
                  key={item.id}
                >
                  <button
                    className="thumb-select"
                    type="button"
                    onClick={() => setSelectedScreenshotId(item.id)}
                  >
                    <img alt="" className="h-12 w-7 rounded object-cover" src={item.url} />
                    <span className="min-w-0 flex-1 text-left">
                      <span className="block truncate text-sm font-medium">{item.name}</span>
                    </span>
                  </button>
                  <button
                    aria-label={`Remove ${item.name}`}
                    className="icon-button"
                    type="button"
                    onClick={() => removeScreenshot(item.id)}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </aside>

        <section
          className={`flex min-w-0 bg-muted/30 transition-colors${isDraggingCanvas ? " bg-muted/60" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setIsDraggingCanvas(true);
          }}
          onDragLeave={() => setIsDraggingCanvas(false)}
          onDrop={(event) => {
            event.preventDefault();
            setIsDraggingCanvas(false);
            void getFilesFromDataTransfer(event.dataTransfer).then((files) => {
              if (files.some(isPsdFile)) {
                void importBezelFiles(files);
              } else {
                void importScreenshotFiles(files);
              }
            });
          }}
        >
          <div className="flex flex-1 items-center justify-center overflow-auto p-8">
            {activeFrame ? (
              <div className="preview-shell">
                <canvas ref={previewCanvasRef} className="preview-canvas" />
              </div>
            ) : null}
          </div>
        </section>

      </section>
    </main>
  );
}

function PanelTitle({
  icon: Icon,
  title,
  count,
}: {
  icon: LucideIcon;
  title: string;
  count?: number;
}) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2 text-sm font-medium">
        <Icon className="h-4 w-4 text-muted-foreground" />
        {title}
      </div>
      {typeof count === "number" ? (
        <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground">{count}</span>
      ) : null}
    </div>
  );
}

function isScreenshotFile(file: File) {
  if (file.type === "image/png" || file.type === "image/jpeg") return true;
  const lower = file.name.toLowerCase();
  return lower.endsWith(".png") || lower.endsWith(".jpg") || lower.endsWith(".jpeg");
}

function isPsdFile(file: File) {
  return file.name.toLowerCase().endsWith(".psd");
}

function makeBezelFileOption(file: File): BezelFileOption {
  const relativePath = getRelativePath(file);
  return {
    id: getBezelFileFingerprint(file),
    label: formatBezelFileLabel(relativePath || file.name),
    file,
  };
}

function compareBezelFiles(a: BezelFileOption, b: BezelFileOption) {
  return a.label.localeCompare(b.label);
}

function mergeBezelFileOptions(existing: BezelFileOption[], imported: BezelFileOption[]) {
  const byId = new Map<string, BezelFileOption>();
  for (const file of existing) {
    byId.set(file.id, file);
  }
  for (const file of imported) {
    byId.set(file.id, file);
  }
  return Array.from(byId.values()).sort(compareBezelFiles);
}

function getBezelFileFingerprint(file: File) {
  return `${getRelativePath(file) || file.name}-${file.size}-${file.lastModified}`;
}

function getRelativePath(file: File) {
  return (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? "";
}

function formatBezelFileLabel(path: string) {
  const parts = path.split("/").filter(Boolean);
  return (parts.length > 1 ? parts.slice(1) : parts).join(" / ");
}

async function getFilesFromDataTransfer(dataTransfer: DataTransfer) {
  const entries: FileSystemEntryLike[] = [];
  for (const item of Array.from(dataTransfer.items)) {
    const entry = (
      item as DataTransferItem & {
        webkitGetAsEntry?: () => unknown;
      }
    ).webkitGetAsEntry?.() as FileSystemEntryLike | null | undefined;
    if (entry) {
      entries.push(entry);
    }
  }

  if (!entries.length) {
    return Array.from(dataTransfer.files);
  }

  const nestedFiles = await Promise.all(entries.map((entry) => readDroppedEntry(entry)));
  return nestedFiles.flat();
}

async function readDroppedEntry(entry: FileSystemEntryLike): Promise<File[]> {
  if (entry.isFile) {
    return [await readDroppedFile(entry as FileSystemFileEntryLike)];
  }

  if (!entry.isDirectory) {
    return [];
  }

  const children = await readDroppedDirectory(entry as FileSystemDirectoryEntryLike);
  const nestedFiles = await Promise.all(children.map((child) => readDroppedEntry(child)));
  return nestedFiles.flat();
}

function readDroppedFile(entry: FileSystemFileEntryLike) {
  const { promise, resolve, reject } = Promise.withResolvers<File>();
  entry.file(resolve, reject);
  return promise;
}

function readDroppedDirectory(entry: FileSystemDirectoryEntryLike) {
  const reader = entry.createReader();
  const entries: FileSystemEntryLike[] = [];
  const { promise, resolve, reject } = Promise.withResolvers<FileSystemEntryLike[]>();

  function readNextBatch() {
    reader.readEntries((batch) => {
      if (!batch.length) {
        resolve(entries);
        return;
      }
      entries.push(...batch);
      readNextBatch();
    }, reject);
  }

  readNextBatch();
  return promise;
}

function canvasToPngBlob(canvas: HTMLCanvasElement) {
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

function yieldToBrowser() {
  return new Promise<void>((resolve) => {
    window.setTimeout(resolve, 0);
  });
}

function deleteRenderedScreenshot(id: string, cache: Map<string, Blob>) {
  for (const key of cache.keys()) {
    if (key.endsWith(`::${id}`)) {
      cache.delete(key);
    }
  }
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export default App;
