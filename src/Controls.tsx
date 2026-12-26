import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  CircleAlert,
  ChevronDown,
  ImagePlus,
  Images,
  Layers,
  Plus,
  RotateCcw,
  Smartphone,
  X,
} from "lucide-react";
import type { useImports } from "./useImports";
import { APPLE_BEZEL_GROUPS, otherDevices, getAppleBezelSource } from "./lib/frameSources";
import { styles, finishes } from "./lib/phone";
import { backgrounds, type Appearance, type Device } from "./lib/composition";

type Props = {
  focus: boolean;
  uploadPsd: () => void;
  files: ReturnType<typeof useImports>;
  device: Device;
  changeDevice: (update: Partial<Omit<Device, "psd">>) => void;
  appearance: Appearance;
  setAppearance: (value: Appearance) => void;
  reset: () => void;
  upload: () => void;
  mismatches: string[];
};

function AppleControls({
  files,
  device,
  changeDevice,
  uploadPsd,
}: Pick<Props, "files" | "device" | "changeDevice" | "uploadPsd">) {
  const source = getAppleBezelSource(files.sourceId, files.selected);
  const [showSource, toggleSource] = useState(false);

  const downloads = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (showSource) downloads.current?.scrollIntoView({ block: "nearest" });
  }, [showSource]);
  const screen = device.psd?.asset.screen;
  return (
    <div className="psd">
      {!!files.options.length && (
        <div className="select">
          <select
            aria-label="Imported bezel"
            disabled={files.busy}
            value={files.bezel?.id ?? ""}
            onChange={(e) => {
              const selected = files.options.find((o) => o.id === e.target.value);
              if (selected) void files.importFiles([selected.file]);
            }}
          >
            <option disabled value="">
              Select a PSD
            </option>
            {files.options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
          <ChevronDown />
        </div>
      )}
      {screen && (
        <>
          <div className="row">
            <p>
              {screen.width} × {screen.height} px
            </p>
            {device.psd?.statusBarImage && (
              <label className="row">
                Status bar
                <input
                  type="checkbox"
                  aria-label="Include status bar"
                  role="switch"
                  checked={device.statusBar}
                  onChange={(e) => changeDevice({ statusBar: e.target.checked })}
                />
              </label>
            )}
          </div>
          <div className="row">
            <button disabled={files.busy} className="link" onClick={uploadPsd}>
              <Plus />
              Import
            </button>
            <button
              className="link more"
              onClick={() => toggleSource(!showSource)}
              aria-expanded={showSource}
            >
              {showSource ? "Hide downloads" : "More bezels"}
              <ChevronDown />
            </button>
          </div>
        </>
      )}
      {(!screen || showSource) && (
        <div className="row downloads" ref={downloads}>
          <div className="select">
            <select
              aria-label="Apple device"
              title={source.label}
              value={source.id}
              onChange={(e) => files.setSourceId(e.target.value)}
            >
              {APPLE_BEZEL_GROUPS.map((group) => (
                <optgroup key={group.label} label={group.label}>
                  {group.models.map((model) => (
                    <option key={model.id} value={model.id}>
                      {model.label}
                    </option>
                  ))}
                </optgroup>
              ))}
              <option value={otherDevices.id}>{otherDevices.label}</option>
            </select>
            <ChevronDown />
          </div>
          <a className="link" href={source.href} target="_blank" rel="noreferrer">
            {source.id === otherDevices.id ? "Apple" : "Get DMG"} <ArrowUpRight />
          </a>
        </div>
      )}
      {!screen && <p>Open the DMG on a Mac and import PSDs from the Photoshop folder.</p>}
    </div>
  );
}

export default function Controls({
  uploadPsd,
  focus,
  files,
  device,
  changeDevice,
  appearance,
  setAppearance,
  reset,
  upload,
  mismatches,
}: Props) {
  const { shots, selected, official, busy } = files;
  const { padding, background, shadow } = appearance;
  const custom = background.startsWith("#");
  const [panel, setPanel] = useState("shots");
  const [customColor, setCustomColor] = useState("#3b67ff");
  const settings = useRef<HTMLDivElement>(null);
  const currentRow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = currentRow.current;
    const list = row?.parentElement;
    if (!row || !list) return;
    const top = row.offsetTop;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (top + row.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = top + row.offsetHeight - list.clientHeight;
  }, [selected, panel]);
  const switchPanel = (name: string) => {
    if (panel === name) return;
    setPanel(name);
    settings.current?.scrollTo(0, 0);
  };
  const [manualPadding, setManualPadding] = useState(false);
  function changeBackground(next: string) {
    // Start a colored backdrop with breathing room and respect manual adjustments.
    setAppearance({
      ...appearance,
      background: next,
      padding: manualPadding ? padding : next === "Transparent" ? 0 : 14,
    });
  }

  return (
    <aside aria-label="Frame settings" inert={focus}>
      <div className="panels" data-panel={panel}>
        <button aria-pressed={panel === "shots"} onClick={() => switchPanel("shots")}>
          <Images />
          Screenshots
        </button>
        <button aria-pressed={panel === "frame"} onClick={() => switchPanel("frame")}>
          <Smartphone />
          Frame
        </button>
        <button aria-pressed={panel === "canvas"} onClick={() => switchPanel("canvas")}>
          <Layers />
          Canvas
        </button>
      </div>
      <div className="settings" ref={settings}>
        <section className="block shots" data-active={panel === "shots"}>
          <h2>
            <Images />
            <span className="section-name">Screenshots</span>
            {!!shots.length && (
              <>
                <span className="count">{shots.length}</span>
                <button className="link end" onClick={upload} disabled={busy}>
                  <Plus /> Add
                </button>
              </>
            )}
          </h2>
          {shots.length ? (
            <div className="list" aria-label="Imported screenshots">
              {shots.map((s) => (
                <div
                  key={s.id}
                  ref={selected.id === s.id ? currentRow : null}
                  className={"file" + (mismatches.includes(s.id) ? " invalid" : "")}
                >
                  <button aria-pressed={selected.id === s.id} onClick={() => files.select(s.id)}>
                    <img src={s.url} alt="" />
                    <span>
                      <strong title={s.name}>
                        {s.name.length > 20 ? (
                          <>
                            <span>{s.name.slice(0, -9)}</span>
                            {s.name.slice(-9)}
                          </>
                        ) : (
                          <span>{s.name}</span>
                        )}
                      </strong>
                      <small>
                        {s.width} × {s.height}
                        {mismatches.includes(s.id) && (
                          <CircleAlert width={13} aria-label="Size mismatch" />
                        )}
                      </small>
                    </span>
                  </button>
                  <button
                    className="icon"
                    disabled={busy}
                    aria-label={"Remove " + s.name}
                    onClick={() => files.remove([s])}
                  >
                    <X />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <button className="drop" disabled={busy} onClick={upload} aria-label="Add screenshots">
              <ImagePlus />
              <strong className="desktop">
                Drop or <span>choose files</span>
              </strong>
              <strong className="mobile">Add screenshots</strong>
              <small>PNG or JPG</small>
            </button>
          )}
          {!!mismatches.length && !mismatches.includes(selected.id) && (
            <button className="warning" onClick={() => files.select(mismatches[0])}>
              <CircleAlert />
              {mismatches.length} {mismatches.length === 1 ? "size mismatch" : "size mismatches"}
            </button>
          )}
        </section>
        <section className="block framing" data-active={panel === "frame"}>
          <h2>
            <Smartphone />
            Frame
          </h2>
          <div className="tabs" data-official={official}>
            <button
              aria-pressed={!official}
              onClick={() => {
                files.setOfficial(false);
                files.setError("");
              }}
            >
              Built-in
            </button>
            <button aria-pressed={official} onClick={() => files.setOfficial(true)}>
              Apple PSD
            </button>
          </div>
          <div className="frame-options" key={official ? "apple" : "built-in"}>
            {official ? (
              <AppleControls
                uploadPsd={uploadPsd}
                files={files}
                device={device}
                changeDevice={changeDevice}
              />
            ) : (
              <>
                <div className="styles" role="group" aria-label="Frame style">
                  {styles.map((style, index) => (
                    <button
                      key={style}
                      type="button"
                      title={style}
                      aria-label={style}
                      aria-pressed={device.style === style}
                      onClick={() => {
                        if (device.style !== style) changeDevice({ style });
                      }}
                    >
                      <span className={"mini mini" + index} />
                    </button>
                  ))}
                </div>
                <div className="row finish" inert={device.style === "No frame"}>
                  <span>Finish</span>
                  <div className="choices">
                    {finishes.map((f) => (
                      <button
                        key={f.name}
                        title={f.name}
                        aria-label={f.name}
                        aria-pressed={device.finish === f}
                        style={{ "--metal": f.color } as React.CSSProperties}
                        onClick={() => {
                          if (device.finish !== f) changeDevice({ finish: f });
                        }}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </section>
        <section className="block styling" data-active={panel === "canvas"}>
          <h2>
            <Layers />
            Canvas
            <button
              className="icon end"
              title="Reset canvas"
              aria-label="Reset canvas"
              onClick={() => {
                setManualPadding(false);
                reset();
              }}
            >
              <RotateCcw />
            </button>
          </h2>
          <div className="row">
            <span>Background</span>
            {custom && <small>{background}</small>}
          </div>
          <div className="choices palette">
            {backgrounds.map(({ name, colors }) => (
              <button
                key={name}
                title={name}
                aria-label={name}
                className={colors.length ? "" : "checker"}
                style={
                  colors.length
                    ? {
                        background:
                          colors.length === 1
                            ? colors[0]
                            : "linear-gradient(140deg," + colors.join(",") + ")",
                      }
                    : {}
                }
                aria-pressed={name === background}
                onClick={() => changeBackground(name)}
              />
            ))}
            <label
              title="Custom color"
              className="custom"
              data-active={custom}
              style={custom ? { background } : undefined}
            >
              <input
                type="color"
                aria-label="Custom color"
                value={customColor}
                onChange={(e) => {
                  setCustomColor(e.target.value);
                  changeBackground(e.target.value);
                }}
              />
              <Plus />
            </label>
          </div>
          <label className="padding">
            <span className="row">
              Padding<output>{padding}%</output>
            </span>
            <input
              aria-label="Padding"
              type="range"
              min="0"
              max="50"
              step="1"
              value={padding}
              style={{ "--progress": padding * 2 + "%" } as React.CSSProperties}
              onChange={(e) => {
                setManualPadding(true);
                setAppearance({ ...appearance, padding: Number(e.target.value) });
              }}
            />
          </label>
          <label className="row">
            Shadow
            <input
              type="checkbox"
              role="switch"
              checked={shadow}
              onChange={(e) => setAppearance({ ...appearance, shadow: e.target.checked })}
            />
          </label>
        </section>
      </div>
    </aside>
  );
}
