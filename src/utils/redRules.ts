import {
  Combatant,
  DamageLocation,
  DamageResult,
  RedCharacter,
  RedRoleId,
  RedStats,
} from "../types/red";

export const RED_SCHEMA_VERSION = 1;

export const STAT_KEYS: (keyof RedStats)[] = [
  "INT",
  "REF",
  "DEX",
  "TECH",
  "COOL",
  "WILL",
  "LUCK",
  "MOVE",
  "BODY",
  "EMP",
];

export const STAT_LABELS: Record<keyof RedStats, { zh: string; en: string }> = {
  INT: { zh: "智力", en: "INT" },
  REF: { zh: "反应", en: "REF" },
  DEX: { zh: "敏捷", en: "DEX" },
  TECH: { zh: "技术", en: "TECH" },
  COOL: { zh: "镇定", en: "COOL" },
  WILL: { zh: "意志", en: "WILL" },
  LUCK: { zh: "幸运", en: "LUCK" },
  MOVE: { zh: "移动", en: "MOVE" },
  BODY: { zh: "体格", en: "BODY" },
  EMP: { zh: "共情", en: "EMP" },
};

export const ROLE_INFO: Record<
  RedRoleId,
  { zh: string; en: string; abilityZh: string; abilityEn: string }
> = {
  Solo: { zh: "独狼", en: "Solo", abilityZh: "战斗觉察", abilityEn: "Combat Awareness" },
  Netrunner: { zh: "黑客", en: "Netrunner", abilityZh: "接入接口", abilityEn: "Interface" },
  Tech: { zh: "技术专家", en: "Tech", abilityZh: "制造者", abilityEn: "Maker" },
  Medtech: { zh: "医疗专家", en: "Medtech", abilityZh: "医学", abilityEn: "Medicine" },
  Media: { zh: "媒体人", en: "Media", abilityZh: "公信力", abilityEn: "Credibility" },
  Exec: { zh: "公司狗", en: "Exec", abilityZh: "团队合作", abilityEn: "Teamwork" },
  Lawman: { zh: "执法者", en: "Lawman", abilityZh: "呼叫支援", abilityEn: "Backup" },
  Fixer: { zh: "中间人", en: "Fixer", abilityZh: "操纵者", abilityEn: "Operator" },
  Nomad: { zh: "流浪者", en: "Nomad", abilityZh: "摩托", abilityEn: "Moto" },
  Rockerboy: { zh: "摇滚客", en: "Rockerboy", abilityZh: "魅力冲击", abilityEn: "Charismatic Impact" },
  Mook: { zh: "NPC / 杂兵", en: "Mook / NPC", abilityZh: "无", abilityEn: "None" },
};

/**
 * Cyberpunk RED Core Rulebook p.79:
 * Starting/Max HP = 10 + (5 × ceil((BODY + WILL) / 2))
 */
export function calcMaxHp(body: number, will: number, override?: number): number {
  if (typeof override === "number" && override > 0) {
    return Math.round(override);
  }
  return 10 + 5 * Math.ceil((body + will) / 2);
}

/**
 * Cyberpunk RED Core Rulebook p.79 & p.187:
 * Seriously Wounded Threshold = half of Max HP rounded up.
 * Character is Seriously Wounded when current HP < threshold (and > 0).
 */
export function calcSeriouslyWounded(maxHp: number): number {
  return Math.ceil(maxHp / 2);
}

export function getWoundState(
  currentHp: number,
  maxHp: number
): "healthy" | "seriously_wounded" | "mortally_wounded" {
  if (currentHp <= 0) return "mortally_wounded";
  if (currentHp < calcSeriouslyWounded(maxHp)) return "seriously_wounded";
  return "healthy";
}

export function calcDeathSave(body: number): number {
  return Math.max(1, body);
}

export function calcMaxHumanity(empMax: number): number {
  return Math.max(0, empMax * 10);
}

export function calcCurrentEmp(currentHumanity: number): number {
  return Math.floor(Math.max(0, currentHumanity) / 10);
}

/**
 * Simplified Cyberpunk RED Initiative (per user specification):
 * 1d10 + REF (no crit explode/implode, no Solo bonus)
 */
export function rollD10(): number {
  return Math.floor(Math.random() * 10) + 1;
}

export function rollRedInitiative(ref: number): {
  roll: number;
  ref: number;
  total: number;
} {
  const roll = rollD10();
  return {
    roll,
    ref,
    total: roll + ref,
  };
}

/**
 * Sort combatants descending by initiative, tie-break by higher REF, then name
 */
export function sortCombatants(list: Combatant[]): Combatant[] {
  return [...list].sort((a, b) => {
    if (b.initiative !== a.initiative) return b.initiative - a.initiative;
    if (b.ref !== a.ref) return b.ref - a.ref;
    return a.name.localeCompare(b.name, "zh-CN");
  });
}

/**
 * Cyberpunk RED Damage & Armor Ablation (Core Rulebook p.186):
 * - Damage <= SP: blocked, no HP loss, no ablation.
 * - Damage > SP: penetrated = Damage - SP.
 *   - Headshot: penetrated damage is doubled (×2) after SP.
 *   - Armor SP ablates by 1 (or 2 for Armor-Piercing ammo), minimum 0.
 * - Bypass armor: full raw damage directly to HP, no SP ablation.
 */
export function applyRedDamage(params: {
  rawDamage: number;
  location: DamageLocation;
  armorPiercing: boolean;
  currentHp: number;
  headSp: number;
  bodySp: number;
}): DamageResult {
  const raw = Math.max(0, Math.floor(params.rawDamage));
  const { location, armorPiercing, currentHp, headSp, bodySp } = params;

  if (location === "bypass") {
    const newHp = Math.max(0, currentHp - raw);
    return {
      rawDamage: raw,
      location,
      armorPiercing,
      spBefore: 0,
      spAfter: 0,
      penetrated: raw,
      hpLoss: raw,
      newHp,
      ablated: false,
      summary: `无视护甲造成 ${raw} 点伤害 (HP ${currentHp} → ${newHp})`,
    };
  }

  const spBefore = location === "head" ? headSp : bodySp;
  const locLabel = location === "head" ? "头部" : "躯干";

  if (raw <= spBefore) {
    return {
      rawDamage: raw,
      location,
      armorPiercing,
      spBefore,
      spAfter: spBefore,
      penetrated: 0,
      hpLoss: 0,
      newHp: currentHp,
      ablated: false,
      summary: `${locLabel}护甲 SP ${spBefore} 完全挡下了 ${raw} 点伤害`,
    };
  }

  const penetrated = raw - spBefore;
  const hpLoss = location === "head" ? penetrated * 2 : penetrated;
  const newHp = Math.max(0, currentHp - hpLoss);
  const ablationAmount = armorPiercing ? 2 : 1;
  const spAfter = Math.max(0, spBefore - ablationAmount);

  return {
    rawDamage: raw,
    location,
    armorPiercing,
    spBefore,
    spAfter,
    penetrated,
    hpLoss,
    newHp,
    ablated: true,
    summary:
      location === "head"
        ? `爆头击穿！(${raw} - SP ${spBefore}) × 2 = ${hpLoss} 伤害，头部 SP ${spBefore} → ${spAfter}`
        : `击穿${locLabel}护甲！${raw} - SP ${spBefore} = ${hpLoss} 伤害，${locLabel} SP ${spBefore} → ${spAfter}`,
  };
}

export function uid(prefix = "id"): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function createBlankCharacter(partial?: Partial<RedCharacter>): RedCharacter {
  const stats: RedStats = {
    INT: 6,
    REF: 6,
    DEX: 6,
    TECH: 5,
    COOL: 5,
    WILL: 6,
    LUCK: 5,
    MOVE: 6,
    BODY: 6,
    EMP: 6,
    ...(partial?.stats || {}),
  };
  const maxHp = calcMaxHp(stats.BODY, stats.WILL, partial?.maxHpOverride);
  const maxHumanity = calcMaxHumanity(stats.EMP);

  return {
    id: partial?.id || uid("char"),
    schemaVersion: RED_SCHEMA_VERSION,
    handle: partial?.handle || "新边缘行者",
    playerName: partial?.playerName || "",
    role: partial?.role || "Solo",
    roleRank: partial?.roleRank ?? 4,
    avatarUrl: partial?.avatarUrl || "",
    isNpc: partial?.isNpc ?? false,
    isEnemy: partial?.isEnemy ?? false,
    editorPlayerId: partial?.editorPlayerId,
    stats,
    currentLuck: partial?.currentLuck ?? stats.LUCK,
    currentHp: partial?.currentHp ?? maxHp,
    maxHpOverride: partial?.maxHpOverride,
    currentHumanity: partial?.currentHumanity ?? maxHumanity,
    deathSavePenalty: partial?.deathSavePenalty ?? 0,
    criticalInjuries: partial?.criticalInjuries || [],
    armor: {
      headName: "轻型护甲头盔",
      headSp: 11,
      headMaxSp: 11,
      bodyName: "轻型护甲夹克",
      bodySp: 11,
      bodyMaxSp: 11,
      shieldSp: 0,
      shieldMaxSp: 0,
      ...(partial?.armor || {}),
    },
    weapons: partial?.weapons || [
      {
        id: uid("wpn"),
        name: "重型手枪",
        skill: "手枪",
        damage: "3d6",
        rof: 2,
        ammo: 8,
        maxAmmo: 8,
        notes: "标准弹药",
      },
    ],
    skills: partial?.skills || [
      { id: uid("sk"), name: "手枪 (Handgun)", stat: "REF", level: 6 },
      { id: uid("sk"), name: "闪避 (Evasion)", stat: "DEX", level: 6 },
      { id: uid("sk"), name: "察觉 (Perception)", stat: "INT", level: 4 },
      { id: uid("sk"), name: "运动 (Athletics)", stat: "DEX", level: 4 },
    ],
    cyberware: partial?.cyberware || ["神经接口 (Neural Link)"],
    notes: partial?.notes || "",
    updatedAt: Date.now(),
  };
}

/**
 * Normalize & validate imported JSON (supports single character object, array of characters,
 * or wrapped { characters: [...] } bundle).
 */
export function parseImportedCharactersJson(rawText: string): {
  characters: RedCharacter[];
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawText);
    let list: unknown[] = [];

    if (Array.isArray(parsed)) {
      list = parsed;
    } else if (parsed && typeof parsed === "object") {
      const obj = parsed as Record<string, unknown>;
      if (Array.isArray(obj.characters)) {
        list = obj.characters;
      } else {
        list = [obj];
      }
    } else {
      return { characters: [], error: "JSON 格式无效：根节点必须是角色对象或角色数组。" };
    }

    if (list.length === 0) {
      return { characters: [], error: "未在 JSON 中找到任何角色数据。" };
    }

    const validRoles = new Set<string>(Object.keys(ROLE_INFO));

    const normalized: RedCharacter[] = list.map((item, idx) => {
      const src = (item && typeof item === "object" ? item : {}) as Record<string, any>;
      const rawStats = (src.stats && typeof src.stats === "object" ? src.stats : {}) as Record<
        string,
        any
      >;

      const stats: RedStats = {
        INT: clampNum(rawStats.INT ?? rawStats.int, 6, 1, 20),
        REF: clampNum(rawStats.REF ?? rawStats.ref, 6, 1, 20),
        DEX: clampNum(rawStats.DEX ?? rawStats.dex, 6, 1, 20),
        TECH: clampNum(rawStats.TECH ?? rawStats.tech, 5, 1, 20),
        COOL: clampNum(rawStats.COOL ?? rawStats.cool, 5, 1, 20),
        WILL: clampNum(rawStats.WILL ?? rawStats.will, 6, 1, 20),
        LUCK: clampNum(rawStats.LUCK ?? rawStats.luck, 5, 0, 20),
        MOVE: clampNum(rawStats.MOVE ?? rawStats.move, 6, 1, 20),
        BODY: clampNum(rawStats.BODY ?? rawStats.body, 6, 1, 20),
        EMP: clampNum(rawStats.EMP ?? rawStats.emp, 6, 1, 20),
      };

      const maxHpOverride =
        typeof src.maxHpOverride === "number" && src.maxHpOverride > 0
          ? Math.round(src.maxHpOverride)
          : undefined;
      const maxHp = calcMaxHp(stats.BODY, stats.WILL, maxHpOverride);
      const roleStr = typeof src.role === "string" && validRoles.has(src.role) ? src.role : "Solo";

      const rawArmor = (src.armor && typeof src.armor === "object" ? src.armor : {}) as Record<
        string,
        any
      >;
      const headMaxSp = clampNum(rawArmor.headMaxSp ?? rawArmor.headSp, 11, 0, 30);
      const bodyMaxSp = clampNum(rawArmor.bodyMaxSp ?? rawArmor.bodySp, 11, 0, 30);
      const shieldMaxSp = clampNum(rawArmor.shieldMaxSp ?? rawArmor.shieldSp, 0, 0, 30);

      return createBlankCharacter({
        id: uid("char"),
        handle:
          typeof src.handle === "string" && src.handle.trim()
            ? src.handle.trim()
            : typeof src.name === "string" && src.name.trim()
            ? src.name.trim()
            : `导入角色 #${idx + 1}`,
        playerName: typeof src.playerName === "string" ? src.playerName : "",
        role: roleStr as RedRoleId,
        roleRank: clampNum(src.roleRank, 4, 0, 10),
        avatarUrl: typeof src.avatarUrl === "string" ? src.avatarUrl : "",
        isNpc: Boolean(src.isNpc),
        isEnemy: Boolean(src.isEnemy),
        stats,
        currentLuck: clampNum(src.currentLuck, stats.LUCK, 0, stats.LUCK),
        currentHp: clampNum(src.currentHp, maxHp, 0, maxHp),
        maxHpOverride,
        currentHumanity: clampNum(
          src.currentHumanity,
          calcMaxHumanity(stats.EMP),
          0,
          calcMaxHumanity(stats.EMP)
        ),
        deathSavePenalty: clampNum(src.deathSavePenalty, 0, 0, 20),
        criticalInjuries: Array.isArray(src.criticalInjuries)
          ? src.criticalInjuries.map(String)
          : [],
        armor: {
          headName: typeof rawArmor.headName === "string" ? rawArmor.headName : "头部护甲",
          headSp: clampNum(rawArmor.headSp, headMaxSp, 0, headMaxSp),
          headMaxSp,
          bodyName: typeof rawArmor.bodyName === "string" ? rawArmor.bodyName : "躯干护甲",
          bodySp: clampNum(rawArmor.bodySp, bodyMaxSp, 0, bodyMaxSp),
          bodyMaxSp,
          shieldSp: clampNum(rawArmor.shieldSp, shieldMaxSp, 0, shieldMaxSp),
          shieldMaxSp,
        },
        weapons: Array.isArray(src.weapons)
          ? src.weapons.map((w: any) => ({
              id: uid("wpn"),
              name: String(w?.name || "武器"),
              skill: String(w?.skill || "手枪"),
              damage: String(w?.damage || "3d6"),
              rof: clampNum(w?.rof, 2, 1, 4),
              ammo: clampNum(w?.ammo, 8, 0, 999),
              maxAmmo: clampNum(w?.maxAmmo, 8, 0, 999),
              notes: typeof w?.notes === "string" ? w.notes : "",
            }))
          : [],
        skills: Array.isArray(src.skills)
          ? src.skills.map((s: any) => ({
              id: uid("sk"),
              name: String(s?.name || "技能"),
              stat: STAT_KEYS.includes(s?.stat) ? s.stat : "REF",
              level: clampNum(s?.level, 2, 0, 10),
            }))
          : [],
        cyberware: Array.isArray(src.cyberware) ? src.cyberware.map(String) : [],
        notes: typeof src.notes === "string" ? src.notes : "",
      });
    });

    return { characters: normalized };
  } catch (e) {
    return {
      characters: [],
      error: `JSON 解析失败：${e instanceof Error ? e.message : String(e)}`,
    };
  }
}

function clampNum(val: unknown, fallback: number, min: number, max: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}
