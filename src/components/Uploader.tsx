"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ImageDto } from "@/lib/client";
import { formatBytes, MAX_FILES_PER_REQUEST } from "@/lib/validators";
import { CloseIcon, RetryIcon, UploadIcon } from "./icons";

const ACCEPT = "image/jpeg,image/png,image/webp,image/gif"; // iOS converts HEIC to JPG for these
const PARALLEL = 3;

type Status = "queued" | "uploading" | "done" | "error" | "canceled";
type Item = {
  key: string;
  file: File;
  preview: string;
  status: Status;
  loaded: number;
  error?: string;
  retryable?: boolean; // network/429/5xx: worth retrying; validation errors are not
};

function upload(
  file: File,
  onProgress: (loaded: number) => void,
): { xhr: XMLHttpRequest; done: Promise<ImageDto> } {
  // XHR, not fetch: fetch has no upload progress events.
  const xhr = new XMLHttpRequest();
  const done = new Promise<ImageDto>((resolve, reject) => {
    xhr.upload.onprogress = (e) => onProgress(e.loaded);
    // Retryable: network errors, rate limit, server errors. Not: bad type/size (4xx).
    const fail = (msg: string) =>
      reject(
        Object.assign(new Error(msg), {
          retryable:
            xhr.status === 0 || xhr.status === 429 || xhr.status >= 500,
        }),
      );
    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText);
        const r = body.results?.[0];
        if (r?.ok) return resolve(r.image);
        fail(r?.error ?? body.error ?? `Lỗi ${xhr.status}`);
      } catch {
        fail(
          xhr.status === 429
            ? "Tải lên quá nhanh, thử lại sau"
            : xhr.status === 413
              ? "Ảnh quá lớn (tối đa 200 MB)"
              : `Lỗi ${xhr.status}`,
        );
      }
    };
    xhr.onerror = () => fail("Mất kết nối");
    xhr.onabort = () => reject(new DOMException("canceled", "AbortError"));
  });
  const form = new FormData();
  form.append("files", file);
  xhr.open("POST", "/api/uploads");
  xhr.send(form);
  return { xhr, done };
}

let seq = 0;

export function Uploader({
  online,
  onUploaded,
  notify,
}: {
  online: boolean;
  onUploaded: (img: ImageDto) => void;
  notify: (msg: string) => void;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Scheduler state lives in refs: it drives side effects, not rendering.
  const queue = useRef<Item[]>([]);
  const xhrs = useRef(new Map<string, XMLHttpRequest>());
  const previews = useRef(new Set<string>());

  const patch = useCallback(
    (key: string, p: Partial<Item>) =>
      setItems((list) => list.map((i) => (i.key === key ? { ...i, ...p } : i))),
    [],
  );

  /** Start queued uploads until PARALLEL are running. */
  // A hoisted function: it calls itself again when an upload finishes.
  function pump() {
    while (xhrs.current.size < PARALLEL && queue.current.length > 0) {
      const item = queue.current.shift()!;
      patch(item.key, { status: "uploading", loaded: 0, error: undefined });
      const { xhr, done } = upload(item.file, (loaded) =>
        patch(item.key, { loaded }),
      );
      xhrs.current.set(item.key, xhr);
      done
        .then((img) => {
          patch(item.key, { status: "done", loaded: item.file.size });
          onUploaded(img);
          setTimeout(() => remove(item), 1000); // done rows clear themselves; errors stay
        })
        .catch((e: Error & { retryable?: boolean }) =>
          patch(
            item.key,
            e.name === "AbortError"
              ? { status: "canceled" }
              : { status: "error", error: e.message, retryable: e.retryable },
          ),
        )
        .finally(() => {
          xhrs.current.delete(item.key);
          pump();
        });
    }
  }

  const enqueue = (item: Item) => {
    queue.current.push(item);
    pump();
  };

  const addFiles = (fileList: FileList | File[]) => {
    let files = Array.from(fileList);
    if (files.length > MAX_FILES_PER_REQUEST) {
      notify(
        `Tối đa ${MAX_FILES_PER_REQUEST} ảnh mỗi lần, đã lấy ${MAX_FILES_PER_REQUEST} ảnh đầu`,
      );
      files = files.slice(0, MAX_FILES_PER_REQUEST);
    }
    const next: Item[] = files.map((file) => {
      // Quick client-side checks; the server re-checks the real bytes.
      const error = !ACCEPT.split(",").includes(file.type)
        ? "Chỉ nhận JPG, PNG, WEBP, GIF"
        : undefined;
      const preview = error ? "" : URL.createObjectURL(file);
      if (preview) previews.current.add(preview);
      return {
        key: `${Date.now()}-${++seq}`, // not crypto.randomUUID: missing on plain-HTTP origins
        file,
        preview,
        status: error ? "error" : "queued",
        loaded: 0,
        error,
      };
    });
    setItems((list) => [...next, ...list]);
    next.filter((i) => i.status === "queued").forEach(enqueue);
  };

  // Abort uploads and free object URLs when leaving the page.
  useEffect(() => {
    const x = xhrs.current;
    const p = previews.current;
    return () => {
      x.forEach((xhr) => xhr.abort());
      p.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const cancel = (item: Item) => {
    const xhr = xhrs.current.get(item.key);
    if (xhr) return xhr.abort(); // status becomes "canceled" in the upload callback
    queue.current = queue.current.filter((i) => i.key !== item.key);
    patch(item.key, { status: "canceled" });
  };
  const retry = (item: Item) => {
    patch(item.key, { status: "queued", error: undefined, loaded: 0 });
    enqueue(item);
  };
  const remove = (item: Item) => {
    URL.revokeObjectURL(item.preview);
    previews.current.delete(item.preview);
    setItems((list) => list.filter((i) => i.key !== item.key));
  };
  const clearFinished = () => {
    items
      .filter((i) => i.status !== "queued" && i.status !== "uploading")
      .forEach(remove);
  };

  const active = items.some(
    (i) => i.status === "queued" || i.status === "uploading",
  );

  return (
    <section
      id="upload"
      aria-label="Tải ảnh lên"
      className="flex flex-col gap-4"
      onDragOver={(e) => {
        if (!online) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node))
          setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (online && e.dataTransfer.files.length)
          addFiles(e.dataTransfer.files);
      }}
    >
      <div className="hidden md:block">
        <h1 className="text-[28px] font-bold tracking-tight">
          Upload &amp; tải ảnh
        </h1>
        <p className="mt-1.5 text-[15px] text-slate-600">
          Kéo thả ảnh để tải lên, xem lại và tải về bất cứ lúc nào.
        </p>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files?.length) addFiles(e.target.files);
          e.target.value = ""; // allow picking the same file again
        }}
      />

      {/* Desktop: drop zone */}
      <div
        className={`hidden flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed bg-white px-6 py-10 text-center transition md:flex ${
          dragging ? "border-blue-600 bg-blue-50" : "border-blue-300"
        } ${online ? "" : "opacity-60"}`}
      >
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-blue-600">
          <UploadIcon className="h-7 w-7" />
        </div>
        <div className="text-[17px] font-semibold">Kéo thả ảnh vào đây</div>
        <div className="text-sm text-slate-600">hoặc</div>
        <button
          type="button"
          disabled={!online}
          onClick={() => inputRef.current?.click()}
          className="inline-flex min-h-11 items-center rounded-[10px] bg-blue-600 px-5 text-[15px] font-semibold text-white hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
        >
          Chọn ảnh từ máy
        </button>
        <div className="text-[13px] text-slate-500">
          {online
            ? `JPG, PNG, WEBP, GIF · tối đa ${MAX_FILES_PER_REQUEST} ảnh mỗi lần`
            : "Đang offline: không thể tải ảnh lên"}
        </div>
      </div>

      {/* Mobile: one big button (library, camera or files) */}
      <button
        type="button"
        disabled={!online}
        onClick={() => inputRef.current?.click()}
        className="flex min-h-13 items-center justify-center gap-2.5 rounded-xl bg-blue-600 text-base font-semibold text-white active:bg-blue-700 disabled:opacity-60 md:hidden"
      >
        <UploadIcon className="h-5 w-5" />
        {online ? "Tải ảnh lên" : "Offline – không thể tải lên"}
      </button>

      {items.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2">
          <ul aria-live="polite">
            {items.map((item) => {
              const pct =
                item.status === "done"
                  ? 100
                  : Math.round(
                      (item.loaded / Math.max(item.file.size, 1)) * 100,
                    );
              const label =
                item.status === "uploading"
                  ? `${pct}% · ${formatBytes(item.loaded)} / ${formatBytes(item.file.size)}`
                  : item.status === "queued"
                    ? "Đang chờ"
                    : item.status === "done"
                      ? "Hoàn tất"
                      : item.status === "canceled"
                        ? "Đã huỷ"
                        : item.error;
              return (
                <li key={item.key} className="flex items-center gap-3.5 py-2.5">
                  {item.preview ? (
                    // eslint-disable-next-line @next/next/no-img-element -- local blob preview
                    <img
                      src={item.preview}
                      alt=""
                      // Not decodable (e.g. a fake .jpg): show the plain tile instead.
                      onError={(e) =>
                        (e.currentTarget.style.visibility = "hidden")
                      }
                      className="h-10 w-10 shrink-0 rounded-lg bg-red-100 object-cover"
                    />
                  ) : (
                    <div className="h-10 w-10 shrink-0 rounded-lg bg-red-100" />
                  )}
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex justify-between gap-3 text-sm">
                      <span className="truncate font-medium">
                        {item.file.name}
                      </span>
                      <span
                        className={`whitespace-nowrap ${item.status === "error" ? "text-red-700" : "text-slate-600"}`}
                      >
                        {label}
                      </span>
                    </div>
                    <div
                      className="h-1.5 overflow-hidden rounded-full bg-slate-200"
                      role="progressbar"
                      aria-label={`Tiến trình ${item.file.name}`}
                      aria-valuenow={pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                    >
                      <div
                        className={`h-1.5 rounded-full transition-[width] ${
                          item.status === "done"
                            ? "bg-green-600"
                            : item.status === "error" ||
                                item.status === "canceled"
                              ? "bg-slate-300"
                              : "bg-blue-600"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                  {item.status === "queued" || item.status === "uploading" ? (
                    <button
                      type="button"
                      aria-label={`Huỷ tải lên ${item.file.name}`}
                      onClick={() => cancel(item)}
                      className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                    >
                      <CloseIcon className="h-[18px] w-[18px]" />
                    </button>
                  ) : (item.status === "error" && item.retryable) ||
                    item.status === "canceled" ? (
                    <button
                      type="button"
                      aria-label={`Thử lại ${item.file.name}`}
                      disabled={!online}
                      onClick={() => retry(item)}
                      className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                    >
                      <RetryIcon className="h-[18px] w-[18px]" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Ẩn ${item.file.name}`}
                      onClick={() => remove(item)}
                      className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
                    >
                      <CloseIcon className="h-[18px] w-[18px]" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {!active && (
            <button
              type="button"
              onClick={clearFinished}
              className="mb-1 h-11 text-sm font-medium text-blue-700 hover:underline"
            >
              Ẩn danh sách
            </button>
          )}
        </div>
      )}
    </section>
  );
}
