import { useState, useEffect, useRef } from "react";
import type { FilterEntry } from "../xmlService";
import {
  dragReorder,
  moveFilter,
  moveFilterToExtreme,
  isEmptyFilter,
  shouldIgnorePointerDown,
} from "../lib/filterLogic";

export interface SortModalProps {
  isOpen: boolean;
  onClose: () => void;
  entries: FilterEntry[];
  onReorder: (newEntries: FilterEntry[], newSelectedIdx?: number | null) => void;
  initialSelectedIdx?: number | null;
  duplicateFilterIndexes?: Set<number>;
}

export function SortModal({
  isOpen,
  onClose,
  entries,
  onReorder,
  initialSelectedIdx = null,
  duplicateFilterIndexes,
}: SortModalProps) {
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [focusedIdx, setFocusedIdx] = useState<number | null>(initialSelectedIdx);
  const backdropMouseDownRef = useRef<boolean>(false);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Update focused item and scroll it into view when modal opens
  useEffect(() => {
    if (isOpen) {
      setFocusedIdx(initialSelectedIdx);
      if (initialSelectedIdx !== null && initialSelectedIdx !== undefined) {
        // Small timeout to ensure DOM layout is ready before scrolling
        const timer = setTimeout(() => {
          const el = itemRefs.current[initialSelectedIdx];
          if (el) {
            el.scrollIntoView({ block: "center", behavior: "smooth" });
          }
        }, 50);
        return () => clearTimeout(timer);
      }
    } else {
      setDraggedIdx(null);
    }
  }, [isOpen, initialSelectedIdx]);

  // Global pointer release listener to safely end dragging anywhere on screen
  useEffect(() => {
    if (!isOpen) return;
    const handleGlobalPointerUp = () => {
      setDraggedIdx(null);
    };
    window.addEventListener("pointerup", handleGlobalPointerUp);
    return () => {
      window.removeEventListener("pointerup", handleGlobalPointerUp);
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handlePointerDown = (idx: number, e: React.PointerEvent) => {
    const target = e.target as HTMLElement;
    // Allow dragging from the drag handle icon even though it's inside
    const isDragHandle = Boolean(target.closest(".sort-drag-handle"));
    if (!isDragHandle && shouldIgnorePointerDown(target)) {
      return;
    }
    e.preventDefault();
    setDraggedIdx(idx);
    setFocusedIdx(idx);
  };

  const handlePointerEnter = (idx: number) => {
    if (draggedIdx === null) return;
    if (draggedIdx !== idx) {
      const reordered = dragReorder(entries, draggedIdx, idx);
      onReorder(reordered, idx);
      setDraggedIdx(idx);
      setFocusedIdx(idx);
    }
  };

  const handlePointerUp = () => {
    setDraggedIdx(null);
  };

  const handleMoveToTop = (idx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const res = moveFilterToExtreme(entries, idx, "top", focusedIdx);
    if (res) {
      onReorder(res.entries, 0);
      setFocusedIdx(0);
    }
  };

  const handleMoveUp = (idx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const res = moveFilter(entries, idx, "up", focusedIdx);
    if (res) {
      onReorder(res.entries, idx - 1);
      setFocusedIdx(idx - 1);
    }
  };

  const handleMoveDown = (idx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const res = moveFilter(entries, idx, "down", focusedIdx);
    if (res) {
      onReorder(res.entries, idx + 1);
      setFocusedIdx(idx + 1);
    }
  };

  const handleMoveToBottom = (idx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const res = moveFilterToExtreme(entries, idx, "bottom", focusedIdx);
    if (res) {
      const lastIdx = entries.length - 1;
      onReorder(res.entries, lastIdx);
      setFocusedIdx(lastIdx);
    }
  };

  const handleBackdropMouseDown = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) {
      backdropMouseDownRef.current = true;
    }
  };

  const handleBackdropClick = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget && backdropMouseDownRef.current) {
      onClose();
    }
    backdropMouseDownRef.current = false;
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={handleBackdropMouseDown}
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="sort-modal-title"
    >
      <div
        className="modal-container sort-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sort-modal-header">
          <div className="sort-modal-header-left">
            <div className="sort-modal-title-row">
              <span className="modal-icon">↕️</span>
              <h2 id="sort-modal-title">Reorder Filters</h2>
              <span className="sort-modal-count-badge">
                {entries.length} {entries.length === 1 ? "Filter" : "Filters"}
              </span>
            </div>
            <p className="sort-modal-subtitle">
              Drag items using ☰ or use the arrow buttons to prioritize rules. Filters evaluate top-to-bottom.
            </p>
          </div>
          <button
            className="icon-btn close-btn"
            onClick={onClose}
            title="Close"
            aria-label="Close sort modal"
          >
            ✕
          </button>
        </div>

        {/* Scrollable list taking full vertical space */}
        <div
          className={`sort-modal-body ${draggedIdx !== null ? "dragging-active" : ""}`}
        >
          {entries.map((entry, idx) => {
            const isDragged = draggedIdx === idx;
            const isHighlighted = focusedIdx === idx;
            const isDuplicate = duplicateFilterIndexes?.has(idx);

            return (
              <div
                key={entry.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                id={`sort-item-${idx}`}
                className={`sort-row ${isDragged ? "dragging" : ""} ${isHighlighted ? "highlighted" : ""}`}
                onClick={() => setFocusedIdx(idx)}
                onPointerDown={(e) => handlePointerDown(idx, e)}
                onPointerUp={handlePointerUp}
                onPointerEnter={() => handlePointerEnter(idx)}
                style={{
                  cursor: draggedIdx !== null ? "grabbing" : "grab",
                  userSelect: "none",
                  touchAction: "none",
                }}
              >
                <div className="sort-row-left">
                  <span
                    className="sort-drag-handle"
                    title="Drag to reorder"
                    aria-label="Drag to reorder"
                  >
                    ☰
                  </span>
                  <span className="sort-index">#{idx + 1}</span>

                  {/* Summary badges */}
                  <div className="sort-badges">
                    {isEmptyFilter(entry) && (
                      <span className="badge badge-empty" title="New / Empty Filter">
                        New / Empty Filter
                      </span>
                    )}
                    {isDuplicate && (
                      <span
                        className="badge badge-duplicate"
                        title="Duplicate filter: identical matching criteria and actions to another filter"
                      >
                        ⚠️ Duplicate Filter
                      </span>
                    )}
                    {entry.properties.from && (
                      <span className="badge badge-match" title={entry.properties.from}>
                        From: {entry.properties.from}
                      </span>
                    )}
                    {entry.properties.to && (
                      <span className="badge badge-match" title={entry.properties.to}>
                        To: {entry.properties.to}
                      </span>
                    )}
                    {entry.properties.subject && (
                      <span className="badge badge-match" title={entry.properties.subject}>
                        Subj: {entry.properties.subject}
                      </span>
                    )}
                    {entry.properties.label && (
                      <span className="badge badge-label" title={entry.properties.label}>
                        Label: {entry.properties.label}
                      </span>
                    )}
                    {entry.properties.forwardTo && (
                      <span className="badge badge-action" title={entry.properties.forwardTo}>
                        Fwd: {entry.properties.forwardTo}
                      </span>
                    )}
                    {entry.properties.shouldArchive === "true" && (
                      <span className="badge badge-action">Archive</span>
                    )}
                    {entry.properties.shouldMarkAsRead === "true" && (
                      <span className="badge badge-action">Read</span>
                    )}
                    {entry.properties.shouldNeverMarkAsImportant === "true" && (
                      <span className="badge badge-action">No-Important</span>
                    )}
                    {entry.properties.shouldTrash === "true" && (
                      <span className="badge badge-trash">Trash</span>
                    )}
                  </div>
                </div>

                {/* Sort actions: Top, Up, Down, Bottom */}
                <div className="sort-actions">
                  <button
                    className="sort-btn"
                    disabled={idx === 0}
                    onClick={(e) => handleMoveToTop(idx, e)}
                    title="Move to top"
                    aria-label={`Move filter #${idx + 1} to top`}
                  >
                    ⏫
                  </button>
                  <button
                    className="sort-btn"
                    disabled={idx === 0}
                    onClick={(e) => handleMoveUp(idx, e)}
                    title="Move up"
                    aria-label={`Move filter #${idx + 1} up`}
                  >
                    ▲
                  </button>
                  <button
                    className="sort-btn"
                    disabled={idx === entries.length - 1}
                    onClick={(e) => handleMoveDown(idx, e)}
                    title="Move down"
                    aria-label={`Move filter #${idx + 1} down`}
                  >
                    ▼
                  </button>
                  <button
                    className="sort-btn"
                    disabled={idx === entries.length - 1}
                    onClick={(e) => handleMoveToBottom(idx, e)}
                    title="Move to bottom"
                    aria-label={`Move filter #${idx + 1} to bottom`}
                  >
                    ⏬
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="sort-modal-footer">
          <span className="sort-modal-footer-hint">
            Changes apply live. Click Done when finished.
          </span>
          <button className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
