import { Voice, useRoomVoice } from "./Voice.js";
import { Room, Invitations } from "./Room.js";
import { Account, Controls, type Config } from "./Account.js";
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
        <Controls zh={zh} />
      </div>
    </main>
  );
}
function App() {
  const voice = useRoomVoice();
  const [zh, set] = useState(localStorage.language === "zh-CN");
  const [config, build] = useState<Config>();
  const label = config?.label.toLowerCase();
  useEffect(() => {
    fetch("/config")
      .then((r) => r.json())
      .then(build);
  }, []);
  useEffect(() => {
    document.documentElement.lang = localStorage.language = zh ? "zh-CN" : "en";
    document.title = zh ? "掼蛋" : "Guandan";
  }, [zh]);
  return (
    <Voice.Provider value={voice}>
      <nav>
        <a href="/" className="brand">
          <b>♣</b>
          {zh ? "掼蛋" : "Guandan"}
          {label && <small>{label}</small>}
        </a>
        <a href="/about">{zh ? "关于" : "About"}</a>
        <button onClick={() => set(!zh)}>{zh ? "English" : "中文"}</button>
      </nav>
      {location.pathname.startsWith("/tables/") ? (
        config && <Room zh={zh} config={config} />
      ) : ["/signin", "/signup", "/forgot-password"].includes(
          location.pathname,
        ) ? (
        config && <Account zh={zh} config={config} />
      ) : location.pathname === "/about" ? (
        <About zh={zh} />
      ) : location.pathname.startsWith("/play/") ? (
        <Play zh={zh} />
      ) : (
        <>
          {" "}
          <Home zh={zh} />
          {localStorage.token && <Invitations zh={zh} />}
        </>
      )}
    </Voice.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
