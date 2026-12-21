"use client";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { MercatorCoordinate, type Map } from "maplibre-gl";
import type { XY } from "@/lib/model";

type Pin = { point: XY; roof?: number; name: string; selected: boolean };
export default function RankMarkers({
  map,
  pins,
  onSelect,
}: {
  map: Map;
  pins: Pin[];
  onSelect: (index: number) => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const current = useRef(pins);
  useEffect(() => {
    current.current = pins;
    map.triggerRepaint();
  }, [map, pins]);
  useEffect(() => {
    // Project the actual roof into the DOM overlay using MapLibre's camera matrix.
    // Buttons remain keyboard-accessible and above every rendered map layer.
    const id = "opportunity-marker-overlay";
    map.addLayer({
      id,
      type: "custom",
      renderingMode: "3d",
      render(_gl, frame) {
        if (!host.current) return;
        const matrix = frame.defaultProjectionData.mainMatrix;
        const { clientWidth: width, clientHeight: height } = map.getCanvas();
        const occupied: { x: number; y: number }[] = [];
        const roofScale = Math.max(0, Math.min(1, (map.getZoom() - 14) / 0.8));
        const order = current.current
          .map((pin, i) => ({ pin, i }))
          .sort((a, b) => Number(b.pin.selected) - Number(a.pin.selected));
        for (const { pin, i } of order) {
          const button = host.current.children[i] as
            HTMLButtonElement | undefined;
          if (!button) continue;
          const { x, y, z } = MercatorCoordinate.fromLngLat(
            pin.point,
            (pin.roof ?? 0) * roofScale,
          );
          const clip = (row: number) =>
            matrix[row] * x +
            matrix[4 + row] * y +
            matrix[8 + row] * z +
            matrix[12 + row];
          const w = clip(3),
            px = ((1 + clip(0) / w) * width) / 2,
            py = ((1 - clip(1) / w) * height) / 2;
          button.hidden =
            w <= 0 || px < 0 || px > width || py < 0 || py > height;
          if (button.hidden) continue;
          let bx = px,
            by = py;
          // Search concentric rings only when a higher-priority badge occupies the anchor.
          for (let step = 0; step < 96; step++) {
            bx = Math.max(25, Math.min(width - 25, bx));
            by = Math.max(25, Math.min(height - 25, by));
            if (occupied.every((p) => Math.hypot(p.x - bx, p.y - by) >= 48))
              break;
            const radius = 49 * (1 + Math.floor(step / 12)),
              angle = (step * Math.PI) / 6;
            bx = px + radius * Math.cos(angle);
            by = py + radius * Math.sin(angle);
          }
          occupied.push({ x: bx, y: by });
          button.style.left = bx + "px";
          button.style.top = by + "px";
          const line = button.firstElementChild as HTMLElement;
          line.style.width = Math.hypot(px - bx, py - by) + "px";
          line.style.transform =
            "rotate(" + Math.atan2(py - by, px - bx) + "rad)";
        }
      },
    });
    return () => {
      if (map.getStyle() && map.getLayer(id)) map.removeLayer(id);
    };
  }, [map]);
  return createPortal(
    <div className="rank-overlay" ref={host}>
      {pins.map((pin, i) => (
        <button
          key={i}
          type="button"
          className="rank-badge"
          aria-label={`Rank ${i + 1}: ${pin.name}`}
          aria-pressed={pin.selected}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(i);
          }}
        >
          <i aria-hidden="true" />
          <b>{i + 1}</b>
        </button>
      ))}
    </div>,
    map.getContainer(),
  );
}
