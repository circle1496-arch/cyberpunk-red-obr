// Static statistics and concise effects from the netrunning reference workbook.
export const NET_CATALOG = {
  "programs": [
    {
      "name": "橡皮擦",
      "kind": "强化",
      "atk": 0,
      "defense": 0,
      "rez": 7,
      "effect": "斗篷检定 +2。",
      "price": "20欧元 （平价）"
    },
    {
      "name": "放大镜",
      "kind": "强化",
      "atk": 0,
      "defense": 0,
      "rez": 7,
      "effect": "探路者检定 +2。",
      "price": "20欧元 （平价）"
    },
    {
      "name": "飞毛腿冈萨雷斯",
      "kind": "强化",
      "atk": 0,
      "defense": 0,
      "rez": 7,
      "effect": "速度检定 +2。",
      "price": "100欧元 （高级）"
    },
    {
      "name": "蠕虫",
      "kind": "强化",
      "atk": 0,
      "defense": 0,
      "rez": 7,
      "effect": "后门检定 +2。",
      "price": "50欧元 （值钱）"
    },
    {
      "name": "装甲",
      "kind": "防守",
      "atk": 0,
      "defense": 0,
      "rez": 7,
      "effect": "每次脑损伤 −4。同一时间仅一个副本生效，每个副本每次网行只能使用一次。",
      "price": "50欧元 （值钱）"
    },
    {
      "name": "防空炮",
      "kind": "防守",
      "atk": 0,
      "defense": 0,
      "rez": 7,
      "effect": "非黑冰程序攻击你的 ATK 视为 0。同一时间仅一个副本生效，每副本每次网行限用一次。",
      "price": "50欧元 （值钱）"
    },
    {
      "name": "神盾",
      "kind": "防守",
      "atk": 0,
      "defense": 0,
      "rez": 7,
      "effect": "抵消一次非黑冰程序的脑损伤效果，随后停用。同一时间仅一个副本生效，每副本每次网行限用一次。",
      "price": "20欧元 （平价）"
    },
    {
      "name": "禁用锤/班哈默尔",
      "kind": "反程序袭击者",
      "atk": 1,
      "defense": 0,
      "rez": 0,
      "effect": "普通程序 3d6 REZ，黑冰 2d6 REZ。",
      "price": "50欧元 （值钱）"
    },
    {
      "name": "刀剑",
      "kind": "反程序袭击者",
      "atk": 1,
      "defense": 0,
      "rez": 0,
      "effect": "普通程序 2d6 REZ，黑冰 3d6 REZ。",
      "price": "50欧元 （值钱）"
    },
    {
      "name": "碟板粉碎",
      "kind": "反人员袭击者",
      "atk": 0,
      "defense": 0,
      "rez": 0,
      "effect": "使对手非安全脱出。",
      "price": "100欧元 （高级）"
    },
    {
      "name": "地狱矢",
      "kind": "反人员袭击者",
      "atk": 2,
      "defense": 0,
      "rez": 0,
      "effect": "2d6 脑损伤。无绝缘时起火，回合结束损失 2 HP，直至以肉身动作扑灭。",
      "price": "100欧元 （高级）"
    },
    {
      "name": "神经蹂躏",
      "kind": "反人员袭击者",
      "atk": 0,
      "defense": 0,
      "rez": 0,
      "effect": "INT、REF、DEX 各减少 1d6，最低 1，为非永久效果。",
      "price": "100欧元 （高级）"
    },
    {
      "name": "毒死平线",
      "kind": "反人员袭击者",
      "atk": 0,
      "defense": 0,
      "rez": 0,
      "effect": "随机销毁对手碟板中的一个非黑冰程序。",
      "price": "100欧元 （高级）"
    },
    {
      "name": "超级胶水",
      "kind": "反人员袭击者",
      "atk": 2,
      "defense": 0,
      "rez": 0,
      "effect": "目标在 1d6 轮内无法深入或安全脱出，可强制脱出。每副本每次网行限用一次。",
      "price": "100欧元 （高级）"
    },
    {
      "name": "钻脑矢",
      "kind": "反人员袭击者",
      "atk": 1,
      "defense": 0,
      "rez": 0,
      "effect": "1d6 脑损伤。目标下回合少一个网行动作，最低 2。",
      "price": "50欧元 （值钱）"
    }
  ],
  "ice": [
    {
      "name": "眼镜蛇",
      "kind": "反人员黑冰",
      "per": 4,
      "speed": 6,
      "atk": 2,
      "defense": 2,
      "rez": 15,
      "effect": "随机销毁对手碟板中的一个程序。",
      "price": "100欧元 （高级）"
    },
    {
      "name": "巨人",
      "kind": "反人员黑冰",
      "per": 2,
      "speed": 2,
      "atk": 8,
      "defense": 4,
      "rez": 25,
      "effect": "3d6 脑损伤并强制非安全脱出，巨人自身效果不再重复。",
      "price": "1000欧元 （极贵）"
    },
    {
      "name": "地狱犬",
      "kind": "反人员黑冰",
      "per": 6,
      "speed": 6,
      "atk": 6,
      "defense": 2,
      "rez": 20,
      "effect": "2d6 脑损伤。无绝缘时起火，每轮损失 2 HP，直到扑灭。",
      "price": "500欧元 （昂贵）"
    },
    {
      "name": "克拉肯",
      "kind": "反人员黑冰",
      "per": 6,
      "speed": 2,
      "atk": 8,
      "defense": 4,
      "rez": 30,
      "effect": "3d6 脑损伤。目标 1d6 轮内无法继续深入或安全脱出，可强制脱出。",
      "price": "1000欧元 （极贵）"
    },
    {
      "name": "巫妖",
      "kind": "反人员黑冰",
      "per": 8,
      "speed": 2,
      "atk": 6,
      "defense": 2,
      "rez": 25,
      "effect": "INT、REF、DEX 各减少 1d6，最低 1，为非永久效果。",
      "price": "500欧元 （昂贵）"
    },
    {
      "name": "渡鸦",
      "kind": "反人员黑冰",
      "per": 6,
      "speed": 4,
      "atk": 4,
      "defense": 2,
      "rez": 15,
      "effect": "扫除一个随机激活的防守程序并造成 1d6 脑损伤。",
      "price": "50欧元 （值钱）"
    },
    {
      "name": "毒蝎",
      "kind": "反人员黑冰",
      "per": 2,
      "speed": 6,
      "atk": 2,
      "defense": 2,
      "rez": 15,
      "effect": "MOVE 在 1 小时内减少 1d6，最低 1。",
      "price": "100欧元 （高级）"
    },
    {
      "name": "臭鼬",
      "kind": "反人员黑冰",
      "per": 2,
      "speed": 4,
      "atk": 4,
      "defense": 2,
      "rez": 10,
      "effect": "遁走判定 −2，直至扫除该黑冰。多个臭鼬可叠加。",
      "price": "500欧元 （昂贵）"
    },
    {
      "name": "鬼火",
      "kind": "反人员黑冰",
      "per": 4,
      "speed": 4,
      "atk": 4,
      "defense": 2,
      "rez": 15,
      "effect": "1d6 脑损伤，下回合网行动作 −1，最低 2。",
      "price": "50欧元 （值钱）"
    },
    {
      "name": "西方龙",
      "kind": "反程序黑冰",
      "per": 6,
      "speed": 4,
      "atk": 6,
      "defense": 6,
      "rez": 30,
      "effect": "6d6 REZ，降至 0 时销毁程序。",
      "price": "1000欧元 （极贵）"
    },
    {
      "name": "杀手",
      "kind": "反程序黑冰",
      "per": 4,
      "speed": 8,
      "atk": 6,
      "defense": 2,
      "rez": 20,
      "effect": "4d6 REZ，降至 0 时销毁程序。",
      "price": "500欧元 （昂贵）"
    },
    {
      "name": "剑齿虎",
      "kind": "反程序黑冰",
      "per": 8,
      "speed": 6,
      "atk": 6,
      "defense": 2,
      "rez": 25,
      "effect": "6d6 REZ，降至 0 时销毁程序。",
      "price": "1000欧元 （极贵）"
    }
  ],
  "defenses": [
    {
      "name": "“杀人蜂群”无人机云",
      "description": "把蜂群视为一名持重型近战武器的敌人。 解除：电子／安全技术 DV17，5 分钟。",
      "data": "8 MOVE•15HP 防御区域的周边"
    },
    {
      "name": "地行无人机",
      "description": "任选两项：超重型手枪、冲锋枪、摄像头。 解除：电子／安全技术 DV21，5 分钟。",
      "data": "4 MOVE•30HP 防御区域的周边"
    },
    {
      "name": "大型空中无人机",
      "description": "任选两项：镖枪、超重型手枪、摄像头。 解除：电子／安全技术 DV21，5 分钟。",
      "data": "6 MOVE•20HP 防御区域的周边"
    },
    {
      "name": "小型空中无人机",
      "description": "任选一项：镖枪、超重型手枪、摄像头。 解除：电子／安全技术 DV17，5 分钟。",
      "data": "6 MOVE•15HP 防御区域的周边"
    },
    {
      "name": "蛛足无人机",
      "description": "任选两项：发射器、超重型近战武器、重型冲锋枪、摄像头。 解除：电子／安全技术 DV21，5 分钟。",
      "data": "4 MOVE•40HP 防御区域的周边"
    },
    {
      "name": "自动血云系统",
      "description": "区域内做 DV15 折磨／药物耐受，失败扣 3d6 HP。气体过滤可防护。 解除：电子／安全技术 DV15，5 分钟。",
      "data": "一次攻击即对所有目标造成伤害 防御区域的周边"
    },
    {
      "name": "近战武器自动进攻系统",
      "description": "使用超重型近战武器数据。 解除：电子／安全技术 DV17，5 分钟。",
      "data": "战斗数字 14 25 HP 防御区域的周边"
    },
    {
      "name": "自动炮塔",
      "description": "可装配步枪、火焰喷射器、镖枪、手枪或冲锋枪。 解除：电子／安全技术 DV17，5 分钟。",
      "data": "战斗数字 14 25 HP 防御区域的周边"
    },
    {
      "name": "监控摄像头",
      "description": "支持低光、红外和紫外观察。 解除：电子／安全技术 DV9，1 分钟。",
      "data": "5HP 技能：觉察过DV17的可以发现它 能看到一个整个房间或走廊"
    },
    {
      "name": "绊脚地板",
      "description": "触发后 MOVE 减少 1d6，离开或破坏后解除。 解除：电子／安全技术 DV13，1 分钟。",
      "data": "20HP 技能：觉察过DV17的可以发现它 1 ROF 防御区域的周边"
    },
    {
      "name": "通电地板",
      "description": "接触时扣 6d6 HP，留在区域内则在回合结束时重复。 解除：电子／安全技术 DV13，1 分钟。",
      "data": "20HP 技能：觉察过DV17的可以发现它 防御区域的周边"
    },
    {
      "name": "激光网格",
      "description": "DV17 柔术可通过，失败按超重型近战武器命中躯干处理。 解除：电子／安全技术 DV17，5 分钟。",
      "data": "技能：觉察过DV17的可以发现它 防御区域的周边"
    },
    {
      "name": "翻转地板",
      "description": "DV15 运动避免坠落，有钩爪可自动通过。坑底可能造成 6d6 直接伤害。 解除：电子／安全技术 DV15，1 分钟。",
      "data": "技能：觉察过DV17的可以发现它 防御区域的周边"
    },
    {
      "name": "黏胶",
      "description": "降低 2d6 MOVE，清除黏胶或脱离区域后解除。 解除：电子／安全技术 DV13，1 分钟。",
      "data": "10HP 技能：觉察过DV17的可以发现它 1 ROF 防御区域的周边"
    },
    {
      "name": "天花板/墙壁打孔器",
      "description": "对躯干造成 6d6，可用护甲抵减。 解除：电子／安全技术 DV13，5 分钟。",
      "data": "20HP 技能：觉察过DV17的可以发现它 1 ROF 防御区域的周边"
    },
    {
      "name": "油滑地板",
      "description": "在区域移动须过 DV15 运动，失败倒地。 解除：电子／安全技术 DV15，1 分钟。",
      "data": "10HP 技能：觉察过DV17的可以发现它 防御区域的周边"
    },
    {
      "name": "震撼板",
      "description": "DV15 折磨／药物耐受，失败则眼耳受损 1 分钟，不加扣 HP。 解除：电子／安全技术 DV15，1 分钟。",
      "data": "5HP 技能：觉察过DV17的可以发现它 防御区域的周边"
    },
    {
      "name": "催眠气体电梯",
      "description": "每轮做 DV13 折磨／药物耐受，失败昏迷，受伤或同伴花动作可唤醒。",
      "data": "60HP 技能：觉察过DV17的可以发现它 防御区域的周边"
    }
  ],
  "hardware": [
    {
      "name": "备份硬盘",
      "description": "占 2 槽，可保存即将销毁的非黑冰程序。用肉身动作重装，仍需有空槽。",
      "price": "100欧元 （高级）"
    },
    {
      "name": "DNA锁",
      "description": "占 2 槽，需生物密钥或通过 DV17 电子／安全技术解锁。",
      "price": "100欧元 （高级）"
    },
    {
      "name": "强化电路",
      "description": "防止碟板被 EMP 或非黑冰程序禁用。",
      "price": "100欧元 （高级）"
    },
    {
      "name": "绝缘电路",
      "description": "防止程序效果点燃碟板和衣物。",
      "price": "100欧元 （高级）"
    },
    {
      "name": "崩溃保险",
      "description": "占 2 槽，免疫程序造成的强制脱出。",
      "price": "100欧元 （高级）"
    },
    {
      "name": "射程升级",
      "description": "接入距离增加至 8 米／码。",
      "price": "100欧元 （高级）"
    }
  ]
} as const;
