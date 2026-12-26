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
        if (!cancelled) setError("Sample unavailable. Add a screenshot.");
      });
    return () => {
      cancelled = true;
    };
  }, [setError]);

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (help.current?.open) return;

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
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  async function download() {
    if (!shot || busy || mismatches.length) return;
    setError("");
    try {
      await save(batch ? shots : [shot], device, appearance, setProgress);
    } catch {
      setError("Export failed. Try less padding or fewer images.");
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
      setError("Allow clipboard access or export the image.");
    } finally {
      setProgress("");
    }
  }

  return (
    <main
      className={focus ? "focus" : ""}
      onDragOver={(e) => {
        e.preventDefault();
        if (e.dataTransfer.types.includes("Files") && !busy && !help.current?.open) setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget))
          setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (e.dataTransfer.types.includes("Files") && !help.current?.open)
          void files.importFiles(e.dataTransfer);
      }}
    >
      <header inert={focus}>
        <h1>
          <img src={import.meta.env.BASE_URL + "favicon.svg"} alt="" />
          Screenshot Framer
        </h1>
        <nav>
          <button
            className="help icon"
            aria-label="How to use"
            title="Help"
            onClick={() => help.current?.showModal()}
          >
            <CircleQuestionMark />
          </button>
          <i />
          <button
            className="button copy"
            disabled={busy || !shot}
            onClick={() => void copy()}
            aria-label="Copy PNG"
            title="Copy selected image"
          >
            <span className="copy-state" data-copied={copied} aria-hidden="true">
              <Copy />
              <Check />
            </span>
            <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
          </button>
          <button
            className="button primary"
            title={mismatches.length ? "Check screenshot sizes" : undefined}
            aria-label={batch ? "Export ZIP" : "Export PNG"}
            disabled={!shot || busy || !!mismatches.length}
            onClick={() => void download()}
          >
            <Download />
            <span>
              Export<span className="format">{batch ? " ZIP" : " PNG"}</span>
            </span>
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
            <strong>Import PSDs</strong>
          </button>
        )}
        {psd && !shot && (
          <div className="message on-device">
            {selected && <strong>Screenshot size mismatch</strong>}
            <p>
              {selected && (
                <>
                  Image {selected.width} × {selected.height} px
                  <br />
                </>
              )}
              Required {psd.asset.screen.width} × {psd.asset.screen.height} px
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
                Add screenshot
              </button>
            )}
          </div>
        )}
      </Preview>
      {dragging && (
        <div className="overlay">
          <Upload />
          Drop files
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
            Quick guide
            <button className="icon end" aria-label="Close" onClick={() => help.current?.close()}>
              <X />
            </button>
          </h2>
          <h3>Screenshots</h3>
          <p>Drop, paste or choose PNGs and JPGs. Use ← and → to switch images.</p>
          <h3>Apple frames</h3>
          <p>
            Open the DMG on a Mac and drop the Photoshop folder here. Select a PSD that matches the
            screenshot size.
          </p>
          <h3>Export</h3>
          <p>Copy the current image or export a batch as a ZIP. Zoom only affects the preview.</p>
          <footer>
            <span>Files stay in this tab.</span>
            <a
              className="link"
              href="https://github.com/atfinke/apple-screenshot-framer"
              target="_blank"
              rel="noreferrer"
            >
              GitHub ↗
            </a>
          </footer>
        </article>
      </dialog>
    </main>
  );
}
export default App;
