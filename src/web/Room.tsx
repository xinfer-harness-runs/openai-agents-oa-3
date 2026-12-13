import { Voice, VoiceControls, MicAlert } from "./Voice.js";
import { useContext, useState, useEffect, type FormEvent } from "react";
import { api, Check, fields, type Props } from "./Account.js";
interface Invitation {
  tableId: string;
  creatorName: string;
}
export function Invitations({ zh }: { zh: boolean }) {
  const [list, set] = useState<Invitation[]>([]);
  useEffect(() => {
    const load = () =>
      api("invitations")
        .then(set)
        .catch(() => {});
    load();
    const interval = setInterval(load, 3000);
    return () => clearInterval(interval);
  }, []);
  const title = zh ? "收到的邀请" : "Invitations";
  return (
    <section className="invites">
      <h2>{title}</h2>
      <ul aria-label={title}>
        {list.map((i) => (
          <li key={i.tableId}>
            <a href={"/tables/" + i.tableId}>{i.creatorName}</a>
          </li>
        ))}
      </ul>
      {!list.length && <p>{zh ? "暂无邀请。" : "You have no invitations."}</p>}
    </section>
  );
}
type Lobby = {
  roomVoice: boolean;
  creator: boolean;
  started: boolean;
  seatToken: string | null;
  seats: ({ name?: string; kind: string } | null)[];
};
export function Room({ zh, config }: Props) {
  const voice = useContext(Voice);
  const path = location.pathname.slice(1);
  const tr = (en: string, cn: string) => (zh ? cn : en);
  const [room, set] = useState<Lobby>();
  const [status, notify] = useState(0);
  const [attempt, retry] = useState(0);
  const [busy, setBusy] = useState(false);
  async function load() {
    const next: Lobby = await api(path);
    if (next.started && next.seatToken)
      voice.navigate(
        "/play/" + path.split("/")[1] + "?token=" + next.seatToken,
        true,
      );
    else set(next);
  }
  useEffect(() => {
    const poll = () => load().catch((e) => notify(Number(e) || 500));
    poll();
    const timer = setInterval(poll, 800);
    return () => clearInterval(timer);
  }, []);
  const free = room?.seats.indexOf(null) ?? -1;
  async function action(route: string, data: object = {}) {
    if (busy) return;
    setBusy(true);
    notify(0);
    try {
      const request = () => api(path + "/" + route, data);
      if (route === "join") {
        if (
          !(await voice.seat(!!room?.roomVoice, async () => ({
            ...(await request()),
            tableId: path.split("/")[1],
          })))
        )
          return;
      } else await request();
      await load();
      if (route === "invite") notify(200);
    } catch (e) {
      notify(Number(e) || 500);
    } finally {
      if (route === "invite") retry(attempt + 1);
      setBusy(false);
    }
  }
  function invite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void action("invite", fields(e.currentTarget));
  }
  const seats = tr("seats", "座位");
  return (
    <main className="sheet lobby">
      <h1>{tr("Private table", "私人牌桌")}</h1>
      {room && (
        <>
          <ul aria-label={seats}>
            {room.seats.map((person, i) => (
              <li key={i}>
                <small>
                  {zh ? "座位" : "Seat"} {i + 1}
                </small>
                <strong>
                  {!person
                    ? tr("empty", "空位")
                    : (person.name ??
                      (person.kind === "bot"
                        ? tr("bot", "机器人")
                        : tr("AI player", "AI玩家")))}
                </strong>
              </li>
            ))}
          </ul>
          <VoiceControls zh={zh} />
          <MicAlert zh={zh} />
          {room.started ? (
            <p>{tr("Match started", "比赛已开始")}</p>
          ) : room.creator ? (
            <>
              <form onSubmit={invite}>
                <label>
                  {tr("Invite by email", "邮箱邀请")}
                  <input type="email" name="email" required />
                </label>
                {config.email && (
                  <Check key={attempt} siteKey={config.siteKey} zh={zh} />
                )}
                <button disabled={busy}>{tr("Invite", "邀请")}</button>
              </form>
              {status === 200 && (
                <p role="status">{tr("Invitation sent.", "邀请已发送。")}</p>
              )}
              <div className="fill">
                {["bot", "model"].map((kind) => (
                  <button
                    key={kind}
                    disabled={busy || free < 0}
                    onClick={() => action("seats/" + free + "/ai", { kind })}
                  >
                    {kind === "bot"
                      ? tr("Add bot", "添加机器人")
                      : tr("Add AI player", "添加AI玩家")}
                  </button>
                ))}
              </div>
              <button
                className="gold"
                disabled={busy || free >= 0}
                onClick={() => action("start")}
              >
                {tr("Start match", "开始比赛")}
              </button>
            </>
          ) : room.seatToken ? (
            <p>{tr("Waiting for the host to start.", "等待房主开始比赛。")}</p>
          ) : (
            <button
              className="gold"
              disabled={busy}
              onClick={() => action("join")}
            >
              {tr("Join", "加入")}
            </button>
          )}
        </>
      )}
      {status >= 400 && (
        <p role="alert">
          {status === 429
            ? tr(
                "Invitation limit reached. Try again later.",
                "邀请次数已达上限，请稍后再试。",
              )
            : status === 404
              ? tr("Account or table not found.", "找不到账号或牌桌。")
              : tr(
                  "Request declined. Check your invitation and try again.",
                  "请求被拒绝，请核对邀请后重试。",
                )}
        </p>
      )}
    </main>
  );
}
