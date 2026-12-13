import { DiceRollRecord, TokenStatusId } from "../types/red";
import { uid } from "./redRules";

export const TOKEN_STATUS_META: Record<
  TokenStatusId,
  { zh: string; color: string; short: string }
> = {
  on_fire: { zh: "着火", color: "#FF5722", short: "着火" },
  prone: { zh: "倒地", color: "#A0AEC0", short: "倒地" },
  suppressed: { zh: "受压制", color: "#FFB020", short: "压制" },
  stunned: { zh: "眩晕", color: "#C084FC", short: "眩晕" },
  blinded: { zh: "致盲", color: "#38BDF8", short: "致盲" },
  stealth: { zh: "潜行", color: "#2EE59D", short: "潜行" },
  bleed: {zh:"流血",short:"流血",color:"#ff5265"},
  poison: {zh:"中毒",short:"中毒",color:"#93dc60"},
  emp: {zh:"干扰",short:"干扰",color:"#63e4ee"},
  hold: {zh:"擒抱",short:"擒抱",color:"#ffad40"},
  out: {zh:"昏迷",short:"昏迷",color:"#b2bac8"},
  dead: {zh:"死亡",short:"死亡",color:"#ff4058"},
};

export const TOKEN_STATUS_LIST: TokenStatusId[] = Object.keys(TOKEN_STATUS_META) as TokenStatusId[];

function randDie(sides: number): number {
  return Math.floor(Math.random() * sides) + 1;
}

/**
 * Cyberpunk RED Core Rulebook Skill/Stat Check:
 * 1d10 + Modifier
 * - Natural 10: Critical Success -> roll +1d10
 * - Natural 1: Critical Failure -> roll -1d10
 */
export function rollRedCheck(params: {
  label: string;
  modifier: number;
  rollerName: string;
  isSecret?: boolean;
}): DiceRollRecord {
  const { label, modifier, rollerName, isSecret = false } = params;
  const baseRoll = randDie(10);
  let critRoll: number | undefined;
  let critType: DiceRollRecord["critType"] = null;
  let total = baseRoll + modifier;
  let detail = `1d10(${baseRoll}) ${modifier >= 0 ? "+" : ""}${modifier} = ${total}`;

  if (baseRoll === 10) {
    critRoll = randDie(10);
    critType = "crit_success";
    total = 10 + critRoll + modifier;
    detail = `大成功爆骰! 10 + ${critRoll} ${modifier >= 0 ? "+" : ""}${modifier} = ${total}`;
  } else if (baseRoll === 1) {
    critRoll = randDie(10);
    critType = "crit_fail";
    total = 1 - critRoll + modifier;
    detail = `大失败倒扣! 1 - ${critRoll} ${modifier >= 0 ? "+" : ""}${modifier} = ${total}`;
  }

  return {
    id: uid("roll"),
    timestamp: Date.now(),
    rollerName,
    label,
    kind: "check",
    formula: `1d10${modifier >= 0 ? `+${modifier}` : modifier}`,
    rolls: [baseRoll],
    critRoll,
    critType,
    modifier,
    total,
    isSecret,
    detail,
  };
}

/**
 * Cyberpunk RED Damage Roll (Nd6):
 * - Automatically detects 2 or more 6s -> Critical Injury (+5 bonus damage + 2d6 crit table)
 */
export function rollRedDamage(params: {
  label: string;
  diceExpr: string;
  rollerName: string;
  isSecret?: boolean;
}): DiceRollRecord {
  const { label, diceExpr, rollerName, isSecret = false } = params;
  const cleaned = diceExpr.trim().toLowerCase();
  const match = cleaned.match(/^(\d+)d(\d+)([+-]\d+)?$/);
  const count = match ? Math.max(1, Math.min(20, parseInt(match[1], 10))) : 3;
  const sides = match ? Math.max(2, Math.min(100, parseInt(match[2], 10))) : 6;
  const mod = match && match[3] ? parseInt(match[3], 10) : 0;

  const rolls: number[] = [];
  for (let i = 0; i < count; i++) {
    rolls.push(randDie(sides));
  }

  const sum = rolls.reduce((a, b) => a + b, 0);
  const total = sum + mod;
  const sixCount = sides === 6 ? rolls.filter((r) => r === 6).length : 0;
  const critType: DiceRollRecord["critType"] = sixCount >= 2 ? "crit_injury" : null;

  const modStr = mod !== 0 ? (mod > 0 ? `+${mod}` : `${mod}`) : "";
  const detail =
    critType === "crit_injury"
      ? `[${rolls.join(", ")}]${modStr} = ${total} · ⚡触发致命伤(${sixCount}个6，额外+5穿甲伤+抽2d6)!`
      : `[${rolls.join(", ")}]${modStr} = ${total}`;

  return {
    id: uid("roll"),
    timestamp: Date.now(),
    rollerName,
    label,
    kind: "damage",
    formula: `${count}d${sides}${modStr}`,
    rolls,
    critType,
    modifier: mod,
    total,
    isSecret,
    detail,
  };
}
