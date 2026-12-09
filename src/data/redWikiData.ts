export interface RangeDvRow {
  weapon: string;
  dvs: (number | null)[]; // [0-6, 7-12, 13-25, 26-50, 51-100, 101-200, 201-400, 401-800]
}

export const RANGE_BANDS = [
  "0-6m",
  "7-12m",
  "13-25m",
  "26-50m",
  "51-100m",
  "101-200m",
  "201-400m",
  "401-800m",
];

// Cyberpunk RED Core Rulebook p.173 Single Shot Range Table
export const RANGE_DV_TABLE: RangeDvRow[] = [
  { weapon: "手枪 (Pistol)", dvs: [13, 15, 20, 25, 30, 30, null, null] },
  { weapon: "冲锋枪 (SMG)", dvs: [15, 13, 15, 20, 25, 25, 30, null] },
  { weapon: "霰弹枪独头弹", dvs: [13, 15, 20, 25, 30, 35, null, null] },
  { weapon: "突击步枪 (AR)", dvs: [17, 16, 15, 13, 15, 20, 25, 30] },
  { weapon: "狙击步枪 (SR)", dvs: [30, 25, 25, 20, 15, 16, 17, 20] },
  { weapon: "弓 / 弩", dvs: [15, 13, 15, 17, 20, 22, null, null] },
  { weapon: "榴弹发射器", dvs: [16, 15, 15, 17, 20, 22, 25, null] },
  { weapon: "火箭筒", dvs: [17, 16, 15, 15, 20, 20, 25, 30] },
];

export interface CriticalInjuryEntry {
  roll: number;
  name: string;
  effect: string;
  fix: string;
}

// Cyberpunk RED Core Rulebook p.187-188 Critical Injury Tables
export const BODY_CRIT_INJURIES: CriticalInjuryEntry[] = [
  { roll: 2, name: "断臂 (Dismembered Arm)", effect: "失去一条手臂，掉落手持物；死亡豁免惩罚 +1", fix: "不可紧急处理；手术 DV17" },
  { roll: 3, name: "断手 (Dismembered Hand)", effect: "失去一只手，掉落手持物；死亡豁免惩罚 +1", fix: "不可紧急处理；手术 DV17" },
  { roll: 4, name: "肺塌陷 (Collapsed Lung)", effect: "MOVE -2（最低 1）；死亡豁免惩罚 +1", fix: "强化急救 DV15；手术 DV15" },
  { roll: 5, name: "肋骨骨折 (Broken Ribs)", effect: "每回合移动超过 4m 时受到 5 点无视护甲伤害", fix: "强化急救 DV13；强化急救 DV15 或手术 DV13" },
  { roll: 6, name: "手臂骨折 (Broken Arm)", effect: "该手臂无法使用，掉落手持物", fix: "强化急救 DV13；强化急救 DV15 或手术 DV13" },
  { roll: 7, name: "异物嵌入 (Foreign Object)", effect: "每回合移动超过 4m 时受到 5 点无视护甲伤害", fix: "急救或强化急救 DV13，永久处理" },
  { roll: 8, name: "腿部骨折 (Broken Leg)", effect: "MOVE -4（最低 1）", fix: "强化急救 DV13；强化急救 DV15 或手术 DV13" },
  { roll: 9, name: "肌肉撕裂 (Torn Muscle)", effect: "近战攻击检定 -2", fix: "急救或强化急救 DV13，永久处理" },
  { roll: 10, name: "脊椎损伤 (Spinal Injury)", effect: "下一回合无法执行动作（仍可移动）；死亡豁免惩罚 +1", fix: "强化急救 DV15；手术 DV15" },
  { roll: 11, name: "手指粉碎 (Crushed Fingers)", effect: "涉及该手的所有检定 -4", fix: "强化急救 DV13；手术 DV15" },
  { roll: 12, name: "断腿 (Dismembered Leg)", effect: "MOVE -6（最低 1），无法躲避；死亡豁免惩罚 +1", fix: "不可紧急处理；手术 DV17" },
];

export const HEAD_CRIT_INJURIES: CriticalInjuryEntry[] = [
  { roll: 2, name: "眼球毁损 (Lost Eye)", effect: "失去一只眼睛，远程攻击与视觉察觉 -4；死亡豁免惩罚 +1", fix: "不可紧急处理；手术 DV17" },
  { roll: 3, name: "脑部损伤 (Brain Injury)", effect: "所有检定 -2；死亡豁免惩罚 +1", fix: "不可紧急处理；手术 DV17" },
  { roll: 4, name: "眼部受伤 (Damaged Eye)", effect: "远程攻击与视觉察觉 -2", fix: "强化急救 DV15；手术 DV13" },
  { roll: 5, name: "脑震荡 (Concussion)", effect: "所有检定 -2", fix: "急救或强化急救 DV13，永久处理" },
  { roll: 6, name: "下颌骨折 (Broken Jaw)", effect: "涉及说话的所有检定 -4", fix: "强化急救 DV15；强化急救或手术 DV13" },
  { roll: 7, name: "头部异物 (Foreign Object)", effect: "每回合移动超过 4m 时受到 5 点无视护甲伤害", fix: "急救或强化急救 DV13，永久处理" },
  { roll: 8, name: "颈椎挥鞭伤 (Whiplash)", effect: "死亡豁免惩罚 +1", fix: "强化急救 DV13；强化急救或手术 DV13" },
  { roll: 9, name: "颅骨裂伤 (Cracked Skull)", effect: "头部受到的穿透伤害改为 ×3（原 ×2）；死亡豁免惩罚 +1", fix: "强化急救 DV15；强化急救或手术 DV15" },
  { roll: 10, name: "耳部受损 (Damaged Ear)", effect: "移动超过 4m 后下一回合无法移动；听觉察觉 -2", fix: "强化急救 DV13；手术 DV13" },
  { roll: 11, name: "气管压迫 (Crushed Windpipe)", effect: "无法说话；死亡豁免惩罚 +1", fix: "不可紧急处理；手术 DV15" },
  { roll: 12, name: "耳廓缺失 (Lost Ear)", effect: "听觉察觉 -4；步行超过 4 米后下回合不能移动；死亡豁免惩罚 +1", fix: "不可紧急处理；手术 DV17" },
];

export const ARMOR_RULE_TABLE = [
  { name: "皮夹克 (Leather)", sp: 4, penalty: "无", cost: "20 eb" },
  { name: "凯夫拉 (Kevlar)", sp: 7, penalty: "无", cost: "50 eb" },
  { name: "轻型护甲夹克 (Light Armorjack)", sp: 11, penalty: "无", cost: "100 eb" },
  { name: "附甲式接入套装 (Bodyweight Suit)", sp: 11, penalty: "无", cost: "1000 eb" },
  { name: "中型护甲夹克 (Medium Armorjack)", sp: 12, penalty: "REF / DEX / MOVE -2", cost: "100 eb" },
  { name: "重型护甲夹克 (Heavy Armorjack)", sp: 13, penalty: "REF / DEX / MOVE -2", cost: "500 eb" },
  { name: "防爆护甲 (Flak)", sp: 15, penalty: "REF / DEX / MOVE -4", cost: "500 eb" },
  { name: "金属齿轮 (Metalgear)", sp: 18, penalty: "REF / DEX / MOVE -4", cost: "5000 eb" },
];
