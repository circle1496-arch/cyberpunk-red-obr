# Cyberpunk RED Suite · 项目交接包（Handover Package）

> 生成时间：2026-12-10  
> 当前线上稳定版本：**`v3.6.1`**  
> Git `main` HEAD：**`439d816`**（工作区干净）  
> Git `gh-pages` HEAD：**`72109e0`**

---

## 1. 项目基础信息与线上地址

- **项目名称**：Cyberpunk RED Suite（Owlbear Rodeo 2.0 跑团扩展插件）
- **本地工作区**：`d:\桌面\CoopStudio\RED插件`
- **参考规则书**：`d:\桌面\文件\04_跑团\赛博朋克红\RED\RED核心规则 & 各扩展角色卡\cyberpunkredcorerulebook.pdf`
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
  - **发布方式说明**：用户当前本地 `gh` CLI 令牌具备 `repo` 权限但不含 `workflow` 权限，因此采用 `deploy.ps1` 将 `dist/` 强制推送到 `gh-pages` 分支，由 GitHub Pages（legacy 模式）自动发布，无需 GitHub Actions。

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
| 默认 / `?mode=panel&tab=<tab>&charId=<id>` | `App.tsx` | 主工作台（`characters` / `bestiary` / `dice` / `wiki` / `tokens` / `gm`） |
| `?mode=hud` | `InitiativeHud.tsx` | 顶部横排立绘先攻悬浮窗（可收起、可拖拽、显示血量） |
| `?mode=dock` | `QuickDock.tsx` | 左下角紧凑快捷栏（472px 单行胶囊，可收起至 86px、可拖拽） |
| `?mode=search` | `QuickSearchBar.tsx` | 右上角快速搜索浮窗（可收起至 76px、可拖拽） |
| `?mode=transition&title=...&subtitle=...&kicker=...&duration=...&variant=...` | `TransitionOverlay.tsx` | 全房转场横幅（播放完自动关闭） |
| `?mode=quick-damage&tokenId=...` | `QuickTokenPopover.tsx` | 右键 Token 弹出的快速受击 / 治疗 / 修甲结算窗 |
| `?mode=quick-status&tokenId=...` | `QuickTokenPopover.tsx` | 右键 Token 弹出的 6 项赛博状态标记窗 |

---

## 4. 代码目录与文件职责

- **配置与入口**
  - `public/manifest.json` — Owlbear Rodeo 扩展清单（含 `background_url`，已移除 `autoplay` 与音乐功能，当前 `v3.6.0`）
  - `public/icon.svg` & `public/icons/*.svg` — 扩展图标、工具栏与右键菜单图标（`damage` / `hpbar` / `sheet` / `status` / `template` / `trash`）
  - `index.html` / `background.html` — 主页面与后台页 HTML 入口
  - `vite.config.ts` — 多入口打包与 `manifest.json` 子路径自动重写插件
  - `deploy.ps1` — 构建 + 推送 `main` + 强推 `dist/` 至 `gh-pages` 一键脚本
- **核心引擎与状态**
  - `src/types/red.ts` — 全量 TypeScript 数据模型（角色卡、战斗单位、骰子记录、状态、光环、音乐、房间状态）
  - `src/utils/redRules.ts` — 赛博朋克红核心公式：Max HP、重伤阈值、死亡豁免、人性/共情、简化先攻 `1d10+REF`、受击穿透与护甲削减（爆头 ×2、AP -2 SP）、JSON 导入标准化
  - `src/utils/redDice.ts` — 赛博朋克红掷骰引擎：1d10 检定（10 爆骰 / 1 倒扣）、Nd6 伤害（双 6 致命伤检测）、6 项状态元数据
  - `src/services/obrBridge.ts` — Owlbear Rodeo SDK 封装（含脱离 OBR 时的 `localStorage` 本地预览降级）、浮窗位置记忆与防越界拖拽定位、Token 赛博血条/护甲标签/状态标签/战术光环渲染、时停/视口同步/转场/掷骰广播、战术范围模板放置
  - `src/background.ts` — 持久化后台进程：自动弹出三大浮窗、注册右侧战术模板工具、注册 Token 右键菜单、监听广播与持久化 BGM 播放
  - `src/hooks/useRedSuite.ts` — 全局房间数据读写、Token 绑定、战斗/先攻/手动重排、角色卡 CRUD、受击结算、骰子记录、时停
  - `src/hooks/usePopoverDrag.ts` — 基于 `screenX / screenY` 与 `setPointerCapture` 的无抖动浮窗拖拽 Hook
- **内置规则数据**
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
3. **角色卡与血条菜单仅 GM 可见**：
   - 非 GM 玩家在左下角快捷栏、主工作台 Tab、Token 右键菜单（「查看 RED 角色卡」「显示/隐藏血条」）以及右上角搜索结果中均看不到角色卡与血条管理入口。
4. **上方通知提示条策略**：
   - 关闭所有常规操作的 `OBR.notification.show` 顶部提示，**仅保留全房掷骰结果播报**（`notifyUser(..., true)`）。
5. **明确移除项（禁止擅自加回）**：
   - **光源、墙体、门、迷雾挖空、碰撞检测**已应用户要求彻底删除（用户使用自己单独的光源/墙体扩展），请勿修改场景 `FOG` 图层或添加墙/光工具。
6. **浮窗尺寸与交互红线**：
   - Owlbear Rodeo 单个 Popover 存在约 `550–600px` 最大宽度上限，左下角快捷栏必须保持紧凑（当前 `528px` 纯文字短胶囊，收起 `86px`），避免右侧按钮和拖拽手柄被截断。
   - 三大浮窗（先攻栏、快捷栏、搜索栏）均需保留**收起/展开** + **六点拖拽手柄** + `localStorage` 位置记忆。
7. **转场模板原则**：
   - 6 套内置赛博朋克红转场（高危交火 / 暗网潜入 / 休整期 / 夜之城区域过场 / 致命警报 / MAXTAC·创伤小组）必须永久保留；点击模板载入编辑区供临时修改角标/标题/副标题/风格/时长，不修改原始模板，同时提供 `▶` 直接播放原模板与「还原模板默认」。

---

## 6. 数据持久化与通信协议

| 键 / 频道 | 位置 | 说明 |
| --- | --- | --- |
| `com.redsuite.obr/room-data` | `OBR.room` metadata | 极简房间同步状态（仅 `combat`、`tokenLinks`、`tokenAuras`、`tokenStatuses`、`settings`，不含角色卡/骰子历史/长头像 URL，严格控制在 1–2KB 以内避免触及 OBR 16KB 房间上限） |
| `obr_red_characters_v2_<roomId>` | `localStorage` + `BroadcastChannel` | GM 角色卡库本地持久化（按房间 ID 隔离，5MB+ 容量，跨浮窗毫秒级同步；首次加载自动迁移旧版房间元数据并瘦身） |
| `obr_red_dicelog_v2_<roomId>` | `localStorage` + `OBR.broadcast` | 掷骰历史记录（占房间元数据 0 字节，远端掷骰通过广播实时入库） |
| `com.redsuite.obr/token-overlay` & `.../token-overlay-part` | `OBR.scene.items` metadata | 标记挂载在 Token 上的附件（`bar-bg`、`bar-fill`、`label`、`status-label`、`tactical-aura`） |
| `com.redsuite.obr/tactical-template` | `OBR.scene.items` metadata | 标记右侧工具放置的战术范围模板 |
| `com.redsuite.obr/viewport-sync` | `OBR.broadcast` (`REMOTE`) | GM 视角同步 `{ position, scale }` |
| `com.redsuite.obr/transition` | `OBR.broadcast` (`REMOTE`) + 本地直显 | 全房转场横幅 `TransitionPayload` |
| `com.redsuite.obr/dice-roll` | `OBR.broadcast` (`REMOTE`) + 本地直显 | 全房公开掷骰结果播报 `DiceRollRecord` |
| `obr_red_popover_pos_v1_<hud\|dock\|search>` | `localStorage` | 三大浮窗各自拖动后的 `{ left, top }` 位置记忆 |
| `obr_red_sync_v2_standalone` | `localStorage` | 非 OBR 独立浏览器预览模式下的同步状态持久化 |

---

## 7. 已知注意事项与后续建议

1. **OBR 房间元数据 16KB 限制提示**：
   - 目前房间全量状态存在单个 `com.redsuite.obr/room-data` key 下；如果未来角色卡数量非常多（如 20+ 张且带大量文本/长头像 URL），接近 OBR 单 key 16KB 限制时可能出现写入静默失败。
   - 此前曾尝试过未测试充分的 4-key 拆分导致先攻覆盖问题，现已干净回滚到稳定的 **`v3.5.5` (`439d816`)**。若后续确实需要扩容，建议将 `characters` 迁至 `OBR.scene` / 分片 key，并在写入前先 `await loadRoomData()` 拉取最新远端状态再合并，充分实测后再上线。
2. **多选加入战斗与连续点击**：
   - `v3.5.2`–`v3.5.3` 已修复右键多选过滤（改为 `some`）和同名 Token 自动编号；如果用户反馈在多个浮窗（如工作台与顶部先攻栏）之间交替快速添加先攻出现覆盖，优先检查 `useRedSuite.ts` 中 `commitData` 依赖本地 `dataRef.current` 而非远端最新 `OBR.room.getMetadata()` 的竞态问题（这是最常见的跨 iframe 写覆盖根因）。
3. **GitHub 网络偶发 502**：
   - 用户本地网络偶发到 `github.com:443` 的 502 超时；若 `deploy.ps1` 推送失败，通常重试一次即可成功，也可考虑额外配置 Cloudflare Pages / Vercel 镜像。

---

## 8. 下一段对话接手提示词（可直接复制）

> 请先阅读项目根目录的 `HANDOVER.md`，完整了解 `Cyberpunk RED Suite`（当前版本 `v3.5.5`，commit `439d816`）的架构、用户已确认的规则约束与部署方式。请严格遵守交接文档中的产品红线（不加回光源/墙体、保留简化 `1d10+REF` 先攻、角色卡与血条菜单仅 GM 可见、不恢复非掷骰顶部提示条）。了解完成后，请帮我处理以下新需求：……
