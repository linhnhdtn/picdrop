"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  checkCredentials,
  createSession,
  SESSION_COOKIE,
  SESSION_DAYS,
} from "@/lib/session";

export type LoginState = { error?: string; username?: string };

export async function login(
  _: LoginState,
  form: FormData,
): Promise<LoginState> {
  const username = String(form.get("username") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!checkCredentials(username, password)) {
    return { error: "Sai tên đăng nhập hoặc mật khẩu.", username };
  }
  const https = (await headers()).get("x-forwarded-proto") === "https";
  (await cookies()).set(SESSION_COOKIE, createSession(), {
    httpOnly: true,
    sameSite: "lax",
    secure: https, // plain-HTTP deploys (IP, no domain yet) would never send a Secure cookie
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
  redirect("/");
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
