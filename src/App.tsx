import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleQuestionMark,
  Copy,
  Download,
  ImagePlus,
  ScanSearch,
  Upload,
  X,
} from "lucide-react";
import Controls from "./Controls";
import Preview from "./Preview";
import { useImports } from "./useImports";
import { loadExample } from "./lib/sample";
import { renderPng, save } from "./lib/save";
import { finishes } from "./lib/phone";
import { screenshotFitsFrame } from "./lib/rendering";
import type { Appearance, Device, Shot } from "./lib/composition";

const defaults: Appearance = { padding: 0, shadow: false, background: "Transparent" };

function App() {
  const [appearance, setAppearance] = useState(defaults);
  const [phone, setPhone] = useState<Omit<Device, "psd">>({
    statusBar: false,
    style: "Dynamic Island",
    finish: finishes[0],
  });
  const [example, setExample] = useState<Shot | null>(null);
  const [dragging, setDragging] = useState(false);
  const [focus, setFocus] = useState(false);
  const [progress, setProgress] = useState("");
  const [copied, setCopied] = useState(false);
  const files = useImports(!!progress);
  const { selected, official, bezel, shots, busy, setError } = files;
  const psdInput = useRef<HTMLInputElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const help = useRef<HTMLDialogElement>(null);
  const psd = official && bezel ? bezel.frame : null;
  const device = useMemo(() => ({ ...phone, psd }), [phone, psd]);
  const mismatches = psd
    ? shots
        .filter(
          (s) =>
            !screenshotFitsFrame({
              screenshotWidth: s.width,
              screenshotHeight: s.height,
              frame: psd.asset,
            }),
        )
        .map((s) => s.id)
    : [];
  const fits = selected && !mismatches.includes(selected.id);
  const shot = official ? (psd && fits ? selected : null) : (selected ?? example);
  const batch = shots.length > 1;
  const upload = () => input.current?.click();
  const uploadPsd = () => psdInput.current?.click();
  const currentIndex = shots.indexOf(selected);
  function move(step: number) {
    files.select(shots[(currentIndex + step + shots.length) % shots.length].id);
  }

  useEffect(() => {
    let cancelled = false;
    void loadExample()
      .then((image) => {
        if (!cancelled)
          setExample({ name: "Fuji.png", source: image, width: image.width, height: image.height });
      })
      .catch(() => {
        if (!cancelled) setError("Sample unavailable. Add your own screenshot to start framing.");
      });
    return () => {
      cancelled = true;
    };
  }, [setError]);

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (help.current?.open) return;
    if (e.key === "Escape") setFocus(false);
    if (e.metaKey || e.altKey || e.ctrlKey) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || !batch) return;
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (step) {
      e.preventDefault();
      move(step);
    }
  });
  useEffect(() => {
    const keys = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);

  async function download() {
    if (!shot || busy || mismatches.length) return;
    setError("");
    try {
      await save(batch ? shots : [shot], device, appearance, setProgress);
    } catch {
      setError("Couldn’t export this image. Try less padding or a smaller batch.");
    } finally {
      setProgress("");
    }
  }
  async function copy() {
    if (!shot || busy) return;
    setError("");
    setProgress("Copying…");
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": renderPng(shot, device, appearance) }),
      ]);
      setCopied(true);
    } catch {
      setError("Clipboard unavailable. Allow clipboard access or download the image.");
    } finally {
      setProgress("");
    }
  }

  return (
    <main
      className={focus ? "focus" : ""}
      onDragOver={(e) => {
        e.preventDefault();
        if (e.dataTransfer.types.includes("Files") && !busy) setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget))
          setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void files.importFiles(e.dataTransfer);
      }}
    >
      <header inert={focus}>
        <h1>
          <img src={import.meta.env.BASE_URL + "favicon.svg"} alt="" />
          Screenshot Framer
        </h1>
        <nav>
          <a
            className="github"
            href="https://github.com/atfinke/apple-screenshot-framer"
            target="_blank"
            rel="noreferrer"
            aria-label="GitHub"
            title="GitHub"
          >
            <svg viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 .7a11.6 11.6 0 0 0-3.67 22.61c.58.1.79-.25.79-.56v-2.16c-3.23.7-3.91-1.37-3.91-1.37-.52-1.34-1.29-1.7-1.29-1.7-1.06-.72.08-.71.08-.71 1.17.08 1.78 1.2 1.78 1.2 1.04 1.78 2.73 1.27 3.4.97.1-.75.4-1.27.74-1.56-2.58-.29-5.29-1.29-5.29-5.74 0-1.27.45-2.31 1.2-3.12-.12-.3-.52-1.48.12-3.09 0 0 .98-.31 3.19 1.19A11 11 0 0 1 12 6.27c.99 0 1.97.13 2.9.39 2.21-1.5 3.18-1.19 3.18-1.19.64 1.61.24 2.79.12 3.09.75.81 1.2 1.85 1.2 3.12 0 4.46-2.72 5.44-5.3 5.73.42.36.79 1.07.79 2.16v3.18c0 .31.21.67.8.56A11.6 11.6 0 0 0 12 .7Z" />
            </svg>
          </a>
          <button className="help" aria-label="How to use" onClick={() => help.current?.showModal()}>
            <CircleQuestionMark />
            <span>How to use</span>
          </button>
          <i />
          <button
            className="button copy"
            disabled={busy || !shot}
            onClick={() => void copy()}
            aria-label="Copy PNG"
            title="Copy selected image"
          >
            {copied ? <Check /> : <Copy />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
          <button
            className="button primary"
            title={mismatches.length ? "Resolve screenshot size mismatches to export" : undefined}
            aria-label={batch ? "Export ZIP" : "Export PNG"}
            disabled={!shot || busy || !!mismatches.length}
            onClick={() => void download()}
          >
            <Download />
            Export<span>{batch ? " ZIP" : " PNG"}</span>
          </button>
        </nav>
      </header>
      <input
        ref={input}
        type="file"
        aria-label="Choose screenshots"
        accept="image/png,image/jpeg"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) void files.importFiles(Array.from(e.target.files));
          e.target.value = "";
        }}
      />
      <input
        type="file"
        hidden
        multiple
        ref={psdInput}
        aria-label="Apple bezel files"
        accept=".psd,image/vnd.adobe.photoshop"
        onChange={(e) => {
          if (e.target.files?.length) void files.importFiles(Array.from(e.target.files));
          e.target.value = "";
        }}
      />
      <Controls
        uploadPsd={uploadPsd}
        focus={focus}
        files={files}
        device={device}
        changeDevice={(update) => setPhone((current) => ({ ...current, ...update }))}
        appearance={appearance}
        setAppearance={setAppearance}
        reset={() => setAppearance(defaults)}
        upload={upload}
        mismatches={mismatches}
      />
      <Preview
        shot={shot}
        device={device}
        appearance={appearance}
        focus={focus}
        toggleFocus={() => setFocus((v) => !v)}
        sample={!official && !selected && !!shot}
      >
        {batch && (
          <div className="pager">
            <button title="Previous (←)" aria-label="Previous screenshot" onClick={() => move(-1)}>
              <ChevronLeft />
            </button>
            <span aria-live="polite">
              {currentIndex + 1} / {shots.length}
            </span>
            <button title="Next (→)" aria-label="Next screenshot" onClick={() => move(1)}>
              <ChevronRight />
            </button>
          </div>
        )}
        {official && !psd && (
          <button className="message import" onClick={uploadPsd} disabled={busy}>
            <Upload />
            <strong>Import an Apple bezel</strong>
            <span>Drop a PSD here or browse files</span>
          </button>
        )}
        {psd && !shot && (
          <div className="message on-device">
            <strong>{selected ? "Screenshot size mismatch" : "Add a screenshot"}</strong>
            <p>
              {selected && (
                <>
                  Image · {selected.width} × {selected.height} px
                  <br />
                </>
              )}
              Required · {psd.asset.screen.width} × {psd.asset.screen.height} px
            </p>
            {selected && files.options.length > 1 && (
              <button className="button primary" disabled={busy} onClick={() => void files.findMatch()}>
                <ScanSearch />
                Find matching bezel
              </button>
            )}
            {selected ? (
              <button className="link" onClick={() => files.setOfficial(false)}>
                Use built-in frame
              </button>
            ) : (
              <button className="button primary" onClick={upload}>
                <ImagePlus />
                Browse files
              </button>
            )}
          </div>
        )}
      </Preview>
      {dragging && (
        <div className="overlay">
          <Upload />
          Drop screenshots or Apple PSDs
        </div>
      )}
      {busy && (
        <div role="status" className="notice">
          {progress || files.progress}
        </div>
      )}
      {files.error && (
        <div className="notice" role="alert">
          <span>{files.error}</span>
          <button aria-label="Dismiss" className="icon" onClick={() => setError("")}>
            <X />
          </button>
        </div>
      )}
      <dialog
        ref={help}
        aria-labelledby="guide"
        onClick={(e) => {
          if (e.target === help.current) help.current.close();
        }}
      >
        <article>
          <h2 id="guide">
            How to use Screenshot Framer
            <button className="icon end" aria-label="Close" onClick={() => help.current?.close()}>
              <X />
            </button>
          </h2>
          <h3>1. Add screenshots</h3>
          <p>
            Drop PNG or JPG files anywhere, browse your device or paste an image. Your first image
            replaces the sample. Use the left and right arrow keys to review a batch.
          </p>
          <h3>2. Choose a frame</h3>
          <p>
            Built-in frames adapt to your image. For Apple’s exact bezels, choose Apple PSD, download the
            DMG on a Mac and open it. Drop the Photoshop folder here. Select a PSD with the same pixel
            dimensions as your screenshot. If the size is wrong, “Find matching bezel” checks the other
            imported PSDs for you.
          </p>
          <h3>3. Style and export</h3>
          <p>
            Background, padding and shadow apply to every image. Shadow adds space around the frame. Zoom
            only changes the preview. Copy saves the current image to your clipboard. Export downloads
            one PNG or a ZIP of all images.
          </p>
          <p>Everything runs in this tab. Download your work before closing it.</p>
          <a
            className="link more"
            href="https://github.com/atfinke/apple-screenshot-framer"
            target="_blank"
            rel="noreferrer"
          >
            View project on GitHub
          </a>
        </article>
      </dialog>
    </main>
  );
}
export default App;
