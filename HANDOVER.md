# Cyberpunk RED Suite · 项目交接包（Handover Package）

> 2026-12-17 · v4.2.0 基于 `b67c0fd`，包含内置动态雾、启动恢复及名册保护。旧版移除雾效的记录仅供历史参考。参阅[动态雾操作说明](docs/DYNAMIC_FOG.md)和[名册恢复](docs/V4.md)。

> 插件 **v4.2.0**

> 源码版本以 `public/manifest.json` 为准。线上版本以 GitHub Pages 的插件清单为准。

---

## v4.1.4 变更

- 共用 NPC 模板按 Token 保存血量和护甲。参战时使用先攻记录，离开先攻后使用房间 npcVitals。玩家可筛选自己的角色。
- 回归测试新增同名 NPC、跨窗口结算、延迟重绘和重新参战。真实多人房间仍需实测。

## v4.1.3 变更

- 快捷栏改版，收起后保留提醒和拖动柄。地图样式预览使用满血满甲。

## v4.1.2 变更

- 先攻条将状态和换位箭头分行显示，新增切角卡片、分段血条和当前行动者自动滚动。保留 200px 展开高度。
- 回归测试覆盖六种宽度、换位、编辑、折叠、跨轮滚动与模拟玩家视角。

## v4.1.1 变更

- 修复 HP、头甲、躯甲文字向右下偏移的问题。OBR 文字框以左上角定位，与切角底板共用尺寸。上方状态也按文字框居中。同步时原位更新旧文字。
- 回归测试从 SDK 生成的底板路径核对三个文字框的边界，覆盖旧版迁移、缩放、镜像和小尺寸。

## v4.1.0 变更

- 地图和设置预览共用 `src/utils/vitalHud.ts`。首次同步替换旧矩形血条，左侧为头甲，右侧为躯甲，下方为生命。护甲显示由 `showArmorArcs` 控制。
- 战术光环在绘图层按插件标记查找，支持关闭及重复清理。标题和按钮组在窄窗口下自动换行。

## v4.0.0 变更

- [新版操作与验收说明](docs/V4.md)列出尚需实测的多人流程。原始提案放在 `docs/FEATURES.md`，功能边界以新版说明为准。
- `src/data/skills.ts` 保存附件扩展表的 175 条目录数据。角色卡、骰子页、团队检定和快捷搜索共用该目录。通用搜索在 `src/utils/search.ts`。
- `src/utils/conditions.ts` 计算状态标签和计时。计时 -1 表示下次行动开始，-2 表示下次行动结束，正数按换轮递减。无计时保持手动。旧卡无需迁移。
- `src/services/combat.ts` 保存 GM 本地历史，按房间和场景分隔。场景仅写入 `com.redsuite.obr/history-id` 标识。
- `src/services/session.ts` 使用 `com.redsuite.obr/ops-v4` 频道同步团队检定和已揭示楼层。GM 后台负责校验玩家身份和结算。GM 与玩家视图使用不同存储键。
- 彩色标识为 `public/icon.svg`，单色工具栏字标为 `public/action-icon.svg`。地图附件中的文字指定为 PLAIN，血条填充层始终高于底板。

## 1. 项目基础信息与线上地址

- **项目名称**：Cyberpunk RED Suite（Owlbear Rodeo 2.0 跑团扩展插件）
- **GitHub 账号 / 仓库**：https://github.com/circle1496-arch/cyberpunk-red-obr
- **Owlbear Rodeo 安装地址（Manifest URL）**：
  ```text
  https://circle1496-arch.github.io/cyberpunk-red-obr/manifest.json
  ```
- **网页独立预览地址**：https://circle1496-arch.github.io/cyberpunk-red-obr/

---

## 2. 技术栈与构建部署

- **框架与依赖**：React 18.3 + TypeScript 5.6 + Vite 6 + `@owlbear-rodeo/sdk` 3.1 + `lucide-react`
- **本地运行与构建**：
  ```powershell
  npm install
  npm run dev      # 本地开发服务（http://localhost:5173，已开启 CORS）
  npm run build    # TypeScript 检查 + Vite 多入口打包（index.html + background.html）
  ```
- **GitHub Pages 一键发布**：
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\deploy.ps1
  ```
  - **关键机制**：`vite.config.ts` 内置 `obrManifestBasePlugin`，读取环境变量 `VITE_BASE="/cyberpunk-red-obr/"` 后，会自动给 `dist/manifest.json` 中的 `icon`、`background_url`、`action.icon`、`action.popover` 补全子路径前缀。
  - **发布范围**：脚本推送本地 `main` 并强推构建产物到 `gh-pages`。发布前检查分支和工作区，确保构建内容与提交一致。日常验证只运行 `npm run build`。

---

## 3. 系统架构与多入口模式

本插件由 **持久化后台页 (`background.html`)** 与 **多模式前端页 (`index.html?mode=...`)** 组成，共用同一份房间元数据（`OBR.room`）与广播频道（`OBR.broadcast`）。

```mermaid
flowchart LR
  BG["background.html / background.ts<br/>持久化后台进程"] -->|进房自动打开| HUD["?mode=hud<br/>顶部先攻悬浮窗"]
  BG -->|进房自动打开| DOCK["?mode=dock<br/>左下角紧凑快捷栏"]
  BG -->|进房自动打开| SEARCH["?mode=search<br/>右上角快速搜索栏"]
  BG -->|注册右键菜单| CTX["Token 右键菜单<br/>战斗 / 受击 / 状态 / 血条 / 角色卡"]
  BG -->|注册右侧工具栏| TOOL["RED 战术范围模板<br/>手雷 / 霰弹 / 烟雾"]
  DOCK -->|按标签打开| PANEL["?mode=panel&tab=...<br/>工作台主面板"]
  CTX -->|快捷弹窗| QUICK["?mode=quick-damage / quick-status"]
  PANEL -->|广播转场| TRANS["?mode=transition<br/>6 种赛博红转场横幅"]
```

### 页面路由表（`src/main.tsx`）

| URL 参数 | 渲染组件 | 用途 |
| --- | --- | --- |
| 默认 / `?mode=panel&tab=<tab>&charId=<id>` | `App.tsx` | 主工作台（`characters` / `bestiary` / `dice` / `wiki` / `netrunner` / `tokens` / `gm`） |
| `?mode=hud` | `InitiativeHud.tsx` | 顶部横排立绘先攻悬浮窗（可收起、可拖拽、显示血量） |
| `?mode=dock` | `QuickDock.tsx` | 左下角紧凑快捷栏（472px 单行胶囊，可收起至 86px、可拖拽） |
| `?mode=search` | `QuickSearchBar.tsx` | 右上角快速搜索浮窗（可收起至 76px、可拖拽） |
| `?mode=transition&title=...&subtitle=...&kicker=...&duration=...&variant=...` | `TransitionOverlay.tsx` | 全房转场横幅（播放完自动关闭） |
| `?mode=quick-damage&tokenId=...` | `QuickTokenPopover.tsx` | 右键 Token 弹出的快速受击 / 治疗 / 修甲结算窗 |
| `?mode=quick-status&tokenId=...` | `QuickTokenPopover.tsx` | 右键 Token 弹出的 12 项赛博状态标记窗 |

---

## 4. 代码目录与文件职责

- **配置与入口**
  - `public/manifest.json` — Owlbear Rodeo 扩展清单（含 `background_url`，已移除 `autoplay` 与音乐功能，当前 `v4.2.0`）
  - `public/icon.svg` & `public/icons/*.svg` — 扩展图标、工具栏与右键菜单图标（`damage` / `hpbar` / `sheet` / `status` / `template` / `trash`）
  - `index.html` / `background.html` — 主页面与后台页 HTML 入口
  - `vite.config.ts` — 多入口打包与 `manifest.json` 子路径自动重写插件
  - `deploy.ps1` — 构建 + 推送 `main` + 强推 `dist/` 至 `gh-pages` 一键脚本
- **核心引擎与状态**
  - `src/types/red.ts` — 全量 TypeScript 数据模型（角色卡、战斗单位、骰子记录、状态、光环、房间状态）
  - `src/utils/redRules.ts` — 赛博朋克红核心公式：Max HP、重伤阈值、死亡豁免、人性/共情、简化先攻 `1d10+REF`、受击穿透与护甲削减（爆头 ×2、AP -2 SP）、JSON 导入标准化
  - `src/utils/redDice.ts` — 赛博朋克红掷骰引擎：1d10 检定（10 爆骰 / 1 倒扣）、Nd6 伤害（双 6 致命伤检测）、12 项状态元数据
  - `src/services/obrBridge.ts` — Owlbear Rodeo SDK 封装（含脱离 OBR 时的 `localStorage` 本地预览降级）、浮窗位置记忆与防越界拖拽定位、Token 赛博血条/护甲标签/状态标签/战术光环渲染、时停/视口同步/转场/掷骰广播、战术范围模板放置
  - `src/background.ts` — 持久化后台进程：自动弹出三大浮窗、注册右侧战术模板工具、注册 Token 右键菜单、监听广播
  - `src/hooks/useRedSuite.ts` — 全局房间数据读写、Token 绑定、战斗/先攻/手动重排、角色卡 CRUD、受击结算、骰子记录、时停
  - `src/hooks/usePopoverDrag.ts` — 基于 `screenX / screenY` 与 `setPointerCapture` 的无抖动浮窗拖拽 Hook
  - `src/hooks/useSharedRoster.ts` / `src/services/sharedRoster.ts` — 公开角色卡请求、分发、编辑授权与保存
- **内置规则数据**
  - `src/data/redEquipment.ts` — 装备资料
  - `src/data/netCatalog.ts` — 黑客资料库，供 `src/components/NetrunnerReferencePanel.tsx` 速查
  - `src/data/presets.ts` — 官方护甲预设 + 3 张开箱即用示例角色卡（独狼 V、黑客露西、漩涡帮暴徒）
  - `src/data/redBestiary.ts` — 7 类核心规则书经典敌人图鉴（杂兵/安保/帮派头目/黑客/精锐独狼/赛博精神病/无人机）
  - `src/data/redWikiData.ts` — 单发射程 DV 表（p.173）、身体/头部 2d6 致命伤表（p.187-188）、护甲惩罚表（p.96）
- **UI 组件**
  - `src/App.tsx` — 主工作台壳与独立预览模式的本地转场覆盖层
  - `src/components/InitiativeHud.tsx` — 顶部横排立绘先攻悬浮窗
  - `src/components/QuickDock.tsx` — 左下角紧凑快捷栏
  - `src/components/QuickSearchBar.tsx` — 右上角快速搜索浮窗
  - `src/components/CharacterPanel.tsx` — 角色卡列表/编辑器 + JSON 导入导出 + 技能/武器一键掷骰 + 全部参战
  - `src/components/NpcBestiaryPanel.tsx` — NPC 图鉴（一键参战 / 入库）
  - `src/components/DicePanel.tsx` — RED 1d10 检定 + Nd6 伤害 + GM 暗骰 + 全房历史
  - `src/components/RulesWikiPanel.tsx` — 射程 DV / 致命伤（含 2d6 抽伤） / 护甲 / 核心公式速查
  - `src/components/TokenSyncPanel.tsx` — 地图 Token 绑定、赛博血条全局/单体开关、NPC 隐藏精确 HP 开关、战术光环、全部参战
  - `src/components/GmControlPanel.tsx` — 浮窗开关与重置位置、GM 同步视口、6 套可临时自定义的 RED 转场编辑器（已移除背景音乐）
  - `src/components/DamagePopover.tsx` — 可复用 RED 受击/治疗/修甲结算组件
  - `src/components/QuickTokenPopover.tsx` — 右键 Token 快速受击与状态标记小窗
  - `src/components/TransitionOverlay.tsx` — 6 套赛博风格转场动效横幅
  - `src/styles.css` — Cyberpunk RED 暗黑霓虹视觉样式表

---

## 5. 已拍板的产品需求与红线约束（接手必读）

1. **先攻规则（用户明确指定）**：
   - 战斗先攻采用**简化规则 `1d10 + REF`**（不含爆骰/倒扣、不含独狼战斗觉察加值）。
   - 普通技能检定（骰子面板 & 角色卡点击技能）采用完整 RED 规则（10 爆骰 `+1d10` / 1 倒扣 `-1d10`），武器伤害 `Nd6` 自动检测 ≥2 个 `6` 触发致命伤。
2. **先攻界面唯一化与 GM 控场**：
   - 主面板的竖排先攻列表已删除，统一收口到**顶部横排立绘先攻悬浮窗**。
   - GM 可直接**左右拖拽立绘换位**、悬停点击 **`←/→` 微调顺序**、点击金色数字**手动修改先攻值**；玩家端只读。
   - 血量显示规则：GM 看到所有人精确 HP（如 `28/40`）；玩家看到己方 PC 精确 HP，对 NPC 仅显示颜色血条不显示数字。
   - 同名 Token 必须按唯一 `token.id` 独立加入战斗并自动编号（`#2`、`#3`），且 NPC 实例扣血互不影响。
3. **角色卡与血条权限（v3.7.1 实现）**：
   - 玩家可从快捷栏和工作台查看公开角色卡，只有被 GM 指定的玩家可编辑对应卡。GM 端按发送者身份和原卡的 `editorPlayerId` 校验保存请求。
   - NPC、敌人和 Mook 不进入公开名册。血条管理仍限 GM。旧交接中“所有角色卡入口仅 GM 可见”的描述已过时。
4. **上方通知提示条策略**：
   - 关闭所有常规操作的 `OBR.notification.show` 顶部提示，**仅保留全房掷骰结果播报**（`notifyUser(..., true)`）。
5. **明确移除项（禁止擅自加回）**：
   - **光源、墙体、门、迷雾挖空、碰撞检测**已应用户要求彻底删除（用户使用自己单独的光源/墙体扩展），请勿修改场景 `FOG` 图层或添加墙/光工具。
6. **浮窗尺寸与交互红线**：
   - Owlbear Rodeo 单个 Popover 存在约 `550–600px` 最大宽度上限，左下角快捷栏必须保持紧凑（当前 `472px` 纯文字短胶囊，收起 `86px`），避免右侧按钮和拖拽手柄被截断。
   - 三大浮窗（先攻栏、快捷栏、搜索栏）均需保留**收起/展开** + **六点拖拽手柄** + `localStorage` 位置记忆。
7. **转场模板原则**：
   - 6 套内置赛博朋克红转场（高危交火 / 暗网潜入 / 休整期 / 夜之城区域过场 / 致命警报 / MAXTAC·创伤小组）必须永久保留；点击模板载入编辑区供临时修改角标/标题/副标题/风格/时长，不修改原始模板，同时提供 `▶` 直接播放原模板与「还原模板默认」。

---

## 6. 数据持久化与通信协议

| 键 / 频道 | 位置 | 说明 |
| --- | --- | --- |
| `com.redsuite.obr/room-data` | `OBR.room` metadata | 极简房间同步状态（仅 `combat`、`tokenLinks`、`tokenAuras`、`tokenStatuses`、`timers`、`settings`，不含角色卡/骰子历史/长头像 URL，注意 16KB 上限） |
| `obr_red_characters_v2_<roomId>` | `localStorage` + `BroadcastChannel` | GM 角色卡库本地持久化（按房间 ID 隔离，跨浮窗同步；首次加载自动迁移旧版房间元数据并瘦身） |
| `obr_red_dicelog_v2_<roomId>` | `localStorage` + `OBR.broadcast` | 掷骰历史记录（占房间元数据 0 字节，远端掷骰通过广播实时入库） |
| `com.redsuite.obr/public-roster-v1` | `OBR.broadcast` | 玩家请求公开角色卡、GM 分发和校验编辑请求 |
| `com.redsuite.obr/token-overlay` & `.../token-overlay-part` | `OBR.scene.items` metadata | 标记挂载在 Token 上的附件（`vital-*` 圆弧与数值、`status-0` 等独立文字、`tactical-aura`） |
| `com.redsuite.obr/tactical-template` | `OBR.scene.items` metadata | 标记右侧工具放置的战术范围模板 |
| `com.redsuite.obr/viewport-sync` | `OBR.broadcast` (`REMOTE`) | GM 视角同步 `{ position, scale }` |
| `com.redsuite.obr/transition` | `OBR.broadcast` (`REMOTE`) + 本地直显 | 全房转场横幅 `TransitionPayload` |
| `com.redsuite.obr/dice-roll` | `OBR.broadcast` (`REMOTE`) + 本地直显 | 全房公开掷骰结果播报 `DiceRollRecord` |
| `obr_red_popover_pos_v1_<hud\|dock\|search>` | `localStorage` | 三大浮窗各自拖动后的 `{ left, top }` 位置记忆 |
| `obr_red_sync_v2_standalone` | `localStorage` | 非 OBR 独立浏览器预览模式下的同步状态持久化 |

---

## 7. 已知注意事项与后续建议

1. **角色卡备份**。GM 名册按房间保存在本机浏览器。换设备或清理站点数据前，先导出完整 JSON。玩家获取公开名册需要 GM 在线响应。
2. **同步排查**。房间元数据仅保存 `RedSuiteRoomSyncData`。遇到多选或跨浮窗操作覆盖时，检查 `useRedSuite.ts` 调用的 `updateRoomSyncData`，用同名 Token 和连续操作复测。
3. **回退边界**。v3.7.2 的 Token 所有权预览与同步已撤回。修改玩家编辑权限时，分别验证 GM、获授权玩家和其他玩家的读取与保存行为。
