import type { Combatant, RedCharacter, RedSuiteRoomSyncData } from "../types/red";
import { calcMaxHp } from "./redRules";

type Links = Pick<RedSuiteRoomSyncData, "combat" | "tokenLinks" | "npcVitals">;

export function cardId(d: Links, c: Combatant) {
  return (c.tokenId && d.tokenLinks[c.tokenId]) || c.characterId;
}

// A reused NPC card is a template. Damage belongs to each individual encounter entry.
export function independentNpc(d: Links, id: string) {
  const entries = d.combat.combatants.filter(c => cardId(d, c) === id);
  if (entries.length > 1) return true;
  const tokens = new Set(Object.keys(d.tokenLinks).filter(t => d.tokenLinks[t] === id));
  if (entries[0]?.tokenId) tokens.add(entries[0].tokenId);
  return tokens.size > 1 || [...tokens].some(t => Boolean(d.npcVitals?.[t]));
}

export function applySheet(d: RedSuiteRoomSyncData, sheet: RedCharacter) {
  const independent = sheet.isNpc && independentNpc(d, sheet.id);
  const maxHp = calcMaxHp(sheet.stats.BODY, sheet.stats.WILL, sheet.maxHpOverride);
  const combatants = d.combat.combatants.map(c => {
    if (cardId(d, c) !== sheet.id) return c;
    return {
      ...c, characterId: sheet.id, isNpc: Boolean(sheet.isNpc), ref: sheet.stats.REF,
      maxHp, headMaxSp: sheet.armor.headMaxSp, bodyMaxSp: sheet.armor.bodyMaxSp,
      currentHp: independent ? Math.min(c.currentHp, maxHp) : sheet.currentHp,
      headSp: independent ? Math.min(c.headSp, sheet.armor.headMaxSp) : sheet.armor.headSp,
      bodySp: independent ? Math.min(c.bodySp, sheet.armor.bodyMaxSp) : sheet.armor.bodySp,
    };
  });
  return { ...d, combat: { ...d.combat, combatants } };
}

type Values = Pick<Combatant, "currentHp" | "headSp" | "bodySp">;

export function tokenVitals(d: Links, token: string, sheet: RedCharacter) {
  const entry = d.combat.combatants.find(c => c.tokenId === token);
  if (entry) return entry;
  const stored = sheet.isNpc && d.npcVitals?.[token];
  const [currentHp, headSp, bodySp] = stored || [sheet.currentHp, sheet.armor.headSp, sheet.armor.bodySp];
  return { currentHp, headSp, bodySp, headMaxSp: sheet.armor.headMaxSp, bodyMaxSp: sheet.armor.bodyMaxSp,
    maxHp: calcMaxHp(sheet.stats.BODY, sheet.stats.WILL, sheet.maxHpOverride) };
}

export function setTokenVitals(d: RedSuiteRoomSyncData, token: string, v: Values): RedSuiteRoomSyncData {
  const { currentHp, headSp, bodySp } = v;
  if (d.combat.combatants.some(c => c.tokenId === token)) {
    return { ...d, combat: { ...d.combat, combatants: d.combat.combatants.map(c =>
      c.tokenId === token ? { ...c, currentHp, headSp, bodySp } : c) } };
  }
  return { ...d, npcVitals: { ...d.npcVitals, [token]: [currentHp, headSp, bodySp] } };
}

// Transfer ownership across initiative changes without storing duplicate HP in room metadata.
export function transferVitals(prev: RedSuiteRoomSyncData, next: RedSuiteRoomSyncData) {
  const stored = { ...next.npcVitals };
  for (const t of Object.keys(stored))
    if (!next.tokenLinks[t] || prev.tokenLinks[t] !== next.tokenLinks[t]) delete stored[t];
  for (const c of prev.combat.combatants) {
    const t = c.tokenId;
    if (!t || !c.isNpc || !prev.tokenLinks[t] || prev.tokenLinks[t] !== next.tokenLinks[t]) continue;
    if (!next.combat.combatants.some(v => v.tokenId === t) && independentNpc(prev, prev.tokenLinks[t]))
      stored[t] = [c.currentHp, c.headSp, c.bodySp];
  }
  for (const c of next.combat.combatants) {
    if (!c.tokenId || !stored[c.tokenId]) continue;
    if (c.isNpc) [c.currentHp, c.headSp, c.bodySp] = stored[c.tokenId];
    delete stored[c.tokenId];
  }
  if (Object.keys(stored).length) next.npcVitals = stored;
  else delete next.npcVitals;
  return next;
}
