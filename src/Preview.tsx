import { useRef, useEffectEvent, useEffect, useState, useLayoutEffect, type ReactNode } from "react";
import { Maximize, Minimize, Minus, Plus } from "lucide-react";
import {
  backgrounds,
  deviceAsset,
  drawDevice,
  layout,
  type Appearance,
  type Device,
  type Shot,
} from "./lib/composition";
import { drawPhone } from "./lib/phone";

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function measure(view: HTMLElement) {
  return Array.from(
    view.parentElement!.querySelectorAll("canvas, .backdrop, .toolbar, .pager, .dimensions"),
    (element) => ({ element, rect: element.getBoundingClientRect() }),
  );
}

const glideTiming = { duration: 225, easing: "cubic-bezier(.22,.82,.24,1)" };

function glide(before: ReturnType<typeof measure>) {
  // Read all destination rectangles before starting any compositor work.
  const animations: Animation[] = [];
  const after = before.map(({ element }) => element.getBoundingClientRect());
  before.forEach(({ element, rect }, index) => {
    const to = after[index];
    const x = rect.left - to.left + (rect.width - to.width) / 2;
    const y = rect.top - to.top + (rect.height - to.height) / 2;
    if (
      !to.width ||
      !rect.width ||
      Math.abs(rect.width - to.width) + Math.abs(rect.height - to.height) + Math.abs(x) + Math.abs(y) <
        0.1
    )
      return;
    const transform = `translate(${x}px,${y}px) scale(${rect.width / to.width},${rect.height / to.height})`;
    animations.push(element.animate([{ transform }, { transform: "none" }], glideTiming));
  });
  return animations;
}

type Props = {
  shot: Shot | null;
  device: Device;
  appearance: Appearance;
  focus: boolean;
  toggleFocus: () => void;
  sample: boolean;
  children: ReactNode;
};

export default function Preview({
  shot,
  device,
  appearance,
  focus,
  toggleFocus,
  sample,
  children,
}: Props) {
  const [zoom, setZoom] = useState(100);
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const beforeFocus = useRef<ReturnType<typeof measure> | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const asset = shot ? deviceAsset(shot, device) : device.psd?.asset;
  const size = asset ? layout(asset, appearance) : null;
  const { background, shadow } = appearance;
  const { width = 0, height = 0, margin = 0 } = size ?? {};
  const colors = backgrounds.find((b) => b.name === background)?.colors ?? [background];
  const fill =
    colors.length === 2
      ? `linear-gradient(${Math.atan2(width, -height)}rad, ${colors.join(", ")})`
      : (colors[0] ?? "transparent");

  function changeFocus() {
    beforeFocus.current = measure(viewport.current!);
    toggleFocus();
  }
  const escape = useEffectEvent((event: KeyboardEvent) => {
    if (focus && event.key === "Escape") changeFocus();
  });
  useEffect(() => {
    const handle = (event: KeyboardEvent) => escape(event);
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, []);

  // Measure before cancelling. A quick reversal must start where the last
  // animation actually is, even when switching between zoom, focus and shadow.
  const frameless = !device.psd && device.style === "No frame";
  const animations = useRef<Animation[]>([]);
  const previous = useRef({ zoom, focus, background, shadow, frameless, width, height });
  useLayoutEffect(() => {
    const view = viewport.current!;
    const sheet = paper.current!;
    const image = canvas.current!;
    const last = previous.current;
    previous.current = { zoom, focus, background, shadow, frameless, width, height };
    const resize = last.zoom !== zoom || last.focus !== focus;
    const reframe =
      last.shadow !== shadow ||
      last.frameless !== frameless ||
      (last.background !== background && last.width !== width);
    const from = beforeFocus.current ?? (resize || reframe ? measure(view) : []);
    beforeFocus.current = null;
    if (!width || (!resize && !reframe && last.width === width && last.height === height)) return;
    for (const animation of animations.current) animation.cancel();
    animations.current = [];
    view.removeAttribute("data-returning");
    const scale = zoom / 100;
    sheet.style.width = `min(calc((100cqw - var(--space)) * ${scale}),calc((100cqh - var(--space)) * ${(scale * width) / height}))`;
    sheet.style.aspectRatio = width + "/" + height;
    image.style.width = (1 - (2 * margin) / width) * 100 + "%";
    image.style.height = (1 - (2 * margin) / height) * 100 + "%";
    if (zoom > 100) {
      view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2;
      view.scrollTop = (view.scrollHeight - view.clientHeight) / 2;
    }
    if (!last.width || !from.length || reducedMotion()) return;
    const moves = glide(from);
    animations.current = moves;
    // The normal viewport is smaller than the focused one. Let the device
    // travel across its edge until it has moved back above the inspector.
    if (last.focus && !focus && zoom <= 100 && moves.length) {
      view.setAttribute("data-returning", "");
      void Promise.allSettled(moves.map((a) => a.finished)).then(() => {
        if (animations.current === moves) view.removeAttribute("data-returning");
      });
    }
  }, [zoom, focus, width, height, margin, shadow, background, frameless]);

  // Fit the backing store to the physical pixel grid. During a gesture the
  // compositor scales the existing texture until the new size has settled.
  useLayoutEffect(() => {
    const image = canvas.current!;
    if (!shot && !device.psd) return;
    const frame = shot ? deviceAsset(shot, device) : device.psd!.asset;
    const official = device.psd && shot ? document.createElement("canvas") : null;
    if (official && shot) drawDevice(official, shot, device);
    let timer: number;
    let painted = false;
    const paint = (size?: ResizeObserverSize) => {
      const dpr = window.devicePixelRatio;
      const w = Math.min(frame.width, size?.inlineSize ?? Math.round(image.clientWidth * dpr));
      const h = Math.min(frame.height, size?.blockSize ?? Math.round(image.clientHeight * dpr));
      if (!w || !h || (painted && image.width === w && image.height === h)) return;
      painted = true;
      image.width = w;
      image.height = h;
      const context = image.getContext("2d")!;
      context.imageSmoothingQuality = "high";
      if (device.psd) {
        context.drawImage(official ?? device.psd.frameImage, 0, 0, w, h);
      } else if (shot) {
        context.scale(w / frame.width, h / frame.height);
        drawPhone(context, frame, shot.source, device.style, device.finish.color);
      }
    };
    const observer = new ResizeObserver(([entry]) => {
      clearTimeout(timer);
      const size = entry.devicePixelContentBoxSize?.[0];
      if (!painted) paint(size);
      else timer = window.setTimeout(() => paint(size), glideTiming.duration + 5);
    });
    // Safari can deliver the first resize callback several frames late.
    if (!("devicePixelContentBoxSize" in ResizeObserverEntry.prototype)) paint();
    observer.observe(image);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
      if (official) official.width = official.height = 0;
    };
  }, [shot, device]);
  return (
    <section className="stage" aria-label="Preview">
      <div
        className="viewport"
        ref={viewport}
        data-zoom={zoom > 100}
        onPointerDown={(event) => {
          if (zoom <= 100 || event.pointerType === "touch") return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = {
            x: event.clientX + event.currentTarget.scrollLeft,
            y: event.clientY + event.currentTarget.scrollTop,
          };
        }}
        onPointerMove={(event) => {
          if (!drag.current) return;
          event.currentTarget.scrollLeft = drag.current.x - event.clientX;
          event.currentTarget.scrollTop = drag.current.y - event.clientY;
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      >
        <div className="scaler">
          <div className="paper" hidden={!size} ref={paper}>
            <div className="backdrop" style={{ background: fill }} />
            <canvas
              ref={canvas}
              style={{
                filter:
                  shadow && asset
                    ? `drop-shadow(0 ${(4 * Math.min(asset.width, asset.height)) / width}cqw ${(2.9 * Math.min(asset.width, asset.height)) / width}cqw rgba(14,20,39,.32))`
                    : undefined,
              }}
              aria-label={sample ? "Sample lock screen with Mount Fuji" : (shot?.name ?? "Empty device")}
            />
          </div>
        </div>
      </div>
      {children}
      {(size || focus) && (
        <div className="toolbar">
          <button aria-label="Zoom out" disabled={zoom <= 50} onClick={() => setZoom(zoom - 25)}>
            <Minus />
          </button>
          <button
            className="zoom"
            title="Reset zoom"
            aria-label="Reset zoom"
            onClick={() => setZoom(100)}
          >
            {zoom}%
          </button>
          <button aria-label="Zoom in" disabled={zoom >= 300} onClick={() => setZoom(zoom + 25)}>
            <Plus />
          </button>
          <i />
          <button
            aria-label={focus ? "Exit focus mode" : "Focus mode"}
            title={focus ? "Exit focus mode (Esc)" : "Focus mode"}
            onClick={changeFocus}
          >
            {focus ? <Minimize /> : <Maximize />}
          </button>
        </div>
      )}
      {shot && size && (
        <span className="dimensions">
          {sample && <span>Sample</span>}
          {size.width} × {size.height} px
        </span>
      )}
    </section>
  );
}
