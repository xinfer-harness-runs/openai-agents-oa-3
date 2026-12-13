import { VoiceControls, MicAlert } from "./Voice.js";
import { useEffect, useState, useRef } from "react";
import type { View } from "../table.js";
import { hint, weight } from "../rules/cards.js";
import "./play.css";

const faces: Record<string, string> = {
  J: "jack",
  Q: "queen",
  K: "king",
  A: "ace",
};
const suits: Record<string, string[]> = {
  H: ["♥", "hearts", "红桃"],
  C: ["♣", "clubs", "梅花"],
  D: ["♦", "diamonds", "方块"],
  S: ["♠", "spades", "黑桃"],
};
export function nameCard(c: string, zh: boolean) {
  if (c === "BJ") return zh ? "大王" : "big joker";
  if (c === "SJ") return zh ? "小王" : "small joker";
  const r = c.slice(0, -1),
    s = suits[c.at(-1)!];
  return zh ? s[2] + r : (faces[r] ?? r) + " of " + s[1];
}
function Face({ c }: { c: string }) {
  const suit = c.at(-1)!;
  return (
    <span
      className={"face " + ("HD".includes(suit) || c === "BJ" ? "red" : "")}
    >
      {suit === "J" ? (
        <>
          <b>JOKER</b>★
        </>
      ) : (
        <>
          {c.slice(0, -1)}
          <span>{suits[suit][0]}</span>
        </>
      )}
    </span>
  );
}
function useSeat() {
  const socket = useRef<WebSocket | null>(null);
  const [v, update] = useState<View>();
  const [selected, select] = useState<number[]>([]);
  const [error, setError] = useState(false);
  const [seconds, tick] = useState(0);
  const [warnings, warn] = useState<NonNullable<View["timeout"]>[]>([]);
  const [offline, disconnect] = useState(false);
  useEffect(() => {
    const token = new URLSearchParams(location.search).get("token");
    let disposed = false,
      retry = 0,
      deadline = 0,
      repeat = 0;
    const audio = new AudioContext();
    const enable = () => audio.resume();
    window.addEventListener("pointerdown", enable);
    window.addEventListener("keydown", enable);
    function chime() {
      const osc = audio.createOscillator(),
        volume = audio.createGain();
      osc.frequency.value = 740;
      volume.gain.setValueAtTime(0.18, audio.currentTime);
      volume.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.55);
      osc.connect(volume).connect(audio.destination);
      osc.start();
      osc.stop(audio.currentTime + 0.55);
    }
    const countdown = () =>
      tick(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    const timer = setInterval(countdown, 150);
    const dismissals: number[] = [];
    let attempts = 0;
    function connect() {
      const ws = new WebSocket(
        (location.protocol === "https:" ? "wss://" : "ws://") +
          location.host +
          "/ws?token=" +
          encodeURIComponent(token ?? ""),
      );
      socket.current = ws;
      ws.onclose = (e) => {
        if (disposed) return;
        disconnect(true);
        if (e.code !== 4001 && e.code !== 4003)
          retry = window.setTimeout(
            connect,
            Math.min(6000, 300 * 2 ** attempts++) * (1 + Math.random() * 0.4),
          );
      };
      ws.onmessage = (event) => {
        const state = JSON.parse(event.data);
        if (state.type === "error") {
          setError(true);
          return;
        }
        const view: View = state;
        attempts = 0;
        disconnect(false);
        setError(false);
        if (view.timeout?.action !== "wait") select([]);
        deadline = Date.now() + view.remainingMs;
        countdown();
        update(view);
        clearInterval(repeat);
        const note = view.timeout;
        warn((list) => list.filter((n) => n.action !== "wait"));
        if (!note) return;
        warn((list) => [...list, note]);
        if (note.action !== "wait")
          dismissals.push(
            window.setTimeout(
              () => warn((list) => list.filter((n) => n !== note)),
              3300,
            ),
          );
        if (note.seat === view.seat) {
          chime();
          if (note.action === "wait")
            repeat = window.setInterval(chime, 1000 * view.clockSeconds);
        }
      };
    }
    connect();
    return () => {
      disposed = true;
      socket.current?.close();
      clearInterval(timer);
      clearInterval(repeat);
      clearTimeout(retry);
      dismissals.forEach(clearTimeout);
      window.removeEventListener("pointerdown", enable);
      window.removeEventListener("keydown", enable);
      audio.close();
    };
  }, []);
  return {
    v,
    selected,
    select,
    error,
    offline,
    seconds,
    warnings,
    send: (data: unknown) => socket.current?.send(JSON.stringify(data)),
  };
}
const en = ["you", "next opponent", "partner", "previous opponent"],
  cn = ["我", "下家", "对家", "上家"];
function announcement(v: View, zh: boolean, who: (seat: number) => string) {
  const t = v.tribute;
  if (!t) return "";
  if (t.refused)
    return zh
      ? "抗贡：进贡方持有两张大王。"
      : "Tribute refused. The givers hold both big jokers.";
  const messages: string[] = [];
  if (!t.exchanges.length) {
    const from = t.givers.map(who).join(zh ? "和" : " and ");
    const to = v
      .lastFinished!.slice(0, t.givers.length)
      .map(who)
      .join(zh ? "和" : " and ");
    messages.push(
      zh
        ? from + "向" + to + "进贡。"
        : "Tribute from " + from + " to " + to + ".",
    );
    for (const [seat, card] of Object.entries(v.offers))
      messages.push(
        who(+seat) +
          (zh ? "已进贡" : " gave the ") +
          nameCard(card, zh) +
          (zh ? "。" : "."),
      );
  }
  for (const e of t.exchanges) {
    const a = who(e.from),
      b = who(e.to),
      card = nameCard(e.card, zh);
    messages.push(
      zh
        ? a + "向" + b + "进贡" + card + "。"
        : a + " gave " + b + " the " + card + ".",
    );
    if (e.returned) {
      const back = nameCard(e.returned, zh);
      messages.push(
        zh
          ? b + "向" + a + "还贡" + back + "。"
          : b + " returned the " + back + " to " + a + ".",
      );
    }
  }
  if (v.eligible.length)
    messages.push(
      v.phase === "tribute"
        ? zh
          ? "进贡最大的牌（逢人配除外）。"
          : "Give your highest card except a wild heart."
        : zh
          ? "还贡2至10，没有则还最小的牌。"
          : "Return a card from 2 to 10, or your lowest if none.",
    );
  return messages
    .map((s) => s[0].toUpperCase() + s.slice(1))
    .join(zh ? "" : " ");
}
export function Play({ zh }: { zh: boolean }) {
  const { v, selected, select, error, seconds, warnings, send, offline } =
    useSeat();
  const tr = (a: string, b: string) => (zh ? b : a);
  if (!v)
    return (
      <p>
        {offline
          ? tr("Disconnected", "连接中断")
          : tr("Connecting…", "连接中…")}
      </p>
    );
  const { seat, phase, pending, handLevel, levels, tribute } = v;
  const mine = pending.includes(seat),
    giving = phase === "tribute" || phase === "returnTribute";
  const who = (i: number) => (zh ? cn : en)[(i - seat + 4) % 4];
  const level = handLevel ?? "2",
    team = seat % 2;
  const hand = v.hand.toSorted(
    (a, b) => weight(b, level) - weight(a, level) || a.localeCompare(b),
  );
  const turn =
    phase === "matchOver"
      ? tr("Match over", "比赛结束")
      : phase === "handOver"
        ? tr("Hand over", "本局结束")
        : phase === "waiting"
          ? tr("Waiting for deal", "等待发牌")
          : mine
            ? tr("Your turn", "轮到你出牌")
            : tr("Turn · ", "轮到") + pending.map(who).join(" / ");
  const suggest = () => {
    const choices = giving
      ? v.eligible.slice(0, 1)
      : hint(hand, level, v.reading);
    const copy = hand.slice();
    select(
      choices.map((card) => {
        const i = copy.indexOf(card);
        copy[i] = "";
        return i;
      }),
    );
  };
  const received = tribute?.exchanges.find(
    (e) => e.to === seat || e.from === seat,
  );
  const incoming = received?.to === seat ? received.card : received?.returned;
  const marked = !v.started && incoming ? hand.indexOf(incoming) : -1;
  const places = v.started ? v.finished : (v.lastFinished ?? []);
  const pass = tr("Pass", "过");
  return (
    <main className="game">
      <VoiceControls zh={zh} />
      <MicAlert zh={zh} />
      <header>
        <div role="status" aria-label={tr("levels", "级别")}>
          {zh
            ? "我方：" + levels[team] + "。对方：" + levels[1 - team] + "。"
            : "Your team: " +
              levels[team] +
              ". Other team: " +
              levels[1 - team] +
              "."}
        </div>
        <strong role="status" aria-label={tr("turn", "回合")}>
          {turn}
        </strong>
        <div className="clock">
          <span aria-hidden="true">◷</span>{" "}
          <span role="timer" aria-label={tr("time left", "剩余时间")}>
            {seconds}
          </span>
        </div>
      </header>
      <div className="felt">
        <div className="medal">
          {v.winner !== null ? (
            v.winner === team ? (
              tr("Victory", "胜利")
            ) : (
              tr("Defeat", "失败")
            )
          ) : (
            <>
              {tr("Level", "级牌")} <b>{handLevel ?? "–"}</b>
            </>
          )}
        </div>
        {[0, 1, 2, 3].map((offset) => {
          const i = (seat + offset) % 4,
            n = v.cardsLeft[i],
            place = places.indexOf(i);
          const last = v.lastPlays[i],
            given =
              v.offers[i] ??
              tribute?.exchanges.find((e) => e.to === i)?.returned;
          const cards =
            last && last !== "pass"
              ? last.cards
              : !v.started && given
                ? [given]
                : [];
          return (
            <section
              aria-label={who(i)}
              key={i}
              className={
                "seat s" + offset + (pending.includes(i) ? " active" : "")
              }
            >
              <div className="identity">
                <strong>{who(i)}</strong>
                {i === seat && v.displayName && (
                  <span className="nickname">{v.displayName}</span>
                )}
                <span>
                  {zh ? n + "张" : n + (n === 1 ? " card" : " cards")}
                </span>
              </div>
              <div className="played">
                {place >= 0 && (
                  <span className="place">
                    {
                      (zh
                        ? ["头游", "二游", "三游", "末游"]
                        : ["1st", "2nd", "3rd", "4th"])[place]
                    }
                  </span>
                )}
                {last === "pass"
                  ? pass
                  : cards.map((c, j) => (
                      <span
                        key={j}
                        className="mini"
                        role="img"
                        aria-label={nameCard(c, zh)}
                        title={nameCard(c, zh)}
                      >
                        <Face c={c} />
                      </span>
                    ))}
              </div>
            </section>
          );
        })}
      </div>
      <div className="actions">
        <button
          className="gold"
          disabled={!mine || !selected.length}
          onClick={() =>
            send(
              giving
                ? { type: phase, card: hand[selected[0]] }
                : { type: "play", cards: selected.map((i) => hand[i]) },
            )
          }
        >
          {tr("Play", "出牌")}
        </button>
        <button
          disabled={!mine || !v.trick.top || phase !== "play"}
          onClick={() => send({ type: "pass" })}
        >
          {pass}
        </button>
        <button disabled={!mine} onClick={suggest}>
          {tr("Hint", "提示")}
        </button>
      </div>
      <section className="hand" aria-label={tr("your hand", "我的手牌")}>
        {hand.map((c, i) => (
          <button
            key={i}
            className={
              (c === level + "H" ? "wild " : "") +
              (marked === i ? "received" : "")
            }
            aria-label={nameCard(c, zh)}
            aria-description={
              marked === i ? tr("Received", "收到的牌") : undefined
            }
            aria-pressed={selected.includes(i)}
            disabled={giving && !v.eligible.includes(c)}
            onClick={() =>
              select(
                selected.includes(i)
                  ? selected.filter((j) => j !== i)
                  : giving
                    ? [i]
                    : [...selected, i],
              )
            }
          >
            <Face c={c} />
          </button>
        ))}
      </section>
      {tribute && (
        <div
          className="exchange"
          role="status"
          aria-label={tr("tribute", "进贡")}
        >
          {announcement(v, zh, who)}
        </div>
      )}
      <div className="notices">
        {warnings.map((w, i) => {
          const name = who(w.seat);
          const action =
            w.action === "wait"
              ? tr(
                  "waiting for " + name + " to lead.",
                  "等待" + name + "出牌。",
                )
              : name +
                (w.action === "pass"
                  ? tr(" passed.", "已过。")
                  : w.action === "tribute"
                    ? tr(" gave tribute.", "已进贡。")
                    : tr(" returned tribute.", "已还贡。"));
          return (
            <div role="alert" key={i}>
              {tr("Time is up: ", "时间到：") + action}
            </div>
          );
        })}
        {(error || offline) && (
          <div>
            {offline
              ? tr("Connection lost", "连接中断")
              : tr(
                  "Invalid play. Try a different selection.",
                  "出牌不合法，请重新选择。",
                )}
          </div>
        )}
      </div>
    </main>
  );
}
