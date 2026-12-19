"use client";
import { useState, useEffect, type PointerEvent } from "react";
const initial = {
  left: true,
  right: true,
  overview: false,
  leftWidth: 248,
  rightWidth: 290,
};
type Side = "left" | "right";
export function usePanels() {
  const [layout, set] = useState(initial),
    [loaded, ready] = useState(false),
    [full, setFull] = useState(false);
  useEffect(() => {
    try {
      const v = JSON.parse(localStorage.getItem("geojeo:panels") ?? "{}");
      set({
        left: v.left !== false,
        right: v.right !== false,
        overview: v.overview === true,
        leftWidth: Math.max(220, Math.min(380, Number(v.leftWidth) || 248)),
        rightWidth: Math.max(240, Math.min(420, Number(v.rightWidth) || 290)),
      });
    } catch {}
    ready(true);
  }, []);
  useEffect(() => {
    if (loaded)
      try {
        localStorage.setItem("geojeo:panels", JSON.stringify(layout));
      } catch {}
  }, [layout, loaded]);
  useEffect(() => {
    if (!full) return;
    const exit = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFull(false);
    };
    window.addEventListener("keydown", exit);
    return () => window.removeEventListener("keydown", exit);
  }, [full]);
  function resize(side: Side, width: number) {
    set((l) => ({
      ...l,
      [side + "Width"]: Math.max(
        side === "left" ? 220 : 240,
        Math.min(side === "left" ? 380 : 420, width),
      ),
    }));
  }
  function drag(e: PointerEvent<HTMLElement>, side: Side) {
    const el = e.currentTarget,
      start = e.clientX,
      width = layout[side === "left" ? "leftWidth" : "rightWidth"];
    el.setPointerCapture(e.pointerId);
    const move = (v: globalThis.PointerEvent) =>
      resize(side, width + (side === "left" ? 1 : -1) * (v.clientX - start));
    const end = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("lostpointercapture", end);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("lostpointercapture", end);
  }
  return { layout, set, full, setFull, drag, resize };
}
