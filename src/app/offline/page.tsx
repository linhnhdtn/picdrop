import type { Metadata } from "next";
import { connection } from "next/server";

export const metadata: Metadata = { title: "Offline · PicDrop" };

// Shown by the service worker when there is no network and no cached app page.
export default async function Offline() {
  await connection(); // nonce per request (strict CSP)
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-2xl font-bold">Bạn đang offline</h1>
      <p className="max-w-sm text-slate-600">
        Không có kết nối mạng. Khi có mạng trở lại, mở lại PicDrop để xem và tải
        ảnh.
      </p>
      {/* Full reload on purpose: a client-side <Link> would need the network for RSC data. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a
        href="/"
        className="inline-flex h-11 items-center rounded-[10px] bg-blue-600 px-5 font-semibold text-white"
      >
        Thử lại
      </a>
    </main>
  );
}
