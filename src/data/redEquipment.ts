import { RedWeapon } from "../types/red";
import { uid } from "../utils/redRules";

// 核心规则书中文版印刷页 92、94；这些静态资料不会进入 OBR 房间元数据。
export interface WeaponCatalogEntry {
  id: string;
  name: string;
  skill: string;
  damage: string;
  rof: number;
  ammo: number;
  cost: string;
  notes: string;
}

export const WEAPON_CATALOG: WeaponCatalogEntry[] = [
  { id: "melee-light", name: "轻型近战武器", skill: "近战武器", damage: "1d6", rof: 2, ammo: 0, cost: "50 eb", notes: "近战；可藏匿" },
  { id: "melee-medium", name: "中型近战武器", skill: "近战武器", damage: "2d6", rof: 2, ammo: 0, cost: "50 eb", notes: "近战" },
  { id: "melee-heavy", name: "重型近战武器", skill: "近战武器", damage: "3d6", rof: 2, ammo: 0, cost: "100 eb", notes: "近战" },
  { id: "melee-very-heavy", name: "超重型近战武器", skill: "近战武器", damage: "4d6", rof: 1, ammo: 0, cost: "500 eb", notes: "近战" },
  { id: "pistol-medium", name: "中型手枪", skill: "手枪", damage: "2d6", rof: 2, ammo: 12, cost: "50 eb", notes: "可藏匿" },
  { id: "pistol-heavy", name: "重型手枪", skill: "手枪", damage: "3d6", rof: 2, ammo: 8, cost: "100 eb", notes: "可藏匿" },
  { id: "pistol-very-heavy", name: "超重型手枪", skill: "手枪", damage: "4d6", rof: 1, ammo: 8, cost: "100 eb", notes: "" },
  { id: "smg", name: "冲锋枪", skill: "手枪", damage: "2d6", rof: 1, ammo: 30, cost: "100 eb", notes: "全自动(3)、火力压制；可藏匿" },
  { id: "smg-heavy", name: "重型冲锋枪", skill: "手枪", damage: "3d6", rof: 1, ammo: 40, cost: "100 eb", notes: "全自动(3)、火力压制" },
  { id: "shotgun", name: "霰弹枪", skill: "长枪射击", damage: "5d6", rof: 1, ammo: 4, cost: "500 eb", notes: "独头弹；霰弹模式另见速查" },
  { id: "assault-rifle", name: "突击步枪", skill: "长枪射击", damage: "5d6", rof: 1, ammo: 25, cost: "500 eb", notes: "全自动(4)、火力压制" },
  { id: "sniper-rifle", name: "狙击步枪", skill: "长枪射击", damage: "5d6", rof: 1, ammo: 4, cost: "500 eb", notes: "" },
  { id: "bow", name: "弓 / 十字弩", skill: "箭术", damage: "4d6", rof: 1, ammo: 0, cost: "100 eb", notes: "箭矢不需装填动作；弹药手动记录" },
  { id: "grenade-launcher", name: "榴弹发射器", skill: "重型武器", damage: "6d6", rof: 1, ammo: 2, cost: "500 eb", notes: "爆炸物" },
  { id: "rocket-launcher", name: "火箭筒", skill: "重型武器", damage: "8d6", rof: 1, ammo: 1, cost: "500 eb", notes: "爆炸物" },
  { id: "flamethrower", name: "火焰喷射器", skill: "重型武器", damage: "3d6", rof: 1, ammo: 4, cost: "500 eb", notes: "异种武器；使用燃烧霰弹（p.348）" },
  { id: "hurricane", name: "宪法军火飓风突击武器", skill: "长枪射击", damage: "5d6", rof: 2, ammo: 16, cost: "5,000 eb", notes: "异种霰弹枪；手持需 BODY 11+，不能瞄准，装填需两回合各花一动作" },
  { id: "kendaichi", name: "金田一 03 式单分子武士刀", skill: "近战武器", damage: "4d6", rof: 1, ammo: 0, cost: "5,000 eb", notes: "优秀质量；双手；有生物密钥时无视低于 11 的 SP" },
  { id: "malorian", name: "马洛里安军火 3516 型手枪", skill: "手枪", damage: "5d6", rof: 1, ammo: 8, cost: "10,000 eb", notes: "优秀质量；需交互接口或皮下握把连接" },
  { id: "cowboy", name: "军科 U-56 牛仔榴弹发射器", skill: "重型武器", damage: "6d6", rof: 2, ammo: 4, cost: "5,000 eb", notes: "手持需 BODY 11+；装填需两回合各花一动作" },
  { id: "emg86", name: "莱茵金属 EMG-86 电磁炮", skill: "重型武器", damage: "5d6", rof: 1, ammo: 4, cost: "5,000 eb", notes: "手持需 BODY 11+；无视低于 11 的 SP；不可全自动或瞄准" },
];

// 核心规则书印刷页 95、97、347–355；特殊结算条目供检索。
export const EQUIPMENT_REFERENCE: ReadonlyArray<readonly [string, number, string]> = [
  ["防弹盾牌", 100, "单手持用，10 HP，按掩体处理"],
  ["气手枪", 100, "中型手枪的异种版本，可发射漆弹或酸弹"],
  ["战斗手套", 1000, "手臂装备，可容纳三槽手臂义体选件"],
  ["镖枪", 100, "手枪射程，装 8 发非基础箭矢，按箭矢效果处理"],
  ["微波发射器", 500, "命中后处理赛博技术 DV15，失败短暂禁用两件设备"],
  ["高音发射器", 500, "命中后处理折磨／药物耐受 DV15，失败造成耳朵受损"],
  ["电击棍", 100, "2d6 · ROF 2；使目标在 1 HP 昏迷，不造成严重伤势或削减护甲"],
  ["电击枪", 100, "3d6 · ROF 2；使目标在 1 HP 昏迷，不造成严重伤势或削减护甲"],
  ["浪啸军火螺旋枪", 5000, "只可全自动，倍率上限 5；40 发弹匣，每次耗 20 发；手持需 BODY 11+"],
  ["掌上代理", 100, "个人通讯、导航及数据池检索"],
  ["气动注射器", 50, "一次注射一剂"],
  ["防烟呼吸面罩", 20, "过滤烟尘和吸入性气体"],
  ["录音机", 100, "记忆芯片可记录 24 小时"],
  ["自调节隔噪护耳器", 1000, "防护强噪声"],
  ["双筒望远镜", 50, "放大远处目标"],
  ["脑舞观看器", 1000, "回放脑舞体验"],
  ["窃听监测器", 500, "探测附近的窃听设备"],
  ["旅行包", 20, "随身收纳"],
  ["化学物质分析仪", 1000, "鉴定样本成分"],
  ["电脑", 50, "文字处理和访问数据池"],
  ["低温泵", 5000, "让舱袋中的病人进入医疗停滞"],
  ["低温医疗舱", 5000, "需技医操作，可加快愈合"],
  ["赛博碟板（劣质）", 100, "5 槽"],
  ["赛博碟板（标准）", 500, "7 槽"],
  ["赛博碟板（优秀）", 1000, "9 槽"],
  ["一次性手机", 50, "通讯"],
  ["强力胶带", 20, "标识或固定物品"],
  ["手电筒", 20, "照明"],
  ["食物棒", 10, "一餐"],
  ["荧光涂料", 20, "标记"],
  ["荧光棒", 10, "短距照明"],
  ["钩爪发射枪", 100, "辅助攀爬"],
  ["手铐", 50, "束缚"],
  ["自动追踪器", 500, "追踪配套信标"],
  ["充气床垫与睡袋", 20, "露营"],
  ["开锁工具组", 20, "用于机械锁"],
  ["医用扫描仪", 1000, "急救和强化急救 +2"],
  ["技医工具包", 100, "医疗工具"],
  ["记忆芯片", 10, "数据存储"],
  ["即食餐", 10, "一餐"],
  ["个人卫生包", 20, "生活用品"],
  ["雷达监测器", 500, "探测雷达"],
  ["防辐射服", 1000, "辐射防护"],
  ["无线电通讯器", 100, "无线通话"],
  ["照明棒", 10, "一次性广域照明"],
  ["绳子", 20, "60 米／码"],
  ["扰码器／解码器", 500, "通讯加密"],
  ["智能目镜", 500, "容纳两槽赛博义眼选件"],
  ["技工工具包", 500, "维护和维修工具"],
  ["技工扫描仪", 1000, "辅助技术类技能诊断"],
  ["万能技术工具", 100, "便携工具组"],
  ["帐篷和野营装备", 50, "露营"],
  ["摄影机", 100, "录制音视频"],
  ["虚像投影目镜", 100, "叠加显示网行画面"],
];

export function createCatalogWeapon(entry: WeaponCatalogEntry): RedWeapon {
  return {
    id: uid("wpn"), name: entry.name, skill: entry.skill, damage: entry.damage,
    rof: entry.rof, ammo: entry.ammo, maxAmmo: entry.ammo, notes: entry.notes,
  };
}
