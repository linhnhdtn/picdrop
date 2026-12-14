"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useOnline, type ImageDto } from "@/lib/client";
import { MAX_ZIP_FILES } from "@/lib/validators";
import { Gallery, type ListState } from "./Gallery";
import { logout } from "@/app/login/actions";
import { LogoIcon } from "./icons";
import { InstallButton, ServiceWorker } from "./Pwa";
import { Uploader } from "./Uploader";

export function PicDropApp() {
  const online = useOnline();
  const [query, setQuery] = useState("");
  const [list, setList] = useState<ListState>({
    items: [],
    total: 0,
    nextCursor: null,
    status: "loading",
  });
  const [toast, setToast] = useState<{
    id: number;
    msg: string;
    action?: ToastAction;
  } | null>(null);
  const reqRef = useRef<AbortController | null>(null);

  const notify = useCallback((msg: string, action?: ToastAction) => {
    setToast({ id: Date.now(), msg, action });
  }, []);

  const load = useCallback(async (q: string, cursor: string | null) => {
    reqRef.current?.abort(); // newest search wins
    const ctrl = new AbortController();
    reqRef.current = ctrl;
    setList((l) => ({ ...l, status: "loading" }));
    try {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (cursor) params.set("cursor", cursor);
      const res = await fetch(`/api/images?${params}`, { signal: ctrl.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: {
        items: ImageDto[];
        total: number;
        nextCursor: string | null;
      } = await res.json();
      setList((l) => ({
        items: cursor
          ? [
              ...l.items,
              ...data.items.filter((i) => !l.items.some((x) => x.id === i.id)),
            ]
          : data.items,
        total: data.total,
        nextCursor: data.nextCursor,
        status: "idle",
      }));
    } catch (e) {
      if ((e as Error).name !== "AbortError")
        setList((l) => ({ ...l, status: "error" }));
    }
  }, []);

  // Debounced search (first load runs immediately).
  const first = useRef(true);
  useEffect(() => {
    const t = setTimeout(
      () => load(query.trim(), null),
      first.current ? 0 : 300,
    );
    first.current = false;
    return () => clearTimeout(t);
  }, [query, load]);

  // Coming back online: refresh what the offline cache showed.
  const wasOnline = useRef(online);
  useEffect(() => {
    if (online && !wasOnline.current) load(query.trim(), null);
    wasOnline.current = online;
  }, [online, query, load]);

  const loadMore = useCallback(() => {
    if (list.nextCursor && list.status === "idle")
      load(query.trim(), list.nextCursor);
  }, [list.nextCursor, list.status, load, query]);

  /** For "Chọn tất cả": fetch the remaining pages (up to MAX_ZIP_FILES images). */
  const loadAll = useCallback(async (): Promise<ImageDto[]> => {
    let items = list.items;
    let cursor = list.nextCursor;
    while (cursor && items.length < MAX_ZIP_FILES) {
      const params = new URLSearchParams({ cursor });
      if (query.trim()) params.set("q", query.trim());
      const res = await fetch(`/api/images?${params}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: { items: ImageDto[]; nextCursor: string | null } =
        await res.json();
      items = [
        ...items,
        ...data.items.filter((i) => !items.some((x) => x.id === i.id)),
      ];
      cursor = data.nextCursor;
    }
    setList((l) => ({ ...l, items, nextCursor: cursor }));
    return items;
  }, [list.items, list.nextCursor, query]);

  const onUploaded = useCallback((img: ImageDto) => {
    setList((l) => ({ ...l, items: [img, ...l.items], total: l.total + 1 }));
  }, []);

  const onDeleted = useCallback((id: string) => {
    setList((l) => ({
      ...l,
      items: l.items.filter((i) => i.id !== id),
      total: Math.max(0, l.total - 1),
    }));
  }, []);

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1160px] items-center justify-between gap-4 px-4 py-2.5 md:px-6 md:py-3.5">
          <a
            href="#"
            className="flex items-center gap-2.5 text-slate-900 no-underline"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-blue-600 text-white md:h-9 md:w-9 md:rounded-[10px]">
              <LogoIcon className="h-[18px] w-[18px] md:h-5 md:w-5" />
            </span>
            <span className="text-[17px] font-bold md:text-lg">PicDrop</span>
          </a>
          <nav className="flex items-center gap-2">
            <a
              href="#upload"
              className="hidden rounded-lg px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 md:block"
            >
              Tải lên
            </a>
            <a
              href="#gallery"
              className="hidden rounded-lg px-3.5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 md:block"
            >
              Thư viện
            </a>
            <InstallButton />
            <button
              type="button"
              onClick={async () => {
                // Shared devices: drop cached lists/thumbnails, not just the cookie.
                if ("caches" in window) {
                  for (const k of await caches.keys()) await caches.delete(k);
                }
                await logout();
              }}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Đăng xuất
            </button>
          </nav>
        </div>
      </header>

      {!online && (
        <div
          role="status"
          className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900"
        >
          Bạn đang offline – chỉ xem được ảnh đã lưu trên máy.
        </div>
      )}

      <main className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col gap-4 px-4 pt-4 pb-14 md:gap-7 md:px-6 md:pt-8">
        <Uploader online={online} onUploaded={onUploaded} notify={notify} />
        <Gallery
          list={list}
          query={query}
          onQuery={setQuery}
          onLoadMore={loadMore}
          onLoadAll={loadAll}
          onRetry={() => load(query.trim(), null)}
          onDeleted={onDeleted}
          notify={notify}
        />
      </main>

      <ServiceWorker notify={notify} />
      <Toast toast={toast} onDone={() => setToast(null)} />
    </div>
  );
}

export type ToastAction = { label: string; run: () => void };

function Toast({
  toast,
  onDone,
}: {
  toast: { id: number; msg: string; action?: ToastAction } | null;
  onDone: () => void;
}) {
  useEffect(() => {
    if (!toast || toast.action) return; // toasts with an action stay until used
    const t = setTimeout(onDone, 3000);
    return () => clearTimeout(t);
  }, [toast, onDone]);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4"
    >
      {toast && (
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl bg-slate-900 py-2 pr-2 pl-4 text-sm text-white shadow-lg">
          <span className="py-2">{toast.msg}</span>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action?.run();
                onDone();
              }}
              className="h-11 rounded-lg bg-white/15 px-3 font-semibold hover:bg-white/25"
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
