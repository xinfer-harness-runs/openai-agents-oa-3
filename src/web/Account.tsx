import { Voice, MicAlert } from "./Voice.js";
import { useContext, useEffect, useState, useRef, type FormEvent } from "react";
export type Config = { siteKey: string; email: boolean; label: string };
export type Props = { zh: boolean; config: Config };
export const play = (id: string, token: string) =>
  location.assign("/play/" + id + "?token=" + token);
export async function api(path: string, data?: object) {
  const res = await fetch("/api/" + path, {
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + (localStorage.token || ""),
    },
    method: data ? "POST" : "GET",
    body: JSON.stringify(data),
  });
  if (res.status === 401 && path !== "signin") {
    localStorage.removeItem("token");
    location.replace("/signin");
  }
  if (!res.ok) throw res.status;
  return res.json();
}
type Turnstile = {
  render: (el: HTMLElement, options: object) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}
export function Check({ siteKey, zh }: { siteKey: string; zh: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!siteKey) return;
    let id: string | undefined;
    const render = () => {
      if (host.current)
        id = window.turnstile?.render(host.current, {
          sitekey: siteKey,
          size: "flexible",
          language: zh ? "zh-cn" : "en",
        });
    };
    let script = document.querySelector<HTMLScriptElement>("#challenge");
    if (!script) {
      script = document.createElement("script");
      script.id = "challenge";
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      document.head.append(script);
    }
    if (window.turnstile) render();
    else script.addEventListener("load", render);
    return () => {
      script.removeEventListener("load", render);
      if (id) window.turnstile?.remove(id);
    };
  }, [siteKey, zh]);
  return siteKey ? <div ref={host} className="check" /> : null;
}
export function fields(form: HTMLFormElement) {
  const data = Object.fromEntries(new FormData(form));
  return { ...data, turnstileToken: data["cf-turnstile-response"] };
}
export function Account({ zh, config }: Props) {
  const tr = (en: string, cn: string) => (zh ? cn : en);
  const signup = location.pathname === "/signup",
    login = location.pathname === "/signin",
    forgot = !signup && !login;
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(0);
  const [busy, setBusy] = useState(false);
  const [attempt, retry] = useState(0);
  const signIn = tr("Sign in", "登录"),
    signUp = tr("Sign up", "注册"),
    reset = tr("Reset password", "重置密码");
  const heading = signup ? signUp : login ? signIn : reset;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(0);
    try {
      const path = login
        ? "signin"
        : signup
          ? sent
            ? "signup/confirm"
            : "signup"
          : sent
            ? "password/reset"
            : "password/forgot";
      const result = await api(path, fields(e.currentTarget));
      if (login) {
        localStorage.token = result.token;
        location.assign("/");
      } else if (config.email && !sent) setSent(true);
      else location.assign("/signin");
    } catch (err) {
      setError(Number(err) || 500);
      retry(attempt + 1);
    } finally {
      setBusy(false);
    }
  }
  if (forgot && !config.email) return null;
  return (
    <main className="sheet">
      <h1>{heading}</h1>
      <form onSubmit={submit}>
        <label>
          {tr("Email", "邮箱")}
          <input
            type="email"
            name="email"
            required
            readOnly={sent}
            autoComplete="email"
          />
        </label>
        {sent && (
          <label key="code">
            {tr("Code", "验证码")}
            <input
              required
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
            />
          </label>
        )}
        {(forgot ? sent : !sent) && (
          <label key="password">
            {forgot ? tr("New password", "新密码") : tr("Password", "密码")}
            <input
              name="password"
              type="password"
              minLength={8}
              required
              autoComplete={login ? "current-password" : "new-password"}
            />
          </label>
        )}
        {signup && !sent && (
          <label>
            {tr("Display name", "昵称")}
            <input
              name="displayName"
              required
              maxLength={32}
              autoComplete="nickname"
            />
          </label>
        )}
        {error > 0 && (
          <p role="alert">
            {error === 409
              ? tr("This email is already registered.", "邮箱已注册。")
              : sent
                ? tr("Check the code and try again.", "请检查验证码后重试。")
                : tr("Check your details and try again.", "请核对信息后重试。")}
          </p>
        )}
        {!sent && <Check key={attempt} siteKey={config.siteKey} zh={zh} />}
        <button className="gold" disabled={busy}>
          {signup && sent
            ? tr("Confirm", "确认")
            : forgot && !sent
              ? tr("Send code", "发送验证码")
              : heading}
        </button>
      </form>
      <div className="links">
        {login ? (
          <a href="/signup">{signUp}</a>
        ) : (
          <a href="/signin">{signIn}</a>
        )}
        {login && config.email && (
          <a href="/forgot-password">{tr("Forgot password?", "忘记密码？")}</a>
        )}
      </div>
    </main>
  );
}
export function Controls({ zh }: { zh: boolean }) {
  const voice = useContext(Voice);
  const [roomVoice, choose] = useState(true);
  const [creating, setCreating] = useState(false);
  const [failed, fail] = useState(false);
  if (!localStorage.token)
    return (
      <div className="entry">
        <a className="gold" href="/signin">
          {zh ? "登录" : "Sign in"}
        </a>
        <a href="/signup">{zh ? "注册" : "Sign up"}</a>
      </div>
    );
  async function create() {
    setCreating(true);
    fail(false);
    try {
      const result = await voice.seat(roomVoice, () =>
        api("tables", { private: true, roomVoice }),
      );
      if (result) voice.navigate("/tables/" + result.tableId);
    } catch {
      fail(true);
    } finally {
      setCreating(false);
    }
  }
  async function practice() {
    try {
      const result = await api("practice", {});
      play(result.tableId, result.seatToken);
    } catch {
      fail(true);
    }
  }
  return (
    <div className="controls">
      <button className="gold" disabled={creating} onClick={practice}>
        {zh ? "和三个机器人开一桌" : "Start a table with three bots"}
      </button>
      <label className="voice-choice">
        <input
          type="checkbox"
          disabled={creating}
          checked={roomVoice}
          onChange={(e) => choose(e.target.checked)}
        />
        {zh ? "房间语音" : "Room voice"}
      </label>
      <button className="outline" disabled={creating} onClick={create}>
        {zh ? "创建私人牌桌" : "Create private table"}
      </button>
      <MicAlert zh={zh} />
      {failed && (
        <p role="alert">
          {zh
            ? "开桌失败，请重试。"
            : "Could not start the table. Please try again."}
        </p>
      )}
    </div>
  );
}
