# Cyberpunk RED Suite · Owlbear Rodeo 扩展插件

专为 **赛博朋克红（Cyberpunk RED）** 设计的 [Owlbear Rodeo](https://www.owlbear.rodeo/) 2.0 跑团扩展插件，仿照 Full Suite 紧凑工作台风格构建。

## v4.1.4

共用 NPC 卡的 Token 独立记录 HP 和护甲。GM 可在角色卡逐个结算，玩家可筛选「我的角色」并在先攻栏查看自己的护甲。

## v4.1.3

底部快捷栏采用切角图标，收起后保留时停和待检定提示。血条样式预览使用满血满甲，地图继续显示角色实际数值。

先攻条采用切角卡片和分段血条，状态与排序箭头分行显示。当前行动者以青色高亮，轮到自己时以黄色提示。长队列会自动滚动到行动角色。

地图生命值改为下缘圆弧，左右分段弧分别显示头甲和躯甲。GM 可在「血条」页预览并切换显示选项。v4.1.1 修复了地图上 HP、头甲和躯甲文字偏离底板的问题。GM 刷新房间后，插件会在同步时校正已有标记。

[Owlbear Rodeo 安装清单](https://circle1496-arch.github.io/cyberpunk-red-obr/manifest.json) · [独立预览](https://circle1496-arch.github.io/cyberpunk-red-obr/)

参阅[新版操作与验收说明](docs/V4.md)。安装依赖后可用 `npm test` 运行 Chrome 回归测试，再用 `npm run build` 构建。

## 目录导航

- [项目交接](HANDOVER.md) 记录版本基线、权限、同步机制和发布流程。
- `src/` 存放源码，`public/` 存放插件清单和图标。根目录的 `index.html` 和 `background.html` 是构建入口。
- `docs/reference/skills/` 存放本地属性技能总表（PDF、Excel），不提交到 Git，也不参与打包。
- `node_modules/` 存放依赖及构建缓存，`dist/` 是构建产物。

## 核心功能

1. **赛博朋克红自动先攻战斗追踪（`1d10 + REF`）**
   - 一键全员自动先攻（简化规则：`1d10 + REF`，同值按更高 REF 排序），也支持单人重投或点击先攻值手动微调。
   - 回合推进与计时（赛博朋克红每轮 3 秒）、切换回合自动居中镜头到当前行动 Token、GM 隐藏 Token 控制。
   - 支持地图上**右键 Token → 加入 / 移出 RED 战斗**，或选中多个 Token 一键导入。

2. **赛博朋克红角色卡管理 & 通用 JSON 导入导出**
   - 内置完整 RED 角色卡编辑器：10 项核心属性（INT/REF/DEX/TECH/COOL/WILL/LUCK/MOVE/BODY/EMP）、10 大职业与 NPC/Mook 模板。
   - 自动按核心规则书公式计算衍生值：
     - 最大 HP = `10 + 5 × ceil((BODY + WILL) / 2)`（支持 NPC/Mook 自定义覆盖）
     - 重伤阈值（Seriously Wounded）= `ceil(MaxHP / 2)`，低于阈值自动标示 **重伤 -2**，HP 为 0 自动标示 **濒死**
     - 死亡豁免 = `BODY`；最大人性 = `EMP × 10`
   - 支持单张角色卡导出、全量名册备份导出，以及通过上传 `.json` 文件或直接粘贴 JSON 导入。

3. **地图 Token 状态与护甲 SP 联动**
   - 将场景中的地图 Token 绑定到任意 RED 角色卡，在 Token 下方实时同步渲染 `HP / 重伤 / 头部SP / 躯干SP` 悬浮状态条。
   - 内置 **RED 受击与护甲削减结算器**：选择受击部位（躯干 / 头部×2 / 无视护甲）与穿甲弹（AP: SP -2），自动计算穿透伤害、削减对应部位护甲 SP，并同步更新角色卡、战斗列表与地图悬浮标签。

## 本地运行与在 Owlbear Rodeo 中加载

```bash
# 1. 安装依赖
npm install

# 2. 启动本地开发服务（默认端口 5173，已开启 CORS）
npm run dev
```

然后在 Owlbear Rodeo 中加载：
1. 打开 [Owlbear Rodeo](https://www.owlbear.rodeo/profile) 个人资料页或进入房间。
2. 点击 **Extensions → Add Custom Extension**。
3. 填入本地 Manifest 地址：
   ```text
   http://localhost:5173/manifest.json
   ```
4. 生产部署：运行 `npm run build` 后，将 `dist/` 目录部署到 Vercel / Cloudflare Pages / GitHub Pages 等任意 HTTPS 静态托管，并将 `https://你的域名/manifest.json` 填入 Owlbear Rodeo 即可与全队共享。
