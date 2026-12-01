"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { cn } from "@/lib/utils";

/**
 * A size kept in this browser (localStorage), or null for "the default". Read after mount so the
 * server and first client render agree. Storage may be absent or full: every call is wrapped.
 */
export function useStoredSize(key: string) {
  const [value, setValue] = useState<number | null>(null);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      const n = raw === null ? Number.NaN : Number(raw);
      if (Number.isFinite(n) && n > 0) setValue(n);
    } catch {
      // A size is a convenience only.
    }
  }, [key]);
  const set = useCallback(
    (n: number | null) => {
      setValue(n);
      try {
        if (n === null) window.localStorage.removeItem(key);
        else window.localStorage.setItem(key, String(Math.round(n)));
      } catch {
        // A size is a convenience only.
      }
    },
    [key],
  );
  return [value, set] as const;
}

/**
 * A drag handle between two panes. role="separator" with a value, so it is a focusable splitter:
 * arrow keys resize (Shift for a bigger step), Home and End go to the limits, a double click
 * puts the default back. Visible on hover and focus. Desktop only: the caller hides it below lg.
 *
 * `sign` says which way the pane it sizes grows as the handle moves right or down: +1 for a pane
 * to the left of (or above) the handle, -1 for one to the right (or below).
 */
export function ResizeHandle({
  orientation,
  label,
  measure,
  limits,
  sign,
  onChange,
  onReset,
  onDragChange,
  watch,
  deps,
  className,
  style,
}: {
  orientation: "vertical" | "horizontal";
  label: string;
  /** The pane's size now, in px, or null when it is not on screen. */
  measure: () => number | null;
  limits: () => { min: number; max: number };
  sign: 1 | -1;
  onChange: (px: number) => void;
  onReset: () => void;
  onDragChange?: (dragging: boolean) => void;
  /** Re-read the value whenever any of these elements changes size (the pane, and its container). */
  watch: () => (HTMLElement | null)[];
  /** Re-read the value when these change (a stored size, a pane opening). */
  deps?: unknown[];
  className?: string;
  style?: CSSProperties;
}) {
  const vertical = orientation === "vertical";
  const [now, setNow] = useState(0);
  const [lim, setLim] = useState({ min: 0, max: 0 });
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ at: number; size: number } | null>(null);

  const read = useCallback(() => {
    const m = measure();
    if (m !== null) setNow(Math.round(m));
    setLim(limits());
    // measure and limits read refs; they are stable enough for this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    read();
    const frame = requestAnimationFrame(read);
    const els = watch().filter((e): e is HTMLElement => e !== null);
    if (els.length === 0 || typeof ResizeObserver === "undefined") return () => cancelAnimationFrame(frame);
    const ro = new ResizeObserver(read);
    els.forEach((e) => ro.observe(e));
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [read, watch, ...(deps ?? [])]);

  const apply = (px: number) => {
    const l = limits();
    const next = Math.min(l.max, Math.max(l.min, px));
    onChange(next);
    setNow(Math.round(next));
  };

  const dragTo = (pos: number) => {
    if (!start.current) return;
    apply(start.current.size + (pos - start.current.at) * sign);
  };

  return (
    <div
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={vertical ? "vertical" : "horizontal"}
      aria-valuenow={now}
      aria-valuemin={Math.round(lim.min)}
      aria-valuemax={Math.round(lim.max)}
      title="Drag to resize. Double-click to reset."
      onPointerDown={(e) => {
        const size = measure();
        if (size === null) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { at: vertical ? e.clientX : e.clientY, size };
        setDragging(true);
        onDragChange?.(true);
        e.preventDefault();
      }}
      onPointerMove={(e) => dragTo(vertical ? e.clientX : e.clientY)}
      onPointerUp={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        start.current = null;
        setDragging(false);
        onDragChange?.(false);
      }}
      onPointerCancel={() => {
        start.current = null;
        setDragging(false);
        onDragChange?.(false);
      }}
      onDoubleClick={() => {
        onReset();
        requestAnimationFrame(() => requestAnimationFrame(read));
      }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 48 : 16;
        const back = vertical ? "ArrowLeft" : "ArrowUp";
        const forward = vertical ? "ArrowRight" : "ArrowDown";
        const size = measure();
        if (size === null) return;
        if (e.key === forward) apply(size + step * sign);
        else if (e.key === back) apply(size - step * sign);
        else if (e.key === "Home") apply(lim.min);
        else if (e.key === "End") apply(lim.max);
        else if (e.key === "Enter") {
          onReset();
          requestAnimationFrame(() => requestAnimationFrame(read));
        } else return;
        e.preventDefault();
      }}
      className={cn(
        "group z-30 touch-none select-none focus-visible:outline-none",
        vertical ? "absolute inset-y-0 w-2 cursor-col-resize" : "relative -my-1 h-2 shrink-0 cursor-row-resize",
        className,
      )}
      style={style}
    >
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute rounded-full transition-colors motion-reduce:transition-none",
          vertical ? "inset-y-0 left-1/2 w-0.5 -translate-x-1/2" : "inset-x-0 top-1/2 h-0.5 -translate-y-1/2",
          dragging ? "bg-brand" : "bg-transparent group-hover:bg-brand/60 group-focus-visible:bg-brand",
        )}
      />
    </div>
  );
}
