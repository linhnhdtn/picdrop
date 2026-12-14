// Browser-only helpers: downloads, clipboard, zip download, online state.
import { useSyncExternalStore } from "react";
import type { ImageDto } from "./images";

export type { ImageDto };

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
