import { createContext, useContext, useEffect, useRef, useState } from "react";
import { microphone, type Call } from "./audio.js";

type Seat = { seatToken: string };
export function useRoomVoice() {
  const active = useRef<Call | null>(null);
  const [denied, setDenied] = useState(false);
  const [muted, mute] = useState(false);
  const [volume, setVolume] = useState(100);
  const [, route] = useState(location.pathname);
  const [connected, connect] = useState(false);

  // Keep the click-activated audio graph alive through lobby and game.
  function navigate(path: string, replace = false) {
    if (replace) history.replaceState(null, "", path);
    else history.pushState(null, "", path);
    route(path);
  }

  async function seat(
    enabled: boolean,
    claim: () => Promise<Seat & { tableId: string }>,
  ) {
    setDenied(false);
    let call: Call | undefined;
    if (enabled) {
      try {
        call = await microphone();
      } catch {
        setDenied(true);
        return;
      }
    }
    try {
      const result = await claim();
      if (call) {
        active.current = call;
        call.connect(result.tableId, result.seatToken);
        connect(true);
      }
      return result;
    } catch (error) {
      call?.close();
      throw error;
    }
  }

  useEffect(() => {
    const leave = () => active.current?.close();
    const back = () => location.reload();
    window.addEventListener("pagehide", leave);
    window.addEventListener("popstate", back);
    // A direct visit or reload has no live call. Verify this browser's seat
    // against the signed-in lobby before opening its microphone.
    const match = location.pathname.match(/^\/(tables|play)\/([^/]+)$/);
    if (match && localStorage.token) {
      const [, page, tableId] = match;
      const token = new URLSearchParams(location.search).get("token");
      void fetch("/api/tables/" + tableId, {
        headers: { Authorization: "Bearer " + localStorage.token },
      })
        .then(async (response) => {
          if (!response.ok) return;
          const room = await response.json();
          if (
            room.roomVoice &&
            room.seatToken &&
            (page === "tables" || room.seatToken === token)
          )
            await seat(true, async () => ({
              tableId,
              seatToken: room.seatToken,
            }));
        })
        .catch(() => {});
    }
    return () => {
      leave();
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("popstate", back);
    };
  }, []);
  return {
    seat,
    navigate,
    denied,
    connected,
    muted,
    volume,
    toggle() {
      active.current?.mute(!muted);
      mute(!muted);
    },
    adjust(value: number) {
      active.current?.volume(value);
      setVolume(value);
    },
  };
}
export const Voice = createContext<ReturnType<typeof useRoomVoice>>(null!);
export function MicAlert({ zh }: { zh: boolean }) {
  return useContext(Voice).denied ? (
    <p role="alert">
      {zh
        ? "房间语音需要麦克风。请允许访问后重试。"
        : "Room voice needs the microphone. Allow access and try again."}
    </p>
  ) : null;
}
export function VoiceControls({ zh }: { zh: boolean }) {
  const voice = useContext(Voice);
  if (!voice.connected) return null;
  return (
    <div className="voice">
      <button aria-pressed={voice.muted} onClick={voice.toggle}>
        <svg
          aria-hidden="true"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <rect x="9" y="2" width="6" height="13" rx="3" />
          <path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3M9 22h6" />
          {voice.muted && <path d="M2 2l20 20" />}
        </svg>
        {zh ? "静音" : "Mute"}
      </button>
      <label>
        {zh ? "房间音量" : "Room volume"}
        <input
          type="range"
          min="0"
          max="100"
          step="1"
          value={voice.volume}
          onChange={(e) => voice.adjust(e.target.valueAsNumber)}
        />
      </label>
      <span>{voice.volume}%</span>
    </div>
  );
}
