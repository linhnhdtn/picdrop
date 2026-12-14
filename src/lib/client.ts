// Browser-only helpers: share sheet, clipboard, zip download, online state.
import { useSyncExternalStore } from "react";
import type { ImageDto } from "./images";

export type { ImageDto };

/** Touch device with the Web Share API for files (iOS Safari, Android Chrome). */
export function canShareFiles(): boolean {
  if (typeof navigator === "undefined" || !navigator.canShare) return false;
  if (!matchMedia("(pointer: coarse)").matches) return false; // desktop: plain download
  try {
    return navigator.canShare({
      files: [new File([""], "x.jpg", { type: "image/jpeg" })],
    });
  } catch {
    return false;
  }
}

/**
 * Mobile: open the share sheet so iOS can "Save Image" into Photos.
 * Returns false when sharing is unavailable, so the caller falls back to a download.
 */
export async function shareImages(images: ImageDto[]): Promise<boolean> {
  if (!canShareFiles()) return false;
  const files = await Promise.all(
    images.map(async (img) => {
      const res = await fetch(`${img.downloadUrl}?inline=1`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return new File([await res.blob()], img.name, { type: img.mimeType });
    }),
  );
  if (!navigator.canShare({ files })) return false;
  try {
    await navigator.share({ files });
  } catch (e) {
    if ((e as DOMException).name === "AbortError") return true; // user closed the sheet
    throw e;
  }
  return true;
}

export function downloadOne(img: ImageDto) {
  const a = document.createElement("a");
  a.href = img.downloadUrl;
  a.download = img.name;
  a.click();
}

/**
 * Several separate files (not a zip), one after another: browsers drop downloads
 * fired in the same instant. Chrome asks once to allow multiple downloads.
 */
export async function downloadMany(
  images: ImageDto[],
  onProgress?: (done: number) => void,
): Promise<void> {
  for (let i = 0; i < images.length; i++) {
    downloadOne(images[i]);
    onProgress?.(i + 1);
    if (i < images.length - 1) await new Promise((r) => setTimeout(r, 400));
  }
}

/** A real form POST: the browser streams the zip to disk, nothing held in JS memory. */
export function downloadZip(ids: string[] | "all") {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = "/api/images/zip";
  const add = (name: string, value: string) => {
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.appendChild(input);
  };
  if (ids === "all") add("all", "1");
  else ids.forEach((id) => add("ids", id));
  document.body.appendChild(form);
  form.submit();
  form.remove();
}

export async function copyText(text: string): Promise<void> {
  await navigator.clipboard.writeText(text);
}

const subscribe = (cb: () => void) => {
  addEventListener("online", cb);
  addEventListener("offline", cb);
  return () => {
    removeEventListener("online", cb);
    removeEventListener("offline", cb);
  };
};
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}

const noSubscribe = () => () => {};
/** Browser-only capability, false during SSR; no setState-in-effect needed. */
export function useBrowserValue(get: () => boolean): boolean {
  return useSyncExternalStore(noSubscribe, get, () => false);
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}
