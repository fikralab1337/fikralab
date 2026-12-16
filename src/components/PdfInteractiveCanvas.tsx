import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { renderSinglePdfPageCanvas } from '../core/pdfEngine';
import type {
  PdfAnnotationItem,
  PdfNewFormField,
  PdfRedactionBox,
} from '../core/pdfTypes';

export type CanvasToolMode = 'crop' | 'redact' | 'edit-text' | 'edit-rect' | 'edit-draw' | 'sign' | 'form-add';

type ResizeCorner = 'nw' | 'ne' | 'sw' | 'se';

type TransformState =
  | {
      type: 'move';
      id: string;
      startPt: { x: number; y: number };
      origX: number;
      origY: number;
      boxW: number;
      boxH: number;
    }
  | {
      type: 'resize';
      id: string;
      corner: ResizeCorner;
      startPt: { x: number; y: number };
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    };

interface PdfInteractiveCanvasProps {
  bytes: Uint8Array;
  pageCount: number;
  pageIndex: number;
  onChangePageIndex: (idx: number) => void;
  mode: CanvasToolMode;
  cropRect?: { x: number; y: number; w: number; h: number };
  onChangeCropRect?: (rect: { x: number; y: number; w: number; h: number }) => void;
  redactions?: PdfRedactionBox[];
  onAddRedaction?: (box: PdfRedactionBox) => void;
  onRemoveRedaction?: (id: string) => void;
  annotations?: PdfAnnotationItem[];
  onAddAnnotation?: (item: PdfAnnotationItem) => void;
  onUpdateAnnotation?: (id: string, patch: Partial<PdfAnnotationItem>) => void;
  onRemoveAnnotation?: (id: string) => void;
  selectedAnnotationId?: string | null;
  onSelectAnnotation?: (id: string | null) => void;
  newFormFields?: PdfNewFormField[];
  onAddFormField?: (x: number, y: number) => void;
  onRemoveFormField?: (id: string) => void;
  activeColor?: string;
  activeText?: string;
  activeFontSize?: number;
  activeSignatureDataUrl?: string | null;
  redactColor?: string;
  helperText?: string;
  renderingLabel?: string;
  prevPageLabel?: string;
  nextPageLabel?: string;
  removeLabel?: string;
}

const clamp = (val: number, min: number, max: number) => Math.max(min, Math.min(max, val));

export function PdfInteractiveCanvas({
  bytes,
  pageCount,
  pageIndex,
  onChangePageIndex,
  mode,
  cropRect,
  onChangeCropRect,
  redactions = [],
  onAddRedaction,
  onRemoveRedaction,
  annotations = [],
  onAddAnnotation,
  onUpdateAnnotation,
  onRemoveAnnotation,
  selectedAnnotationId,
  onSelectAnnotation,
  newFormFields = [],
  onAddFormField,
  onRemoveFormField,
  activeColor = '#2563EB',
  activeText = 'Note',
  activeFontSize = 15,
  activeSignatureDataUrl,
  redactColor = '#000000',
  helperText,
  renderingLabel = 'Rendering page...',
  prevPageLabel = 'Previous page',
  nextPageLabel = 'Next page',
  removeLabel = 'Remove',
}: PdfInteractiveCanvasProps) {
  const [pagePreview, setPagePreview] = useState<{ dataUrl: string; width: number; height: number } | null>(null);
  const [loadingPage, setLoadingPage] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);
  const [strokePoints, setStrokePoints] = useState<Array<{ x: number; y: number }>>([]);
  const [internalSelectedId, setInternalSelectedId] = useState<string | null>(null);
  const [activeTransform, setActiveTransform] = useState<TransformState | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const activeSelectedId = selectedAnnotationId !== undefined ? selectedAnnotationId : internalSelectedId;
  const setSelectedId = (id: string | null) => {
    setInternalSelectedId(id);
    onSelectAnnotation?.(id);
  };

  useEffect(() => {
    let cancelled = false;
    setLoadingPage(true);
    void renderSinglePdfPageCanvas(bytes, pageIndex, 1.35)
      .then((res) => {
        if (!cancelled) setPagePreview(res);
      })
      .catch(() => {
        if (!cancelled) setPagePreview(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingPage(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bytes, pageIndex]);

  const toNormalized = (clientX: number, clientY: number) => {
    const el = stageRef.current;
    if (!el) return { x: 0.5, y: 0.5 };
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    return { x, y };
  };

  const measureBoxNormalized = (el: HTMLElement | null, fallbackW: number, fallbackH: number) => {
    const stageEl = stageRef.current;
    if (!el || !stageEl) return { w: fallbackW, h: fallbackH };
    const stageRect = stageEl.getBoundingClientRect();
    const boxRect = el.getBoundingClientRect();
    if (stageRect.width <= 0 || stageRect.height <= 0) {
      return { w: fallbackW, h: fallbackH };
    }
    return {
      w: Math.max(0.03, boxRect.width / stageRect.width),
      h: Math.max(0.02, boxRect.height / stageRect.height),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = toNormalized(e.clientX, e.clientY);
    if (mode === 'edit-text' && onAddAnnotation) {
      const id = crypto.randomUUID();
      onAddAnnotation({
        id,
        pageIndex,
        kind: 'text',
        x: pt.x,
        y: pt.y,
        text: activeText.trim() || 'Text Note',
        fontSize: activeFontSize,
        color: activeColor,
        opacity: 1,
      });
      setSelectedId(id);
      return;
    }
    if (mode === 'sign' && onAddAnnotation) {
      const hasSignatureOnPage = annotations.some((a) => a.pageIndex === pageIndex && a.kind === 'image');
      if (hasSignatureOnPage) {
        setSelectedId(null);
        return;
      }
      if (!activeSignatureDataUrl) return;
      const id = crypto.randomUUID();
      onAddAnnotation({
        id,
        pageIndex,
        kind: 'image',
        x: Math.max(0, Math.min(0.74, pt.x - 0.13)),
        y: Math.max(0, Math.min(0.86, pt.y - 0.05)),
        w: 0.26,
        imageDataUrl: activeSignatureDataUrl,
        opacity: 1,
      });
      setSelectedId(id);
      return;
    }
    if (mode === 'form-add' && onAddFormField) {
      onAddFormField(Math.min(0.72, pt.x), Math.min(0.9, pt.y));
      return;
    }
    if (mode === 'edit-draw') {
      setStrokePoints([pt]);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (mode === 'crop' || mode === 'redact' || mode === 'edit-rect') {
      setDragStart(pt);
      setDragCurrent(pt);
      e.currentTarget.setPointerCapture(e.pointerId);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = toNormalized(e.clientX, e.clientY);

    if (activeTransform && onUpdateAnnotation) {
      const dx = pt.x - activeTransform.startPt.x;
      const dy = pt.y - activeTransform.startPt.y;

      if (activeTransform.type === 'move') {
        const nextX = clamp(activeTransform.origX + dx, 0, Math.max(0, 1 - activeTransform.boxW));
        const nextY = clamp(activeTransform.origY + dy, 0, Math.max(0, 1 - activeTransform.boxH));
        onUpdateAnnotation(activeTransform.id, { x: nextX, y: nextY });
        return;
      }

      if (activeTransform.type === 'resize') {
        const aspect = activeTransform.origH / Math.max(0.02, activeTransform.origW);
        const { corner, origX, origY, origW, origH } = activeTransform;

        if (corner === 'se') {
          const delta = Math.abs(dx) >= Math.abs(dy) ? dx : dy / Math.max(0.05, aspect);
          const maxW = Math.min(0.92, 1 - origX, (1 - origY) / Math.max(0.05, aspect));
          const nextW = clamp(origW + delta, 0.06, Math.max(0.06, maxW));
          onUpdateAnnotation(activeTransform.id, { w: nextW });
          return;
        }

        if (corner === 'ne') {
          const delta = Math.abs(dx) >= Math.abs(dy) ? dx : -dy / Math.max(0.05, aspect);
          const maxW = Math.min(0.92, 1 - origX, (origY + origH) / Math.max(0.05, aspect));
          const nextW = clamp(origW + delta, 0.06, Math.max(0.06, maxW));
          const nextH = nextW * aspect;
          const nextY = Math.max(0, origY + origH - nextH);
          onUpdateAnnotation(activeTransform.id, { y: nextY, w: nextW });
          return;
        }

        if (corner === 'sw') {
          const delta = Math.abs(dx) >= Math.abs(dy) ? -dx : dy / Math.max(0.05, aspect);
          const maxW = Math.min(0.92, origX + origW, (1 - origY) / Math.max(0.05, aspect));
          const nextW = clamp(origW + delta, 0.06, Math.max(0.06, maxW));
          const nextX = Math.max(0, origX + origW - nextW);
          onUpdateAnnotation(activeTransform.id, { x: nextX, w: nextW });
          return;
        }

        if (corner === 'nw') {
          const delta = Math.abs(dx) >= Math.abs(dy) ? -dx : -dy / Math.max(0.05, aspect);
          const maxW = Math.min(0.92, origX + origW, (origY + origH) / Math.max(0.05, aspect));
          const nextW = clamp(origW + delta, 0.06, Math.max(0.06, maxW));
          const nextH = nextW * aspect;
          const nextX = Math.max(0, origX + origW - nextW);
          const nextY = Math.max(0, origY + origH - nextH);
          onUpdateAnnotation(activeTransform.id, { x: nextX, y: nextY, w: nextW });
          return;
        }
      }
    }

    if (mode === 'edit-draw' && strokePoints.length > 0) {
      setStrokePoints((prev) => [...prev, pt]);
      return;
    }
    if (dragStart) {
      setDragCurrent(pt);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activeTransform) {
      setActiveTransform(null);
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore pointer capture cleanup errors
      }
      return;
    }

    if (mode === 'edit-draw' && strokePoints.length > 1 && onAddAnnotation) {
      onAddAnnotation({
        id: crypto.randomUUID(),
        pageIndex,
        kind: 'stroke',
        x: strokePoints[0].x,
        y: strokePoints[0].y,
        points: strokePoints,
        color: activeColor,
        fontSize: Math.max(2, Math.min(12, Math.round(activeFontSize / 4))),
        opacity: 1,
      });
      setStrokePoints([]);
      return;
    }
    if (dragStart && dragCurrent) {
      const x = Math.min(dragStart.x, dragCurrent.x);
      const y = Math.min(dragStart.y, dragCurrent.y);
      const w = Math.abs(dragCurrent.x - dragStart.x);
      const h = Math.abs(dragCurrent.y - dragStart.y);
      if (w >= 0.02 && h >= 0.015) {
        if (mode === 'crop' && onChangeCropRect) {
          onChangeCropRect({ x, y, w, h });
        } else if (mode === 'redact' && onAddRedaction) {
          onAddRedaction({
            id: crypto.randomUUID(),
            pageIndex,
            x,
            y,
            w,
            h,
            color: redactColor,
          });
        } else if (mode === 'edit-rect' && onAddAnnotation) {
          onAddAnnotation({
            id: crypto.randomUUID(),
            pageIndex,
            kind: 'rect',
            x,
            y,
            w,
            h,
            color: activeColor,
            opacity: 0.35,
          });
        }
      }
    }
    setDragStart(null);
    setDragCurrent(null);
  };

  const startMoveAnnotation = (e: React.PointerEvent<HTMLDivElement>, item: PdfAnnotationItem) => {
    e.stopPropagation();
    setSelectedId(item.id);
    if (!onUpdateAnnotation) return;
    const pt = toNormalized(e.clientX, e.clientY);
    const measured = measureBoxNormalized(e.currentTarget, item.w || 0.2, item.h || 0.06);
    stageRef.current?.setPointerCapture(e.pointerId);
    setActiveTransform({
      type: 'move',
      id: item.id,
      startPt: pt,
      origX: item.x,
      origY: item.y,
      boxW: measured.w,
      boxH: measured.h,
    });
  };

  const startResizeImage = (
    e: React.PointerEvent<HTMLButtonElement>,
    item: PdfAnnotationItem,
    corner: ResizeCorner
  ) => {
    e.stopPropagation();
    setSelectedId(item.id);
    if (!onUpdateAnnotation) return;
    const pt = toNormalized(e.clientX, e.clientY);
    const boxEl = e.currentTarget.parentElement;
    const measured = measureBoxNormalized(boxEl, item.w || 0.26, item.h || 0.1);
    stageRef.current?.setPointerCapture(e.pointerId);
    setActiveTransform({
      type: 'resize',
      id: item.id,
      corner,
      startPt: pt,
      origX: item.x,
      origY: item.y,
      origW: item.w || measured.w,
      origH: measured.h,
    });
  };

  const liveDragBox =
    dragStart && dragCurrent
      ? {
          x: Math.min(dragStart.x, dragCurrent.x),
          y: Math.min(dragStart.y, dragCurrent.y),
          w: Math.abs(dragCurrent.x - dragStart.x),
          h: Math.abs(dragCurrent.y - dragStart.y),
        }
      : null;

  const pageRedactions = redactions.filter((r) => r.pageIndex === pageIndex);
  const pageAnnotations = annotations.filter((a) => a.pageIndex === pageIndex);
  const pageFields = newFormFields.filter((f) => f.pageIndex === pageIndex);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-600 dark:text-slate-400">
          {helperText}
        </p>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={pageIndex <= 0}
            onClick={() => onChangePageIndex(Math.max(0, pageIndex - 1))}
            className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
            aria-label={prevPageLabel}
          >
            <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
          </button>
          <span className="text-xs font-mono tabular-nums px-2 text-slate-700 dark:text-slate-200">
            {pageIndex + 1} / {Math.max(1, pageCount)}
          </span>
          <button
            type="button"
            disabled={pageIndex >= pageCount - 1}
            onClick={() => onChangePageIndex(Math.min(pageCount - 1, pageIndex + 1))}
            className="min-h-[36px] min-w-[36px] p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center"
            aria-label={nextPageLabel}
          >
            <ChevronRight className="w-4 h-4 rtl:rotate-180" />
          </button>
        </div>
      </div>

      <div className="bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-2 sm:p-3 flex items-center justify-center overflow-hidden min-h-[300px] sm:min-h-[360px]">
        {loadingPage && !pagePreview ? (
          <div className="py-16 text-xs text-slate-500 dark:text-slate-400">{renderingLabel}</div>
        ) : pagePreview ? (
          <div
            ref={stageRef}
            data-cursor="crosshair"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className="relative inline-block max-w-full shadow-md border border-slate-300 dark:border-slate-700 bg-white select-none touch-none"
          >
            <img
              src={pagePreview.dataUrl}
              alt={`PDF ${pageIndex + 1}`}
              draggable={false}
              className="block max-w-full max-h-[62vh] sm:max-h-[540px] w-auto h-auto pointer-events-none object-contain"
            />

            {/* Crop Overlay */}
            {mode === 'crop' && cropRect && (
              <div
                style={{
                  left: `${cropRect.x * 100}%`,
                  top: `${cropRect.y * 100}%`,
                  width: `${cropRect.w * 100}%`,
                  height: `${cropRect.h * 100}%`,
                }}
                className="absolute border-2 border-blue-600 bg-blue-500/12 pointer-events-none"
              >
                <span className="absolute top-1 start-1 px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-mono tabular-nums shadow-sm">
                  {Math.round(cropRect.w * 100)}% × {Math.round(cropRect.h * 100)}%
                </span>
              </div>
            )}

            {/* Permanent Redactions */}
            {pageRedactions.map((box) => (
              <div
                key={box.id}
                style={{
                  left: `${box.x * 100}%`,
                  top: `${box.y * 100}%`,
                  width: `${box.w * 100}%`,
                  height: `${box.h * 100}%`,
                  backgroundColor: box.color || '#000000',
                }}
                className="absolute group"
              >
                {onRemoveRedaction && (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveRedaction(box.id);
                    }}
                    className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 absolute -top-3 -end-3 w-6 h-6 rounded-full bg-red-600 text-white flex items-center justify-center shadow"
                    title={removeLabel}
                    aria-label={removeLabel}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}

            {/* Annotations & Signatures */}
            {pageAnnotations.map((item) => {
              if (item.kind === 'text') {
                return (
                  <div
                    key={item.id}
                    data-cursor="move"
                    onPointerDown={(e) => startMoveAnnotation(e, item)}
                    style={{
                      left: `${item.x * 100}%`,
                      top: `${item.y * 100}%`,
                      color: item.color || '#0F172A',
                      fontSize: `${Math.max(10, Math.round((item.fontSize || 14) * 0.8))}px`,
                    }}
                    className={`absolute font-semibold whitespace-pre px-1.5 py-0.5 rounded bg-white/85 text-slate-900 group flex items-center gap-1 cursor-move ${
                      activeSelectedId === item.id
                        ? 'border-2 border-blue-600 ring-2 ring-blue-500/20'
                        : 'border border-blue-400/60'
                    }`}
                  >
                    <span>{item.text}</span>
                    {onRemoveAnnotation && (
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveAnnotation(item.id);
                        }}
                        className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 w-5 h-5 rounded-full bg-red-600 text-white text-xs flex items-center justify-center shrink-0"
                        aria-label={removeLabel}
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              }
              if (item.kind === 'rect') {
                return (
                  <div
                    key={item.id}
                    data-cursor="move"
                    onPointerDown={(e) => startMoveAnnotation(e, item)}
                    style={{
                      left: `${item.x * 100}%`,
                      top: `${item.y * 100}%`,
                      width: `${(item.w || 0.2) * 100}%`,
                      height: `${(item.h || 0.08) * 100}%`,
                      backgroundColor: item.color || '#F59E0B',
                      opacity: item.opacity ?? 0.35,
                    }}
                    className="absolute border border-slate-900/20 group cursor-move"
                  >
                    {onRemoveAnnotation && (
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveAnnotation(item.id);
                        }}
                        className="opacity-100 sm:opacity-0 sm:group-hover:opacity-100 absolute -top-2.5 -end-2.5 w-6 h-6 rounded-full bg-red-600 text-white text-xs flex items-center justify-center shadow"
                        aria-label={removeLabel}
                      >
                        ×
                      </button>
                    )}
                  </div>
                );
              }
              if (item.kind === 'image' && item.imageDataUrl) {
                const isSelected = activeSelectedId === item.id;
                const handleBase =
                  'absolute w-4 h-4 sm:w-3.5 sm:h-3.5 rounded-sm bg-white border-2 border-blue-600 shadow transition-opacity touch-none';
                const handleVis = isSelected
                  ? 'opacity-100'
                  : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100';

                return (
                  <div
                    key={item.id}
                    data-cursor="move"
                    onPointerDown={(e) => startMoveAnnotation(e, item)}
                    style={{
                      left: `${item.x * 100}%`,
                      top: `${item.y * 100}%`,
                      width: `${(item.w || 0.26) * 100}%`,
                    }}
                    className={`absolute group cursor-move select-none ${
                      isSelected
                        ? 'border-2 border-blue-600 bg-blue-500/5 ring-2 ring-blue-500/20 z-10'
                        : 'border border-dashed border-blue-500/70 hover:border-blue-600'
                    }`}
                  >
                    <img
                      src={item.imageDataUrl}
                      alt="Placed signature"
                      draggable={false}
                      className="w-full h-auto pointer-events-none block"
                    />

                    {onUpdateAnnotation && (
                      <>
                        <button
                          type="button"
                          onPointerDown={(e) => startResizeImage(e, item, 'nw')}
                          style={{ cursor: 'nwse-resize' }}
                          aria-label="Resize top-left"
                          className={`${handleBase} ${handleVis} -top-2 -left-2`}
                        />
                        <button
                          type="button"
                          onPointerDown={(e) => startResizeImage(e, item, 'ne')}
                          style={{ cursor: 'nesw-resize' }}
                          aria-label="Resize top-right"
                          className={`${handleBase} ${handleVis} -top-2 -right-2`}
                        />
                        <button
                          type="button"
                          onPointerDown={(e) => startResizeImage(e, item, 'sw')}
                          style={{ cursor: 'nesw-resize' }}
                          aria-label="Resize bottom-left"
                          className={`${handleBase} ${handleVis} -bottom-2 -left-2`}
                        />
                        <button
                          type="button"
                          onPointerDown={(e) => startResizeImage(e, item, 'se')}
                          style={{ cursor: 'nwse-resize' }}
                          aria-label="Resize bottom-right"
                          className={`${handleBase} opacity-100 -bottom-2 -right-2`}
                        />
                      </>
                    )}

                    {onRemoveAnnotation && (
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (activeSelectedId === item.id) {
                            setSelectedId(null);
                          }
                          onRemoveAnnotation(item.id);
                        }}
                        className={`${
                          isSelected ? 'opacity-100' : 'opacity-100 sm:opacity-0 sm:group-hover:opacity-100'
                        } absolute -top-7 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-red-600 text-white text-xs flex items-center justify-center shadow`}
                        aria-label={removeLabel}
                        title={removeLabel}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              }
              return null;
            })}

            {/* Freehand Strokes */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="absolute inset-0 w-full h-full pointer-events-none"
            >
              {pageAnnotations
                .filter((a) => a.kind === 'stroke' && a.points && a.points.length > 1)
                .map((a) => (
                  <polyline
                    key={a.id}
                    fill="none"
                    stroke={a.color || '#2563EB'}
                    strokeWidth="0.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={a.points!.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                  />
                ))}
              {strokePoints.length > 1 && (
                <polyline
                  fill="none"
                  stroke={activeColor}
                  strokeWidth="0.6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={strokePoints.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
                />
              )}
            </svg>

            {/* Inserted Form Fields */}
            {pageFields.map((nf) => (
              <div
                key={nf.id}
                style={{
                  left: `${nf.x * 100}%`,
                  top: `${nf.y * 100}%`,
                  width: `${nf.w * 100}%`,
                  height: `${nf.h * 100}%`,
                }}
                className="absolute border-2 border-blue-600 bg-blue-50/75 text-[10px] font-mono text-blue-900 px-1 flex items-center justify-between"
              >
                <span className="truncate">{nf.name}</span>
                {onRemoveFormField && (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveFormField(nf.id);
                    }}
                    aria-label={removeLabel}
                    className="w-5 h-5 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center shrink-0 ms-1"
                  >
                    ×
                  </button>
                )}
              </div>
            ))}

            {/* Live Selection Box */}
            {liveDragBox && (
              <div
                style={{
                  left: `${liveDragBox.x * 100}%`,
                  top: `${liveDragBox.y * 100}%`,
                  width: `${liveDragBox.w * 100}%`,
                  height: `${liveDragBox.h * 100}%`,
                }}
                className="absolute border-2 border-dashed border-blue-600 bg-blue-500/15 pointer-events-none"
              />
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
