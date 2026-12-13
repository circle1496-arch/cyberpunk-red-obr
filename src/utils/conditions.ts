import type { RedSuiteRoomSyncData as State } from "../types/red";
import { TOKEN_STATUS_META } from "../utils/redDice";
import { getWoundState } from "../utils/redRules";
// -1: next start, -2: next end, positive: round boundaries.
export function advance(d: State, index: number, round: number): State {
  const timers = structuredClone(d.timers || {}),
    tokenStatuses = { ...d.tokenStatuses };
  const list = d.combat.combatants;
  for (const [id, map] of Object.entries(timers)) {
    for (const [k, n] of Object.entries(map)) {
      if (n > 0 && round > d.combat.round) map[k]--;
      if (
        !map[k] ||
        (n === -1 && id === list[index]?.tokenId) ||
        (n === -2 && id === list[d.combat.turnIndex]?.tokenId)
      ) {
        delete map[k];
        tokenStatuses[id] = (tokenStatuses[id] || []).filter((s) => s !== k);
        if (!tokenStatuses[id].length) delete tokenStatuses[id];
      }
    }
    if (!Object.keys(map).length) delete timers[id];
  }
  return { ...d, timers, tokenStatuses };
}
export function labels(d: State, id: string, hp?: number, max?: number) {
  const a = (d.tokenStatuses?.[id] || [])
    .filter((s) => TOKEN_STATUS_META[s])
    .map((s) => {
      const n = d.timers?.[id]?.[s],
        meta = TOKEN_STATUS_META[s];
      return { text: meta.short + (n === -1 ? "始" : n === -2 ? "终" : n || ""), color: meta.color };
    });
  if (hp !== undefined && max) {
    const w = getWoundState(hp, max);
    if (w !== "healthy")
      a.push(
        w === "seriously_wounded"
          ? { text: "重伤", color: "#ffb020" }
          : { text: "濒死", color: "#ff3852" },
      );
  }
  return a;
}
