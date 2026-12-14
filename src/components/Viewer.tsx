"use client";

import { useEffect, useRef } from "react";
import { formatDate, type ImageDto } from "@/lib/client";
import { formatBytes } from "@/lib/validators";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseIcon,
  DownloadIcon,
} from "./icons";

const fullUrl = (img: ImageDto) => `${img.downloadUrl}?inline=1`;

/** Full-screen viewer on a native <dialog>: Esc, focus trap and backdrop come free. */
export function Viewer({
  images,
  index,
  hasMore,
  onIndex,
  onClose,
  onLoadMore,
  onDownload,
}: {
  images: ImageDto[];
  index: number | null;
  hasMore: boolean;
  onIndex: (i: number) => void;
  onClose: () => void;
  onLoadMore: () => void;
  onDownload: (img: ImageDto) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const touchX = useRef<number | null>(null);
  const img = index === null ? null : images[index];

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (img && !d.open) d.showModal();
    if (!img && d.open) d.close();
  }, [img]);

  // Near the end of what is loaded: fetch the next page so "next" keeps working.
  // Also warm the neighbours so stepping through feels instant.
  useEffect(() => {
    if (index === null) return;
    if (hasMore && index >= images.length - 2) onLoadMore();
    for (const n of [images[index + 1], images[index - 1]]) {
      if (n) new Image().src = fullUrl(n);
    }
  }, [index, images, hasMore, onLoadMore]);

  const hasPrev = index !== null && index > 0;
  const hasNext = index !== null && index < images.length - 1;
  const prev = () => hasPrev && onIndex(index - 1);
  const next = () => hasNext && onIndex(index + 1);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-label={img ? `Xem ảnh ${img.name}` : "Xem ảnh"}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") prev();
        if (e.key === "ArrowRight") next();
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-slate-950 p-0 text-white backdrop:bg-slate-950"
    >
      {img && (
        <div className="flex h-full flex-col">
          <header className="flex items-center gap-3 px-3 py-2 md:px-5">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold md:text-base">
                {img.name}
              </div>
              <div className="truncate text-xs text-slate-300">
                {formatBytes(img.size)}
                {img.width && img.height
                  ? ` · ${img.width}×${img.height}`
                  : ""}{" "}
                · {formatDate(img.createdAt)} · {index! + 1}/{images.length}
                {hasMore ? "+" : ""}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onDownload(img)}
              className="flex h-11 items-center gap-2 rounded-lg bg-white/10 px-3.5 text-sm font-semibold hover:bg-white/20"
            >
              <DownloadIcon className="h-4 w-4" />
              <span className="hidden sm:inline">Tải về</span>
            </button>
            <button
              type="button"
              autoFocus
              aria-label="Đóng"
              onClick={onClose}
              className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-white/10"
            >
              <CloseIcon className="h-5 w-5" />
            </button>
          </header>

          <div
            className="relative flex min-h-0 flex-1 items-center justify-center p-2 md:px-16"
            onClick={(e) => e.target === e.currentTarget && onClose()} // click on the backdrop
            onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
            onTouchEnd={(e) => {
              if (touchX.current === null) return;
              const dx = e.changedTouches[0].clientX - touchX.current;
              touchX.current = null;
              if (dx > 50) prev();
              if (dx < -50) next();
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- full-size original, streamed by the API */}
            <img
              key={img.id}
              src={fullUrl(img)}
              alt={img.name}
              // The cached thumbnail shows instantly while the original loads.
              style={{ backgroundImage: `url(${img.thumbUrl})` }}
              className="max-h-full max-w-full bg-contain bg-center bg-no-repeat object-contain"
            />
            {hasPrev && (
              <button
                type="button"
                aria-label="Ảnh trước"
                onClick={prev}
                className="absolute left-2 hidden h-12 w-12 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 md:left-4 md:flex"
              >
                <ChevronLeftIcon className="h-6 w-6" />
              </button>
            )}
            {hasNext && (
              <button
                type="button"
                aria-label="Ảnh sau"
                onClick={next}
                className="absolute right-2 hidden h-12 w-12 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 md:right-4 md:flex"
              >
                <ChevronRightIcon className="h-6 w-6" />
              </button>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
