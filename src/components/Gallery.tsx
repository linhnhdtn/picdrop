"use client";

import { useEffect, useRef, useState } from "react";
import {
  canShareFiles,
  copyText,
  downloadMany,
  downloadOne,
  downloadZip,
  formatDate,
  shareImages,
  useBrowserValue,
  type ImageDto,
} from "@/lib/client";
import { formatBytes, MAX_ZIP_FILES } from "@/lib/validators";
import {
  DownloadIcon,
  LinkIcon,
  SearchIcon,
  ShareIcon,
  TrashIcon,
} from "./icons";
import { Viewer } from "./Viewer";

export type ListState = {
  items: ImageDto[];
  total: number;
  nextCursor: string | null;
  status: "loading" | "idle" | "error";
};

const SHARE_MAX = 10; // iOS share sheet limit for saving to Photos

export function Gallery({
  list,
  query,
  onQuery,
  onLoadMore,
  onLoadAll,
  onRetry,
  onDeleted,
  notify,
}: {
  list: ListState;
  query: string;
  onQuery: (q: string) => void;
  onLoadMore: () => void;
  onLoadAll: () => Promise<ImageDto[]>;
  onRetry: () => void;
  onDeleted: (id: string) => void;
  notify: (msg: string) => void;
}) {
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState<ImageDto[] | null>(null);
  const [sharing, setSharing] = useState(false);
  const [downloading, setDownloading] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [viewing, setViewing] = useState<number | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);

  const mobileShare = useBrowserValue(canShareFiles);

  // Infinite scroll; the "Xem thêm" button stays as a keyboard/no-JS-observer fallback.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !list.nextCursor || list.status !== "idle") return;
    const io = new IntersectionObserver(
      (entries) => entries[0].isIntersecting && onLoadMore(),
      { rootMargin: "600px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [list.nextCursor, list.status, onLoadMore]);

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else if (n.size < MAX_ZIP_FILES) n.add(id);
      else notify(`Tối đa ${MAX_ZIP_FILES} ảnh mỗi lần`);
      return n;
    });
  const [selectingAll, setSelectingAll] = useState(false);
  const allSelected =
    list.items.length > 0 &&
    !list.nextCursor &&
    list.items.every((i) => selected.has(i.id));
  const toggleAll = async () => {
    if (allSelected) return setSelected(new Set());
    setSelectingAll(true);
    try {
      const items = await onLoadAll();
      setSelected(new Set(items.slice(0, MAX_ZIP_FILES).map((i) => i.id)));
      if (list.total > MAX_ZIP_FILES) {
        notify(`Đã chọn ${MAX_ZIP_FILES} ảnh mới nhất (tối đa mỗi lần)`);
      }
    } catch {
      notify("Không tải được danh sách ảnh, thử lại sau");
    } finally {
      setSelectingAll(false);
    }
  };
  const stopSelecting = () => {
    setSelecting(false);
    setSelected(new Set());
  };

  const saveOne = async (img: ImageDto) => {
    try {
      if (!(await shareImages([img]))) downloadOne(img);
    } catch {
      downloadOne(img); // share refused (e.g. lost user gesture): plain download
    }
  };

  const saveSelected = async () => {
    const picked = list.items.filter((i) => selected.has(i.id));
    if (picked.length === 0) return;
    if (mobileShare && picked.length <= SHARE_MAX) {
      setSharing(true);
      try {
        if (await shareImages(picked)) return stopSelecting();
      } catch {
        notify("Không mở được bảng chia sẻ, chuyển sang tải từng ảnh");
      } finally {
        setSharing(false);
      }
    }
    setDownloading({ done: 0, total: picked.length });
    try {
      await downloadMany(picked, (done) =>
        setDownloading({ done, total: picked.length }),
      );
      notify(`Đã tải ${picked.length} ảnh`);
    } finally {
      setDownloading(null);
    }
    stopSelecting();
  };

  const copyLink = async (img: ImageDto) => {
    try {
      await copyText(new URL(img.downloadUrl, location.href).href);
      notify("Đã sao chép link ảnh");
    } catch {
      notify("Không sao chép được link");
    }
  };

  const confirmDelete = async () => {
    const imgs = confirming ?? [];
    setConfirming(null);
    if (imgs.length === 0) return;
    const results = await Promise.all(
      imgs.map(async (img) => {
        const res = await fetch(`/api/images/${img.id}`, {
          method: "DELETE",
        }).catch(() => null);
        const ok = !!res && (res.ok || res.status === 404); // 404: already gone
        if (ok) onDeleted(img.id);
        return ok;
      }),
    );
    const failed = results.filter((ok) => !ok).length;
    if (failed) notify(`Không xoá được ${failed} ảnh, thử lại sau`);
    else
      notify(
        imgs.length === 1
          ? `Đã xoá "${imgs[0].name}"`
          : `Đã xoá ${imgs.length} ảnh`,
      );
    if (selecting) stopSelecting();
  };

  return (
    <section
      id="gallery"
      aria-label="Thư viện ảnh"
      className="flex flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold md:text-xl">
          Thư viện{" "}
          <span className="font-medium text-slate-500">· {list.total} ảnh</span>
        </h2>
        <div className="flex w-full flex-wrap items-center gap-2.5 md:w-auto">
          <label className="flex h-11 basis-full items-center gap-2 rounded-[10px] border border-slate-300 bg-white px-3 md:basis-auto focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-600/20 md:flex-none">
            <SearchIcon className="h-4 w-4 text-slate-500" />
            <span className="sr-only">Tìm ảnh</span>
            <input
              type="search"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder="Tìm theo tên file…"
              className="w-full min-w-0 bg-transparent text-sm outline-none md:w-52"
            />
          </label>
          {selecting ? (
            <>
              <button
                type="button"
                onClick={stopSelecting}
                className="h-11 flex-1 rounded-[10px] border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 md:flex-none"
              >
                Huỷ chọn
              </button>
              <button
                type="button"
                onClick={toggleAll}
                disabled={selectingAll || list.items.length === 0}
                aria-pressed={allSelected}
                className="h-11 flex-1 rounded-[10px] border border-slate-300 bg-white px-3.5 text-sm font-medium whitespace-nowrap text-slate-700 hover:bg-slate-50 disabled:opacity-50 md:flex-none"
              >
                {selectingAll
                  ? "Đang chọn…"
                  : allSelected
                    ? "Bỏ chọn tất cả"
                    : "Chọn tất cả"}
              </button>
              <button
                type="button"
                disabled={selected.size === 0}
                onClick={() =>
                  setConfirming(list.items.filter((i) => selected.has(i.id)))
                }
                className="h-11 flex-1 rounded-[10px] border border-red-200 bg-white px-3.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 md:flex-none"
              >
                Xoá
              </button>
              <button
                type="button"
                disabled={selected.size === 0 || sharing || !!downloading}
                onClick={saveSelected}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-[10px] bg-slate-900 px-4 text-sm font-semibold whitespace-nowrap text-white hover:bg-slate-700 disabled:opacity-50 md:flex-none"
              >
                {mobileShare && selected.size <= SHARE_MAX ? (
                  <ShareIcon className="h-4 w-4" />
                ) : (
                  <DownloadIcon className="h-4 w-4" />
                )}
                {sharing ? (
                  "Đang chuẩn bị…"
                ) : downloading ? (
                  `Đang tải ${downloading.done}/${downloading.total}…`
                ) : mobileShare && selected.size <= SHARE_MAX ? (
                  `Lưu ${selected.size} ảnh`
                ) : (
                  <>
                    <span className="md:hidden">Tải {selected.size}</span>
                    <span className="hidden md:inline">
                      Tải {selected.size} ảnh
                    </span>
                  </>
                )}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={list.items.length === 0}
                onClick={() => setSelecting(true)}
                className="h-11 flex-1 rounded-[10px] border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 md:flex-none"
              >
                Chọn nhiều
              </button>
              <button
                type="button"
                disabled={list.total === 0}
                onClick={() => downloadZip("all")}
                className="hidden h-11 items-center gap-2 rounded-[10px] bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50 md:flex"
                title={
                  list.total > MAX_ZIP_FILES
                    ? `Tải ${MAX_ZIP_FILES} ảnh mới nhất`
                    : undefined
                }
              >
                <DownloadIcon className="h-4 w-4" />
                Tải tất cả (.zip)
              </button>
            </>
          )}
        </div>
      </div>

      {list.status === "error" && list.items.length === 0 ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-800">
          Không tải được thư viện.{" "}
          <button
            type="button"
            onClick={onRetry}
            className="h-11 font-semibold underline"
          >
            Thử lại
          </button>
        </div>
      ) : list.status === "loading" && list.items.length === 0 ? (
        <ul
          className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4"
          aria-busy
        >
          {Array.from({ length: 8 }, (_, i) => (
            <li
              key={i}
              className="h-[190px] animate-pulse rounded-xl bg-slate-200 md:h-[268px]"
            />
          ))}
        </ul>
      ) : list.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-600">
          {query
            ? `Không có ảnh nào khớp "${query}".`
            : "Chưa có ảnh nào. Hãy tải ảnh đầu tiên lên."}
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
          {list.items.map((img, idx) => {
            const isSel = selected.has(img.id);
            return (
              <li
                key={img.id}
                className={`relative flex flex-col overflow-hidden rounded-xl border bg-white ${
                  isSel
                    ? "border-blue-600 ring-2 ring-blue-600"
                    : "border-slate-200"
                }`}
              >
                {selecting && (
                  <label className="absolute inset-0 z-10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isSel}
                      onChange={() => toggle(img.id)}
                      className="absolute top-2 left-2 h-6 w-6 accent-blue-600"
                    />
                    <span className="sr-only">Chọn {img.name}</span>
                  </label>
                )}
                <button
                  type="button"
                  onClick={() => setViewing(idx)}
                  aria-label={`Xem ${img.name}`}
                  className="block cursor-zoom-in focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- thumbs are already sized WEBP, cached by the SW */}
                  <img
                    src={img.thumbUrl}
                    alt=""
                    width={480}
                    height={320}
                    loading={idx < 4 ? "eager" : "lazy"}
                    fetchPriority={idx < 4 ? "high" : "auto"}
                    decoding="async"
                    className="h-28 w-full bg-slate-100 object-cover md:h-[170px]"
                  />
                </button>
                <div className="flex flex-col gap-0.5 px-2.5 pt-2 md:px-3.5 md:pt-3">
                  <div
                    className="truncate text-[13px] font-semibold md:text-sm"
                    title={img.name}
                  >
                    {img.name}
                  </div>
                  <div className="truncate text-xs text-slate-500">
                    {formatBytes(img.size)}
                    <span className="hidden md:inline">
                      {img.width && img.height
                        ? ` · ${img.width}×${img.height}`
                        : ""}{" "}
                      · {formatDate(img.createdAt)}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-1 px-2.5 pt-2 pb-2.5 md:pr-2 md:pl-3.5">
                  <button
                    type="button"
                    onClick={() => saveOne(img)}
                    aria-label={`Tải về ${img.name}`}
                    className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-blue-50 text-sm font-semibold text-blue-700 hover:bg-blue-100 md:h-10"
                  >
                    <DownloadIcon className="h-4 w-4" />
                    Tải về
                  </button>
                  <button
                    type="button"
                    onClick={() => copyLink(img)}
                    aria-label={`Sao chép link ${img.name}`}
                    className="hidden h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 md:flex"
                  >
                    <LinkIcon className="h-[18px] w-[18px]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming([img])}
                    aria-label={`Xoá ${img.name}`}
                    className="hidden h-11 w-11 items-center justify-center rounded-lg text-red-700 hover:bg-red-50 md:flex"
                  >
                    <TrashIcon className="h-[18px] w-[18px]" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {list.nextCursor && (
        <div ref={sentinel} className="flex justify-center">
          <button
            type="button"
            onClick={onLoadMore}
            disabled={list.status === "loading"}
            className="h-11 rounded-[10px] border border-slate-300 bg-white px-5 text-sm font-medium hover:bg-slate-50 disabled:opacity-60"
          >
            {list.status === "loading" ? "Đang tải…" : "Xem thêm"}
          </button>
        </div>
      )}

      <Viewer
        images={list.items}
        index={viewing}
        hasMore={!!list.nextCursor}
        onIndex={setViewing}
        onClose={() => setViewing(null)}
        onLoadMore={onLoadMore}
        onDownload={saveOne}
      />

      <ConfirmDialog
        images={confirming}
        onCancel={() => setConfirming(null)}
        onConfirm={confirmDelete}
      />
    </section>
  );
}

/** Native <dialog>: focus trap, Esc and backdrop for free. */
function ConfirmDialog({
  images,
  onCancel,
  onConfirm,
}: {
  images: ImageDto[] | null;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (images && !d.open) d.showModal();
    if (!images && d.open) d.close();
  }, [images]);

  return (
    <dialog
      ref={ref}
      onClose={onCancel}
      aria-labelledby="confirm-title"
      className="m-auto w-[min(92vw,400px)] rounded-2xl p-6 shadow-xl backdrop:bg-slate-900/40"
    >
      <h3 id="confirm-title" className="text-lg font-semibold">
        {images && images.length > 1
          ? `Xoá ${images.length} ảnh?`
          : "Xoá ảnh này?"}
      </h3>
      <p className="mt-2 text-sm break-words text-slate-600">
        {images && images.length > 1
          ? "Các ảnh đã chọn sẽ bị xoá khỏi thư viện."
          : `"${images?.[0]?.name ?? ""}" sẽ bị xoá khỏi thư viện.`}
      </p>
      <div className="mt-6 flex justify-end gap-2">
        <button
          type="button"
          autoFocus
          onClick={onCancel}
          className="h-11 rounded-[10px] border border-slate-300 px-4 text-sm font-medium hover:bg-slate-50"
        >
          Huỷ
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="h-11 rounded-[10px] bg-red-700 px-4 text-sm font-semibold text-white hover:bg-red-800"
        >
          Xoá ảnh
        </button>
      </div>
    </dialog>
  );
}
