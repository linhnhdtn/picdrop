"use client";

import { useEffect, useRef, useState } from "react";
import { useBrowserValue } from "@/lib/client";
import type { ToastAction } from "./PicDropApp";
import { ShareIcon } from "./icons";

type InstallPromptEvent = Event & {
  prompt: () => Promise<{ outcome: string }>;
};

const isStandalone = () =>
  matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

const isIosSafari = () => {
  const ua = navigator.userAgent;
  const ios =
    /iPhone|iPad|iPod/.test(ua) ||
    (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
};

/** "Cài app": Android/desktop Chrome via beforeinstallprompt, iOS Safari via a how-to. */
export function InstallButton() {
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const installed = useBrowserValue(isStandalone);
  const ios = useBrowserValue(isIosSafari) && !installed;
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallPromptEvent);
    };
    const onInstalled = () => setPrompt(null);
    addEventListener("beforeinstallprompt", onPrompt);
    addEventListener("appinstalled", onInstalled);
    return () => {
      removeEventListener("beforeinstallprompt", onPrompt);
      removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed || (!prompt && !ios)) return null;

  return (
    <>
      <button
        type="button"
        onClick={async () => {
          if (prompt) {
            await prompt.prompt();
            setPrompt(null);
          } else dialog.current?.showModal();
        }}
        className="h-11 rounded-lg border border-blue-200 bg-blue-50 px-3.5 text-sm font-semibold text-blue-700 hover:bg-blue-100"
      >
        Cài app
      </button>
      {ios && (
        <dialog
          ref={dialog}
          aria-labelledby="ios-install-title"
          className="m-auto w-[min(92vw,400px)] rounded-2xl p-6 shadow-xl backdrop:bg-slate-900/40"
        >
          <h3 id="ios-install-title" className="text-lg font-semibold">
            Cài PicDrop lên iPhone
          </h3>
          <ol className="mt-4 flex flex-col gap-3 text-[15px]">
            <li className="flex items-center gap-3">
              <Step n={1} />
              <span>
                Nhấn nút <b>Chia sẻ</b>{" "}
                <ShareIcon className="inline h-5 w-5 align-text-bottom text-blue-600" />{" "}
                ở thanh dưới của Safari
              </span>
            </li>
            <li className="flex items-center gap-3">
              <Step n={2} />
              <span>
                Chọn <b>Thêm vào MH chính</b> (Add to Home Screen)
              </span>
            </li>
            <li className="flex items-center gap-3">
              <Step n={3} />
              <span>
                Nhấn <b>Thêm</b>. Mở PicDrop từ màn hình chính.
              </span>
            </li>
          </ol>
          <form method="dialog" className="mt-6 flex justify-end">
            <button className="h-11 rounded-[10px] bg-blue-600 px-5 text-sm font-semibold text-white">
              Đã hiểu
            </button>
          </form>
        </dialog>
      )}
    </>
  );
}

const Step = ({ n }: { n: number }) => (
  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-50 text-sm font-bold text-blue-700">
    {n}
  </span>
);

/** Registers the worker; a new deploy shows "Có bản mới – Tải lại". */
export function ServiceWorker({
  notify,
}: {
  notify: (msg: string, action?: ToastAction) => void;
}) {
  useEffect(() => {
    if (
      process.env.NODE_ENV !== "production" ||
      !("serviceWorker" in navigator)
    )
      return;
    const sw = navigator.serviceWorker;
    const hadController = !!sw.controller; // first install must not trigger a reload
    let reloading = false;

    const offerUpdate = (worker: ServiceWorker) =>
      notify("Có bản mới", {
        label: "Tải lại",
        run: () => worker.postMessage({ type: "SKIP_WAITING" }),
      });

    const onControllerChange = () => {
      if (!hadController || reloading) return;
      reloading = true;
      location.reload();
    };
    sw.addEventListener("controllerchange", onControllerChange);

    const kill = process.env.NEXT_PUBLIC_SW_KILL === "1" ? "&kill=1" : "";
    const register = (buildId: string) =>
      sw.register(`/sw.js?v=${buildId}${kill}`, { scope: "/" }).then((r) => {
        if (r.waiting && sw.controller) offerUpdate(r.waiting);
        r.addEventListener("updatefound", () => {
          const next = r.installing;
          next?.addEventListener("statechange", () => {
            if (next.state === "installed" && sw.controller) offerUpdate(next);
          });
        });
      });
    const ownBuild = process.env.NEXT_PUBLIC_BUILD_ID!;
    register(ownBuild);

    // An open tab only knows its own build. Ask the server which build is live:
    // a different id means a deploy happened, so install that build's worker.
    let latest = ownBuild;
    const checkForDeploy = async () => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        const { buildId } = (await res.json()) as { buildId?: string };
        if (buildId && buildId !== latest) {
          latest = buildId;
          await register(buildId);
        }
      } catch {
        // offline or server restarting: try again next time
      }
    };
    document.addEventListener("visibilitychange", checkForDeploy);
    const timer = setInterval(checkForDeploy, 5 * 60 * 1000);
    return () => {
      sw.removeEventListener("controllerchange", onControllerChange);
      document.removeEventListener("visibilitychange", checkForDeploy);
      clearInterval(timer);
    };
  }, [notify]);

  return null;
}
