"use client";

import { useActionState } from "react";
import { login, type LoginState } from "./actions";

const input =
  "h-11 rounded-[10px] border border-slate-300 bg-white px-3.5 text-base outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/20";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(
    login,
    {},
  );
  return (
    <form
      action={action}
      className="flex w-full max-w-sm flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
    >
      <h1 className="text-2xl font-bold">PicDrop</h1>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Tên đăng nhập
        <input
          name="username"
          required
          autoComplete="username"
          autoCapitalize="none"
          defaultValue={state.username}
          key={state.username} // keep what was typed after a failed attempt
          className={input}
        />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Mật khẩu
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className={input}
        />
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      )}
      <button
        disabled={pending}
        className="h-11 rounded-[10px] bg-slate-900 font-semibold text-white hover:bg-slate-700 disabled:opacity-60"
      >
        {pending ? "Đang đăng nhập…" : "Đăng nhập"}
      </button>
    </form>
  );
}
