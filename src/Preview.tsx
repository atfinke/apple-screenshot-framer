import { useRef, useState, useLayoutEffect, type ReactNode } from "react";
import { Maximize, Minimize, Minus, Plus } from "lucide-react";
import {
  compose,
  deviceAsset,
  drawDevice,
  layout,
  type Appearance,
  type Device,
  type Shot,
} from "./lib/composition";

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
  const layer = useRef<HTMLCanvasElement | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const asset = shot ? deviceAsset(shot, device) : device.psd?.asset;
  const size = asset ? layout(asset, appearance) : null;
  useLayoutEffect(() => {
    const buffer = (layer.current ??= document.createElement("canvas"));
    if (shot) drawDevice(buffer, shot, device);
    else if (device.psd) {
      buffer.width = device.psd.asset.width;
      buffer.height = device.psd.asset.height;
      buffer.getContext("2d")!.drawImage(device.psd.frameImage, 0, 0);
    }
  }, [shot, device]);
  useLayoutEffect(() => {
    const preview = canvas.current;
    const source = layer.current;
    if (!preview || !source || (!shot && !device.psd)) return;
    // Downsample once at the physical display size to keep fine type and edges smooth.
    const paint = () => {
      const scale =
        (preview.getBoundingClientRect().width * window.devicePixelRatio) /
        layout(source, appearance).width;
      compose(preview, source, appearance, Math.min(1, scale));
    };
    const observer = new ResizeObserver(paint);
    observer.observe(preview);
    return () => observer.disconnect();
  }, [shot, device, appearance]);
  useLayoutEffect(() => {
    const el = viewport.current!;
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
    el.scrollTop = (el.scrollHeight - el.clientHeight) / 2;
  }, [zoom, focus, size?.width, size?.height]);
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
          <canvas
            ref={canvas}
            hidden={!size}
            className={appearance.background === "Transparent" ? "clear" : ""}
            aria-label={sample ? "Sample lock screen with Mount Fuji" : (shot?.name ?? "Empty device")}
            style={
              size
                ? {
                    width: "min(" + zoom + "cqw, " + (zoom * size.width) / size.height + "cqh)",
                    aspectRatio: size.width + "/" + size.height,
                  }
                : undefined
            }
          />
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
            onClick={toggleFocus}
          >
            {focus ? <Minimize /> : <Maximize />}
          </button>
        </div>
      )}
      {shot && size && (
        <span className="dimensions">
          {size.width} × {size.height} px
        </span>
      )}
      {sample && <span className="sample">Sample preview</span>}
    </section>
  );
}
