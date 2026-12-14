import type { Metadata } from "next";
import { connection } from "next/server";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Đăng nhập · PicDrop" };

export default async function LoginPage() {
  await connection(); // nonce per request (strict CSP)
  return (
    <main className="flex flex-1 items-center justify-center p-4">
      <LoginForm />
    </main>
  );
}
