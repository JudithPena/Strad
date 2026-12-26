import { useRef, useState, useLayoutEffect, type ReactNode } from "react";
import { Minus, Plus, Scan } from "lucide-react";
import type { Point } from "@chronicle/engine";
type Props = {
  width: number;
  height: number;
  focus?: Point;
  span?: number;
  children: (scale: number) => ReactNode;
};
export function Camera({ width, height, focus, span, children }: Props) {
  const box = useRef<HTMLDivElement>(null),
    drag = useRef<{
      x: number;
      y: number;
      id: number;
      left: number;
      top: number;
    } | null>(null);
  const [size, resize] = useState({ w: 1, h: 1 }),
    [cam, setCam] = useState({ x: 0, y: 0, k: 1 });
  const fit = Math.min(size.w / width, size.h / height);
  const k = fit * cam.k;
  const left = size.w / 2 - (width * k) / 2 + cam.x,
    top = size.h / 2 - (height * k) / 2 + cam.y;
  const clamp = (n: number, r: number) => Math.max(-r, Math.min(n, r));
  function adjust(x: number, y: number, zoom: number) {
    setCam({
      x: clamp(x, width * zoom * fit * 0.5),
      y: clamp(y, height * zoom * fit * 0.5),
      k: zoom,
    });
  }
  function zoom(f: number, x = 0, y = 0) {
    const z = Math.max(0.6, Math.min(14, cam.k * f));
    adjust(x + ((cam.x - x) * z) / cam.k, y + ((cam.y - y) * z) / cam.k, z);
  }
  useLayoutEffect(() => {
    const ob = new ResizeObserver(([e]) => {
      if (e) resize({ w: e.contentRect.width, h: e.contentRect.height });
    });
    ob.observe(box.current!);
    return () => ob.disconnect();
  }, []);
  useLayoutEffect(() => {
    const z = span
      ? Math.max(1, Math.min(12, Math.min(size.w, size.h) / span / fit))
      : 1;
    if (focus)
      adjust(
        (width / 2 - focus.x) * fit * z,
        (height / 2 - focus.y) * fit * z,
        z,
      );
  }, [size, focus?.x, focus?.y, span]);
  return (
    <div
      className="camera"
      ref={box}
      onContextMenu={(e) => e.preventDefault()}
      onWheel={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        zoom(
          Math.exp(-e.deltaY * 0.0018),
          e.clientX - r.left - r.width / 2,
          e.clientY - r.top - r.height / 2,
        );
      }}
      onPointerDown={(e) => {
        if ((e.target as Element).closest("button,input,select")) return;
        drag.current = {
          x: e.clientX,
          y: e.clientY,
          id: e.pointerId,
          left: cam.x,
          top: cam.y,
        };
      }}
      onPointerMove={(e) => {
        const a = drag.current;
        if (!a || e.pointerId !== a.id) return;
        const dx = e.clientX - a.x,
          dy = e.clientY - a.y;
        if (Math.hypot(dx, dy) > 4 || e.currentTarget.hasPointerCapture(a.id)) {
          e.currentTarget.setPointerCapture(a.id);
          adjust(a.left + dx, a.top + dy, cam.k);
        }
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <div
        className="surface"
        style={{ width: width * k, height: height * k, left, top }}
      >
        {children(k)}
      </div>
      <div className="cameraTools">
        {(
          [
            [Plus, "Приблизить", 1.3],
            [Scan, "Вся карта", 0],
            [Minus, "Отдалить", 1 / 1.3],
          ] as const
        ).map(([Icon, label, n]) => (
          <button
            className="icon"
            key={label}
            title={label}
            onClick={() => (n ? zoom(n) : adjust(0, 0, 1))}
          >
            <Icon />
          </button>
        ))}
      </div>
    </div>
  );
}
