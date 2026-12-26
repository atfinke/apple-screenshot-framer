import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  getFilesFromDataTransfer,
  isPsdFile,
  isScreenshotFile,
  makeBezelFileOption,
  mergeBezelFileOptions,
  type BezelFileOption,
} from "./lib/files";
import {
  matchesScreen,
  loadBitmapFromFile,
  parseFrameFromPsd,
  type LoadedFrame,
  type ScreenshotItem,
} from "./lib/images";
import { isAngledDuo, preferredBezel } from "./lib/frameSources";

function closeShot(item: ScreenshotItem) {
  URL.revokeObjectURL(item.url);
  item.source.close();
}

function closeFrame(frame: LoadedFrame) {
  frame.frameImage.close();
  frame.maskImage.close();
  frame.statusBarImage?.close();
}

export function useImports(exporting: boolean) {
  const [shots, setShots] = useState<ScreenshotItem[]>([]);
  const [selectedId, select] = useState("");
  const [options, setOptions] = useState<BezelFileOption[]>([]);
  const [bezel, setBezel] = useState<{ frame: LoadedFrame; id: string } | null>(null);
  const [sourceId, setSourceId] = useState("");
  const [official, setOfficial] = useState(false);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const active = useRef(false);
  const bitmaps = useRef(new Set<ScreenshotItem>());
  const frames = useRef(new Map<string, LoadedFrame>());
  const selected = shots.find((s) => s.id === selectedId) ?? shots[0];
  const busy = exporting || !!progress;
  useEffect(() => {
    const images = bitmaps.current;
    const cache = frames.current;
    return () => {
      images.forEach(closeShot);
      cache.forEach(closeFrame);
    };
  }, []);
  function remove(items: ScreenshotItem[]) {
    const next = shots.filter((item) => !items.includes(item));
    if (items.includes(selected))
      select(next[Math.min(shots.indexOf(selected), next.length - 1)]?.id ?? "");
    for (const item of items) {
      closeShot(item);
      bitmaps.current.delete(item);
    }
    setShots(next);
    setError("");
  }

  async function loadBezel(option: BezelFileOption) {
    const cache = frames.current;
    const frame = cache.get(option.id) ?? (await parseFrameFromPsd(option.file));
    cache.delete(option.id);
    cache.set(option.id, frame);
    // A single decoded PSD can occupy tens of MB.
    if (cache.size > 3) {
      const oldest = Array.from(cache.keys())[0];
      closeFrame(cache.get(oldest)!);
      cache.delete(oldest);
    }
    setBezel({ frame, id: option.id });
  }

  async function findMatch() {
    if (!selected || active.current || exporting) return;
    active.current = true;
    setError("");
    setProgress("Matching…");
    try {
      // Check the chosen model first when several devices share a resolution.
      const preferred = preferredBezel(options, sourceId, selected);
      const candidates = preferred ? [preferred, ...options.filter((o) => o !== preferred)] : options;
      for (const option of candidates) {
        if (option.id === bezel?.id) continue;
        try {
          const known = frames.current.get(option.id)?.asset.screen;
          const matched = known
            ? known.width === selected.width && known.height === selected.height
            : await matchesScreen(option.file, selected);
          if (matched) {
            await loadBezel(option);
            return;
          }
        } catch {
          // An unreadable file shouldn't prevent trying the remaining bezels.
          continue;
        }
      }
      setError(`No matching PSD for ${selected.width} × ${selected.height} px.`);
    } finally {
      active.current = false;
      setProgress("");
    }
  }

  async function importFiles(input: File[] | DataTransfer) {
    if (active.current || exporting) return;
    active.current = true;
    setProgress("Opening…");
    setError("");
    try {
      const files = Array.isArray(input) ? input : await getFilesFromDataTransfer(input);
      const psds = files
        .filter((file) => isPsdFile(file) && !isAngledDuo(file.name))
        .map(makeBezelFileOption);
      const images = files.filter(isScreenshotFile);
      const errors: string[] = [];
      if (!psds.length && files.some((f) => isPsdFile(f) && isAngledDuo(f.name))) {
        errors.push("Choose a fully open or closed iPhone Duo PSD.");
      } else if (!images.length && !psds.length) {
        errors.push(
          files.some((f) => /\.dmg$/i.test(f.name))
            ? "Open the DMG on a Mac and import the PSDs."
            : "Choose PNG, JPG or PSD files.",
        );
      }
      let firstShot: ScreenshotItem | undefined;
      for (const [index, file] of images.entries()) {
        setProgress("Adding " + (index + 1) + " of " + images.length + "…");
        try {
          const shot = await loadBitmapFromFile(file);
          bitmaps.current.add(shot);
          setShots((current) => [...current, shot]);
          if (!firstShot) {
            firstShot = shot;
            select(shot.id);
          }
        } catch {
          errors.push("Couldn’t open “" + file.name + "”.");
        }
      }
      if (psds.length) {
        setOfficial(true);
        const incoming = mergeBezelFileOptions([], psds);
        setOptions((current) => mergeBezelFileOptions(current, incoming));
        const option = preferredBezel(incoming, sourceId, firstShot ?? selected);
        setProgress("Opening PSD…");
        try {
          await loadBezel(option);
        } catch {
          errors.push("Couldn’t load “" + option.file.name + "”. Choose an Apple bezel PSD.");
        }
      }
      setError(errors.length > 1 ? errors.length + " files couldn’t be opened." : (errors[0] ?? ""));
    } catch {
      setError("Couldn’t read these files. Try choosing them individually.");
    } finally {
      active.current = false;
      setProgress("");
    }
  }

  const onPaste = useEffectEvent((event: ClipboardEvent) => {
    if (document.querySelector("dialog[open]")) return;
    const files = Array.from(event.clipboardData?.files ?? []).filter(isScreenshotFile);
    if (files.length) {
      event.preventDefault();
      void importFiles(files);
    }
  });
  useEffect(() => {
    const paste = (event: ClipboardEvent) => onPaste(event);
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, []);
  return {
    shots,
    selected,
    select,
    remove,
    options,
    bezel,
    official,
    setOfficial,
    sourceId,
    setSourceId,
    importFiles,
    findMatch,
    progress,
    error,
    setError,
    busy,
  };
}
