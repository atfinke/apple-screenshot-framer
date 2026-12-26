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
    setProgress("Checking imported bezels…");
    try {
      for (const option of options) {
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
      setError(
        "No matching PSD found. Import a bezel for " +
          selected.width +
          " × " +
          selected.height +
          " px or switch to a built-in frame.",
      );
    } finally {
      active.current = false;
      setProgress("");
    }
  }

  async function importFiles(input: File[] | DataTransfer) {
    if (active.current || exporting) return;
    active.current = true;
    setProgress("Reading files…");
    setError("");
    try {
      const files = Array.isArray(input) ? input : await getFilesFromDataTransfer(input);
      const psds = files.filter(isPsdFile).map(makeBezelFileOption);
      const images = files.filter(isScreenshotFile);
      const errors: string[] = [];
      if (psds.length) {
        setOfficial(true);
        const incoming = mergeBezelFileOptions([], psds);
        setOptions((current) => mergeBezelFileOptions(current, incoming));
        const orientation = selected && selected.width > selected.height ? /landscape/i : /portrait/i;
        const option = incoming.find((f) => orientation.test(f.label)) ?? incoming[0];
        setProgress("Loading bezel…");
        try {
          await loadBezel(option);
        } catch {
          errors.push(
            "Couldn’t load “" +
              option.file.name +
              "”. Choose a bezel PSD from Apple’s Photoshop folder.",
          );
        }
      }
      if (!images.length && !psds.length) {
        errors.push(
          files.some((f) => /\.dmg$/i.test(f.name))
            ? "Open the DMG on a Mac, then drop the PSD files from its Photoshop folder here."
            : "Choose PNG or JPG screenshots, or an Apple bezel PSD.",
        );
      }
      let first = true;
      for (const [index, file] of images.entries()) {
        setProgress("Adding " + (index + 1) + " of " + images.length + "…");
        try {
          const shot = await loadBitmapFromFile(file);
          bitmaps.current.add(shot);
          setShots((current) => [...current, shot]);
          if (first) select(shot.id);
          first = false;
        } catch {
          errors.push("Couldn’t open “" + file.name + "”. Try a different PNG or JPG.");
        }
      }
      setError(errors.join(" "));
    } catch {
      setError("Couldn’t read these files. Try choosing them individually.");
    } finally {
      active.current = false;
      setProgress("");
    }
  }

  const onPaste = useEffectEvent((event: ClipboardEvent) => {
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
    importFiles,
    findMatch,
    progress,
    error,
    setError,
    busy,
  };
}
