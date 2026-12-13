import { Play } from "./Play.js";
import "@fontsource-variable/noto-sans-sc";
import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { About } from "./About.js";
import "./style.css";
function King() {
  return (
    <svg
      viewBox="0 0 120 184"
      width="70%"
      fill="#192f32"
      stroke="#192f32"
      strokeWidth="2"
    >
      <defs>
        <g id="royal">
          <path fill="#d5a251" d="M5 8H12V91H5Z M1 66H18V73H1Z" />
          <path d="M22 97V72L48 54V32H92V63L114 75V98Z" />
          <path
            fill="#b83737"
            d="M23 73L43 62L84 98H54Z M77 98L108 72L117 82L97 98Z"
          />
          <path fill="#fff7dc" d="M47 21H83V44Q66 77 43 51L44 44L36 42Z" />
          <path d="M48 29L58 32L50 33Z M44 49Q56 43 66 50L55 50Q61 61 75 42L82 54L70 77Q48 71 44 49" />
          <path
            fill="#d5a251"
            d="M32 23L22 3L46 13L56 2L68 14L96 4L86 25Z M81 27Q88 48 75 56Q105 56 90 26Z"
          />
          <path
            fill="none"
            stroke="#e4b467"
            strokeWidth="4"
            d="M32 68L67 98M93 65L57 98"
          />
          <circle cx="57" cy="16" r="4" fill="#b83737" />
        </g>
      </defs>
      <use href="#royal" />
      <use href="#royal" transform="rotate(180 60 92)" />
    </svg>
  );
}
function Fan() {
  return (
    <div className="fan" aria-hidden="true">
      {["K♠", "2♥", "A♣"].map(([r, s]) => {
        const corner = (
          <span>
            {r}
            <br />
            {s}
          </span>
        );
        return (
          <div className="paper" key={s}>
            {corner}
            {r === "K" ? (
              <King />
            ) : r === "2" ? (
              <strong>
                ♥<br />♥
              </strong>
            ) : (
              <strong>♣</strong>
            )}
            {corner}
          </div>
        );
      })}
    </div>
  );
}
function Home({ zh }: { zh: boolean }) {
  const [failed, fail] = useState(false);
  return (
    <main className="home">
      <Fan />
      <div className="intro">
        <h1>{zh ? "掼蛋" : "Guandan"}</h1>
        <div className="subtitle">{zh ? "Guandan" : "掼 蛋"}</div>
        <p>
          {zh
            ? "四人两队的升级牌局。与三位机器人同桌，从2一路打到A。"
            : "A partnership card game. Play from two to ace with three bots at your table."}
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const res = await fetch("/api/practice", {
                method: "POST",
                body: JSON.stringify(
                  Object.fromEntries(new FormData(e.currentTarget)),
                ),
              });
              if (!res.ok) throw Error();
              const { tableId, seatToken } = await res.json();
              location.assign("/play/" + tableId + "?token=" + seatToken);
            } catch {
              fail(true);
            }
          }}
        >
          <label>
            {zh ? "昵称" : "Display name"}
            <input name="displayName" maxLength={32} />
          </label>
          <button className="gold">
            {zh ? "和三个机器人开一桌" : "Start a table with three bots"}
          </button>
          {failed && (
            <p>
              {zh
                ? "开桌失败，请重试。"
                : "Could not start the table. Please try again."}
            </p>
          )}
        </form>
      </div>
    </main>
  );
}
function App() {
  const [zh, set] = useState(localStorage.language === "zh-CN");
  const [label, build] = useState("");
  useEffect(() => {
    fetch("/config")
      .then((r) => r.json())
      .then((v) => build(v.label.toLowerCase()));
  }, []);
  useEffect(() => {
    document.documentElement.lang = localStorage.language = zh ? "zh-CN" : "en";
    document.title = zh ? "掼蛋" : "Guandan";
  }, [zh]);
  return (
    <>
      <nav>
        <a href="/" className="brand">
          <b>♣</b>
          {zh ? "掼蛋" : "Guandan"}
          {label && <small>{label}</small>}
        </a>
        <a href="/about">{zh ? "关于" : "About"}</a>
        <button onClick={() => set(!zh)}>{zh ? "English" : "中文"}</button>
      </nav>
      {location.pathname === "/about" ? (
        <About zh={zh} />
      ) : location.pathname.startsWith("/play/") ? (
        <Play zh={zh} />
      ) : (
        <Home zh={zh} />
      )}
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
