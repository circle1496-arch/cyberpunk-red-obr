import { RedCharacter } from "../types/red";
import { createBlankCharacter, uid } from "../utils/redRules";
import { createCatalogWeapon, WEAPON_CATALOG } from "./redEquipment";

export interface BestiaryEntry {
  id: string;
  tier: "Mook" | "Lieutenant" | "Mini-Boss" | "Boss";
  tierZh: string;
  faction: string;
  summary: string;
  build: () => RedCharacter;
  source?: string;
}

const LOCAL_BESTIARY: BestiaryEntry[] = [
  {
    id: "mook_booster",
    tier: "Mook",
    tierZh: "杂兵",
    faction: "街头帮派",
    summary: "最常见的街头混混，穿皮夹克，持劣质手枪与开山刀。",
    build: () =>
      createBlankCharacter({
        id: uid("npc"),
        handle: "漩涡帮暴徒 (Boosterganger)",
        playerName: "GM · 街头帮派",
        role: "Mook",
        roleRank: 0,
        isNpc: true,
        stats: { INT: 3, REF: 6, DEX: 5, TECH: 3, COOL: 4, WILL: 3, LUCK: 0, MOVE: 4, BODY: 4, EMP: 3 },
        maxHpOverride: 20,
        currentHp: 20,
        armor: {
          headName: "皮帽",
          headSp: 4,
          headMaxSp: 4,
          bodyName: "皮夹克",
          bodySp: 4,
          bodyMaxSp: 4,
          shieldSp: 0,
          shieldMaxSp: 0,
        },
        weapons: [
          { id: uid("wpn"), name: "劣质中型手枪", skill: "手枪", damage: "2d6", rof: 2, ammo: 12, maxAmmo: 12 },
          { id: uid("wpn"), name: "开山刀 (重型近战)", skill: "近战", damage: "3d6", rof: 2, ammo: 0, maxAmmo: 0 },
        ],
        skills: [
          { id: uid("sk"), name: "手枪", stat: "REF", level: 4 },
          { id: uid("sk"), name: "近战武器", stat: "DEX", level: 4 },
          { id: uid("sk"), name: "闪避", stat: "DEX", level: 3 },
        ],
        cyberware: ["廉价义眼", "刮刀爪"],
        notes: "插件自制杂兵模板。",
      }),
  },
  {
    id: "mook_security",
    tier: "Mook",
    tierZh: "杂兵",
    faction: "公司安保 / NCPD",
    summary: "穿凯夫拉防弹衣的常规警卫或巡警，配备重型手枪与电击棍。",
    build: () =>
      createBlankCharacter({
        id: uid("npc"),
        handle: "公司安保 (Security Operative)",
        playerName: "GM · 公司安保",
        role: "Lawman",
        roleRank: 2,
        isNpc: true,
        stats: { INT: 4, REF: 6, DEX: 6, TECH: 4, COOL: 4, WILL: 4, LUCK: 0, MOVE: 5, BODY: 5, EMP: 4 },
        maxHpOverride: 25,
        currentHp: 25,
        armor: {
          headName: "凯夫拉头盔",
          headSp: 7,
          headMaxSp: 7,
          bodyName: "凯夫拉防弹衣",
          bodySp: 7,
          bodyMaxSp: 7,
          shieldSp: 0,
          shieldMaxSp: 0,
        },
        weapons: [
          { id: uid("wpn"), name: "重型手枪", skill: "手枪", damage: "3d6", rof: 2, ammo: 8, maxAmmo: 8 },
          { id: uid("wpn"), name: "突击步枪", skill: "步枪", damage: "5d6", rof: 1, ammo: 25, maxAmmo: 25 },
        ],
        skills: [
          { id: uid("sk"), name: "手枪", stat: "REF", level: 5 },
          { id: uid("sk"), name: "步枪", stat: "REF", level: 5 },
          { id: uid("sk"), name: "察觉", stat: "INT", level: 5 },
        ],
        cyberware: ["无线电通讯器"],
        notes: "受雇于荒坂/军用科技或 NCPD 的一线巡逻人员。",
      }),
  },
  {
    id: "lt_gang_boss",
    tier: "Lieutenant",
    tierZh: "精英",
    faction: "街头帮派",
    summary: "装备轻型护甲夹克与霰弹枪/突击步枪的帮派小头目。",
    build: () =>
      createBlankCharacter({
        id: uid("npc"),
        handle: "帮派头目 (Gang Lieutenant)",
        playerName: "GM · 帮派精英",
        role: "Solo",
        roleRank: 3,
        isNpc: true,
        stats: { INT: 5, REF: 7, DEX: 6, TECH: 4, COOL: 6, WILL: 6, LUCK: 0, MOVE: 5, BODY: 7, EMP: 4 },
        maxHpOverride: 35,
        currentHp: 35,
        armor: {
          headName: "轻型护甲头盔",
          headSp: 11,
          headMaxSp: 11,
          bodyName: "轻型护甲夹克",
          bodySp: 11,
          bodyMaxSp: 11,
          shieldSp: 0,
          shieldMaxSp: 0,
        },
        weapons: [
          { id: uid("wpn"), name: "霰弹枪 (独头弹/霰弹)", skill: "步枪", damage: "5d6", rof: 1, ammo: 4, maxAmmo: 4 },
          { id: uid("wpn"), name: "重型冲锋枪", skill: "手枪", damage: "3d6", rof: 1, ammo: 40, maxAmmo: 40 },
        ],
        skills: [
          { id: uid("sk"), name: "步枪", stat: "REF", level: 6 },
          { id: uid("sk"), name: "手枪", stat: "REF", level: 6 },
          { id: uid("sk"), name: "闪避", stat: "DEX", level: 6 },
        ],
        cyberware: ["神经接口", "皮下护甲", "义眼 (低光/热成像)"],
        notes: "擅长带领 3-5 名暴徒包抄压制。",
      }),
  },
  {
    id: "lt_netrunner",
    tier: "Lieutenant",
    tierZh: "精英",
    faction: "企业 / 巫毒帮",
    summary: "配备防弹紧身衣与接入仓的敌对黑客，擅长控制炮台与暗网反击。",
    build: () =>
      createBlankCharacter({
        id: uid("npc"),
        handle: "企业黑客 (Netrunner)",
        playerName: "GM · 暗网",
        role: "Netrunner",
        roleRank: 4,
        isNpc: true,
        stats: { INT: 7, REF: 6, DEX: 7, TECH: 6, COOL: 5, WILL: 6, LUCK: 0, MOVE: 6, BODY: 5, EMP: 5 },
        maxHpOverride: 30,
        currentHp: 30,
        armor: {
          headName: "凯夫拉面罩",
          headSp: 7,
          headMaxSp: 7,
          bodyName: "防弹紧身衣",
          bodySp: 11,
          bodyMaxSp: 11,
          shieldSp: 0,
          shieldMaxSp: 0,
        },
        weapons: [
          { id: uid("wpn"), name: "极重型手枪", skill: "手枪", damage: "4d6", rof: 1, ammo: 8, maxAmmo: 8 },
        ],
        skills: [
          { id: uid("sk"), name: "手枪", stat: "REF", level: 5 },
          { id: uid("sk"), name: "闪避", stat: "DEX", level: 6 },
          { id: uid("sk"), name: "电子安全技术", stat: "TECH", level: 6 },
        ],
        cyberware: ["神经接口", "接入仓", "虚拟实境护目镜"],
        notes: "接入接口等级 4，携带地狱犬/利剑程序。",
      }),
  },
  {
    id: "miniboss_hardened_solo",
    tier: "Mini-Boss",
    tierZh: "强敌",
    faction: "公司特勤 / 雇佣兵",
    summary: "高反应、能闪避子弹的精锐公司独狼，穿着重型护甲夹克。",
    build: () =>
      createBlankCharacter({
        id: uid("npc"),
        handle: "精锐公司独狼 (Hardened Solo)",
        playerName: "GM · 公司特勤",
        role: "Solo",
        roleRank: 6,
        isNpc: true,
        stats: { INT: 6, REF: 8, DEX: 8, TECH: 5, COOL: 7, WILL: 7, LUCK: 0, MOVE: 6, BODY: 8, EMP: 4 },
        maxHpOverride: 45,
        currentHp: 45,
        armor: {
          headName: "重型护甲头盔",
          headSp: 13,
          headMaxSp: 13,
          bodyName: "重型护甲夹克",
          bodySp: 13,
          bodyMaxSp: 13,
          shieldSp: 0,
          shieldMaxSp: 0,
        },
        weapons: [
          { id: uid("wpn"), name: "精良突击步枪 (穿甲弹)", skill: "步枪", damage: "5d6", rof: 1, ammo: 25, maxAmmo: 25, notes: "穿甲弹 SP-2" },
          { id: uid("wpn"), name: "武士刀 (重型近战)", skill: "近战", damage: "3d6", rof: 2, ammo: 0, maxAmmo: 0 },
        ],
        skills: [
          { id: uid("sk"), name: "步枪", stat: "REF", level: 7 },
          { id: uid("sk"), name: "闪避 (可躲子弹)", stat: "DEX", level: 7 },
          { id: uid("sk"), name: "近战武器", stat: "DEX", level: 6 },
        ],
        cyberware: ["斯安威斯坦 (Sandevistan)", "智能枪械连接", "皮下护甲"],
        notes: "REF 8 可主动闪避远程枪械攻击。",
      }),
  },
  {
    id: "boss_cyberpsycho",
    tier: "Boss",
    tierZh: "头目",
    faction: "高危威胁",
    summary: "全身重度义体改造的赛博精神病，体格惊人、护甲厚重。",
    build: () =>
      createBlankCharacter({
        id: uid("npc"),
        handle: "赛博精神病 (Cyberpsycho)",
        playerName: "GM · BOSS",
        role: "Solo",
        roleRank: 6,
        isNpc: true,
        stats: { INT: 5, REF: 8, DEX: 8, TECH: 5, COOL: 4, WILL: 8, LUCK: 0, MOVE: 7, BODY: 12, EMP: 0 },
        maxHpOverride: 55,
        currentHp: 55,
        currentHumanity: 0,
        armor: {
          headName: "防爆头盔",
          headSp: 15,
          headMaxSp: 15,
          bodyName: "防爆重甲 (Flak)",
          bodySp: 15,
          bodyMaxSp: 15,
          shieldSp: 0,
          shieldMaxSp: 0,
        },
        weapons: [
          { id: uid("wpn"), name: "螳螂刀 / 重型近战义肢", skill: "近战", damage: "4d6", rof: 2, ammo: 0, maxAmmo: 0, notes: "无视一半护甲" },
          { id: uid("wpn"), name: "自动霰弹枪", skill: "步枪", damage: "5d6", rof: 1, ammo: 8, maxAmmo: 8 },
        ],
        skills: [
          { id: uid("sk"), name: "近战武器", stat: "DEX", level: 8 },
          { id: uid("sk"), name: "步枪", stat: "REF", level: 7 },
          { id: uid("sk"), name: "闪避", stat: "DEX", level: 7 },
        ],
        cyberware: ["线性骨架 (BODY 12)", "克伦齐科夫", "双义肢螳螂刀", "痛觉编辑器"],
        notes: "免疫重伤惩罚（痛觉编辑器），需集中火力或使用穿甲武器应对。",
      }),
  },
  {
    id: "mook_drone",
    tier: "Mook",
    tierZh: "机械",
    faction: "自动安防",
    summary: "受 NET 架构控制的自动巡逻无人机或固定炮台。",
    build: () =>
      createBlankCharacter({
        id: uid("npc"),
        handle: "安防无人机 / 炮台 (Drone)",
        playerName: "GM · 自动化防御",
        role: "Mook",
        roleRank: 0,
        isNpc: true,
        stats: { INT: 2, REF: 7, DEX: 6, TECH: 2, COOL: 2, WILL: 2, LUCK: 0, MOVE: 6, BODY: 4, EMP: 0 },
        maxHpOverride: 25,
        currentHp: 25,
        currentHumanity: 0,
        armor: {
          headName: "光学传感器外壳",
          headSp: 11,
          headMaxSp: 11,
          bodyName: "合金装甲外壳",
          bodySp: 11,
          bodyMaxSp: 11,
          shieldSp: 0,
          shieldMaxSp: 0,
        },
        weapons: [
          { id: uid("wpn"), name: "车载轻型冲锋枪", skill: "手枪", damage: "2d6", rof: 1, ammo: 30, maxAmmo: 30 },
        ],
        skills: [{ id: uid("sk"), name: "自动索敌射击", stat: "REF", level: 6 }],
        cyberware: ["NET 控制节点"],
        notes: "免疫毒素与流血，可被黑客通过 NET 接管。",
      }),
  },
];

type CoreStats = [number, number, number, number, number, number, number, number, number];
type CoreSkill = [string, keyof RedCharacter["stats"], number];
type CoreWeapon = string | [string, string];

function coreNpc(
  page: number, name: string, tier: BestiaryEntry["tier"], faction: string,
  values: CoreStats, hp: number, sp: number, weapons: CoreWeapon[], skills: CoreSkill[],
  role: RedCharacter["role"] = "Mook", roleRank = 0,
): BestiaryEntry {
  const [INT, REF, DEX, TECH, COOL, WILL, MOVE, BODY, EMP] = values;
  const stats = { INT, REF, DEX, TECH, COOL, WILL, LUCK: 0, MOVE, BODY, EMP };
  const source = `核心规则书 p.${page}`;
  const tierZh = { Mook: "杂鱼", Lieutenant: "中尉", "Mini-Boss": "迷你头目", Boss: "头目" }[tier];
  const armorName = { 4: "皮衣", 7: "凯夫拉", 11: "轻型护甲", 12: "中型护甲" }[sp as 4 | 7 | 11 | 12];
  return {
    id: `core-${name}`, tier, tierZh, faction, summary: source, source,
    build: () => createBlankCharacter({
      id: uid("npc"), handle: name, role, roleRank, stats, isNpc: true,
      currentHp: hp, maxHpOverride: hp, currentHumanity: EMP * 10,
      armor: { headName: armorName, bodyName: armorName, headSp: sp, bodySp: sp,
        headMaxSp: sp, bodyMaxSp: sp, shieldSp: 0, shieldMaxSp: 0 },
      weapons: weapons.map((entry) => {
        const [id, override] = typeof entry === "string" ? [entry, undefined] : entry;
        const base = WEAPON_CATALOG.find((weapon) => weapon.id === id);
        if (!base) throw new Error(`未知图鉴武器：${id}`);
        return createCatalogWeapon({ ...base, name: override ?? base.name });
      }),
      skills: skills.map(([name, stat, base]) => ({ id: uid("sk"), name, stat, level: base - stats[stat] })),
      notes: `${source}。角色卡收录主要战斗技能，完整技能基准与随身装备见原书。`,
    }),
  };
}

export const RED_BESTIARY = [
  coreNpc(412, "保镖", "Mook", "安保", [3, 6, 5, 2, 4, 4, 4, 6, 3], 35, 7,
    [["shotgun", "劣质霰弹枪"], "pistol-very-heavy"], [["长枪射击", "REF", 10], ["手枪", "REF", 10], ["闪避", "DEX", 7]]),
  coreNpc(412, "爆改帮", "Mook", "街头帮派", [2, 6, 5, 2, 4, 2, 4, 2, 3], 20, 4,
    [["pistol-very-heavy", "劣质超重型手枪"], ["melee-medium", "开膛手"]], [["手枪", "REF", 12], ["搏击", "DEX", 9], ["闪避", "DEX", 7]]),
  coreNpc(413, "公路帮", "Mook", "街头帮派", [4, 6, 4, 4, 3, 3, 3, 3, 3], 25, 4,
    ["pistol-very-heavy", ["bow", "十字弩"], "melee-light"], [["箭术", "REF", 10], ["手枪", "REF", 10], ["近战武器", "DEX", 8], ["闪避", "DEX", 6]]),
  coreNpc(413, "保安", "Mook", "安保", [3, 7, 4, 2, 2, 3, 3, 5, 3], 30, 7,
    [["assault-rifle", "劣质突击步枪"], "pistol-very-heavy", "melee-medium"], [["全自动射击", "REF", 10], ["长枪射击", "REF", 10], ["手枪", "REF", 10], ["闪避", "DEX", 6]]),
  coreNpc(414, "网行者", "Lieutenant", "安保", [7, 5, 4, 7, 4, 5, 5, 3, 4], 30, 11,
    ["pistol-very-heavy"], [["手枪", "REF", 10], ["电子／安全技术", "TECH", 11], ["闪避", "DEX", 6]], "Netrunner", 4),
  coreNpc(414, "复垦者头领", "Lieutenant", "复垦者", [3, 6, 6, 5, 4, 5, 4, 6, 4], 40, 11,
    ["shotgun", "pistol-heavy", "melee-light", "melee-heavy"], [["长枪射击", "REF", 10], ["手枪", "REF", 10], ["近战武器", "DEX", 10], ["闪避", "DEX", 8]]),
  coreNpc(415, "安保专员", "Lieutenant", "企业安保", [4, 6, 4, 4, 6, 5, 4, 7, 4], 40, 12,
    ["assault-rifle", "pistol-very-heavy", "melee-medium"], [["全自动射击", "REF", 10], ["长枪射击", "REF", 8], ["手枪", "REF", 8], ["闪避", "DEX", 8]]),
  coreNpc(415, "游民先驱", "Mini-Boss", "游民", [6, 8, 8, 3, 5, 6, 6, 6, 6], 40, 11,
    ["assault-rifle", "pistol-very-heavy", "melee-light"], [["长枪射击", "REF", 14], ["手枪", "REF", 14], ["闪避", "DEX", 14]], "Nomad", 4),
  coreNpc(416, "火焰佣兵", "Mini-Boss", "雇佣兵", [5, 8, 6, 7, 4, 4, 6, 5, 3], 35, 11,
    ["flamethrower", "pistol-heavy", "melee-heavy"], [["重型武器", "REF", 14], ["手枪", "REF", 14], ["近战武器", "DEX", 13], ["闪避", "DEX", 13]], "Solo", 4),
  coreNpc(416, "赛博精神病患者", "Boss", "高危威胁", [5, 8, 8, 5, 4, 7, 8, 10, 0], 55, 11,
    [["grenade-launcher", "弹出式榴弹发射器"], ["smg-heavy", "弹出式重型冲锋枪"], ["melee-very-heavy", "赛博大蛇"], ["melee-heavy", "金刚狼爪"]],
    [["重型武器", "REF", 14], ["全自动射击", "REF", 14], ["手枪", "REF", 12], ["近战武器", "DEX", 17], ["闪避", "DEX", 13]]),
  ...LOCAL_BESTIARY,
];

export const BESTIARY_PREVIEWS = RED_BESTIARY.map((entry) => ({ entry, sample: entry.build() }));

export function findBestiaryEntries(query: string) {
  const term = query.trim().toLowerCase();
  return BESTIARY_PREVIEWS.filter(({ entry, sample }) =>
    [sample.handle, entry.faction, entry.summary, ...sample.weapons.map((weapon) => weapon.name)]
      .some((value) => value.toLowerCase().includes(term)),
  );
}
