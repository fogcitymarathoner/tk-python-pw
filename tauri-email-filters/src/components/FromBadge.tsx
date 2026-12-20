import { useEffect, useRef } from "react";

export function scrollOverflowHorizontally(el: HTMLElement, deltaX: number, deltaY: number): boolean {
  if (el.scrollWidth <= el.clientWidth) return false;

  const delta = deltaX || deltaY;
  const max = el.scrollWidth - el.clientWidth;
  const next = Math.max(0, Math.min(max, el.scrollLeft + delta));
  if (next === el.scrollLeft) return false;

  el.scrollLeft = next;
  return true;
}

export function FromBadge({ value }: { value: string }) {
  const valueRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = valueRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      if (!scrollOverflowHorizontally(el, e.deltaX, e.deltaY)) return;
      e.preventDefault();
      e.stopPropagation();
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <span className="badge badge-match badge-from" title={value}>
      <span className="badge-from-value" ref={valueRef}>
        From: {value}
      </span>
    </span>
  );
}
