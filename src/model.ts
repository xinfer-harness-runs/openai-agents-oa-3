import type { View } from "./table.js";
import { hint, weight } from "./rules/cards.js";

type Model = (view: View, signal: AbortSignal) => Promise<unknown>;
export function suggested(v: View) {
  if (v.phase !== "play") return { type: v.phase, card: v.eligible[0] };
  const cards = hint(v.hand, v.handLevel!, v.reading);
  return cards.length ? { type: "play", cards } : { type: "pass" };
}
export function fallback(v: View) {
  if (v.phase !== "play") return suggested(v);
  if (v.trick.top) return { type: "pass" };
  const low = v.hand.reduce((a, b) =>
    weight(a, v.handLevel!) <= weight(b, v.handLevel!) ? a : b,
  );
  return { type: "play", cards: [low] };
}
function model(name: string): Model {
  if (name === "fake") return async (v) => suggested(v);
  if (name === "fake-illegal") return async () => ({ type: "play", cards: [] });
  return async (view, signal) => {
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key || !name) return null;
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal,
      headers: {
        "content-type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: name,
        max_tokens: 512,
        system:
          'Play Guandan. Seats opposite yours are partners. Reply with one JSON object only. In play choose {"type":"play","cards":["3D"]} using a legal combination from your hand beating trick.top, or {"type":"pass"} only when following. In tribute or returnTribute use the phase as type and one eligible card as card. The heart of handLevel is wild.',
        messages: [{ role: "user", content: JSON.stringify(view) }],
      }),
    });
    if (!res.ok) return null;
    const answer = await res.json();
    return JSON.parse(
      answer.content.find((part: { type: string }) => part.type === "text")
        .text,
    );
  };
}
export async function ask(name: string, v: View) {
  if (v.remainingMs <= 0) return null;
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      model(name)(v, controller.signal),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => {
          controller.abort();
          resolve(null);
        }, v.remainingMs);
      }),
    ]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
