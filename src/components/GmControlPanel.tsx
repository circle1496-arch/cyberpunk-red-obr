import {RuntimePanel} from "./RuntimePanel";
import React, { useEffect, useState } from "react";
import {
  Play,
  Eye,
  Film,
  PanelTop,
  PanelBottom,
  RotateCcw,
  Send,
  Database,
  RefreshCw,
  Trash2,
} from "lucide-react";
import {
  broadcastSyncViewport,
  broadcastTransition,
  cleanupLegacyRoomMetadata,
  closeInitiativeHud,
  closeQuickDock,
  closeQuickSearch,
  inspectRoomMetadataUsage,
  openInitiativeHud,
  openQuickDock,
  openQuickSearch,
  resetAllPopoverPositions,
  RoomMetadataUsageReport,
  TransitionPayload,
} from "../services/obrBridge";

interface TransitionTemplate {
  id: NonNullable<TransitionPayload["variant"]>;
  name: string;
  color: string;
  kicker: string;
  title: string;
  subtitle: string;
}

const TRANSITION_TEMPLATES: TransitionTemplate[] = [
  {
    id: "combat",
    name: "高危交火 / 战斗",
    color: "#ff6b78",
    kicker: "// COMBAT TIME · 3 SECONDS PER ROUND //",
    title: "高危交火 · COMBAT TIME",
    subtitle: "进入战斗时间 · 每轮 3 秒 · 投掷 1d10+REF",
  },
  {
    id: "netrun",
    name: "暗网潜入 / NET",
    color: "#2ee59d",
    kicker: "// NET ARCHITECTURE · INTERFACE CONNECTED //",
    title: "暗网潜入 · NETRUN",
    subtitle: "接入 NET 架构 · 黑客接口行动",
  },
  {
    id: "downtime",
    name: "休整期 / 疗伤",
    color: "#ffb829",
    kicker: "// DOWNTIME · RECOVERY · REPAIR · HUSTLE //",
    title: "休整期 · DOWNTIME",
    subtitle: "疗伤恢复 · 护甲修复 · 街头打工结算",
  },
  {
    id: "nightcity",
    name: "夜之城区域过场",
    color: "#00e5ff",
    kicker: "// NIGHT CITY · 2045 TIME OF THE RED //",
    title: "沃森区 · 歌舞伎市场",
    subtitle: "2045 · 红色时代 · 23:40",
  },
  {
    id: "critical",
    name: "致命伤 / 精神病",
    color: "#ff2a3c",
    kicker: "// ⚠ CRITICAL BIO-MONITOR ALERT ⚠ //",
    title: "致命警报 · CRITICAL",
    subtitle: "生命体征危急 · 致命伤 / 赛博精神病警告",
  },
  {
    id: "maxtac",
    name: "暴恐 / 创伤小组",
    color: "#7dd3fc",
    kicker: "// ⚠ TRAUMA TEAM · MAXTAC AIRBORNE INBOUND ⚠ //",
    title: "MAXTAC / 创伤小组抵达",
    subtitle: "重装浮空车已进入空域 · 请立即避让",
  },
];

interface GmControlPanelProps {
  playerRole: "GM" | "PLAYER";
  onLog: (msg: string) => void;
}

export const GmControlPanel: React.FC<GmControlPanelProps> = ({
  playerRole,
  onLog,
}) => {
  // Transition editor state (selecting a template populates this without mutating the template)
  const [selectedTplId, setSelectedTplId] =
    useState<NonNullable<TransitionPayload["variant"]>>("combat");
  const [transKicker, setTransKicker] = useState(TRANSITION_TEMPLATES[0].kicker);
  const [transTitle, setTransTitle] = useState(TRANSITION_TEMPLATES[0].title);
  const [transSub, setTransSub] = useState(TRANSITION_TEMPLATES[0].subtitle);
  const [transDuration, setTransDuration] = useState<number>(2800);

  const loadTemplateToEditor = (tpl: TransitionTemplate) => {
    setSelectedTplId(tpl.id);
    setTransKicker(tpl.kicker);
    setTransTitle(tpl.title);
    setTransSub(tpl.subtitle);
  };

  const resetCurrentTemplate = () => {
    const tpl = TRANSITION_TEMPLATES.find((t) => t.id === selectedTplId);
    if (tpl) loadTemplateToEditor(tpl);
  };

  const isGm = playerRole === "GM";
  const [metaReport, setMetaReport] = useState<RoomMetadataUsageReport | null>(null);
  const [metaBusy, setMetaBusy] = useState(false);

  const refreshMetaReport = async () => {
    setMetaBusy(true);
    try {
      const report = await inspectRoomMetadataUsage();
      setMetaReport(report);
    } catch {
      // ignore
    } finally {
      setMetaBusy(false);
    }
  };

  useEffect(() => {
    if (isGm) {
      refreshMetaReport();
    }
  }, [isGm]);

  const handleCleanupLegacy = async () => {
    setMetaBusy(true);
    try {
      const res = await cleanupLegacyRoomMetadata();
      const report = await inspectRoomMetadataUsage();
      setMetaReport(report);
      onLog(
        res.removedKeys.length > 0
          ? `已清理 ${res.removedKeys.length} 个旧版遗留键，当前房间元数据 ${(res.afterBytes / 1024).toFixed(2)} kB`
          : `已瘦身 RED 房间元数据，当前房间总计 ${(res.afterBytes / 1024).toFixed(2)} kB`
      );
    } catch (err) {
      onLog(`清理失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setMetaBusy(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <RuntimePanel gm={isGm}/>
      {/* Floating HUD Controls */}
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div className="card-title">悬浮窗布局控制 · HUD OVERLAYS</div>
        <div className="row wrap">
          <button
            className="btn btn-cyan btn-sm"
            onClick={async () => {
              onLog(await openInitiativeHud() ? "已打开顶部先攻顺序悬浮窗" : "未能打开，请检查本机状态。");
            }}
          >
            <PanelTop size={12} /> 打开顶部先攻栏
          </button>
          <button className="btn btn-sm" onClick={closeInitiativeHud}>
            关闭顶部先攻栏
          </button>
          <button
            className="btn btn-cyan btn-sm"
            onClick={async () => {
              onLog(await openQuickDock() ? "已打开左下角快捷栏" : "未能打开，请检查本机状态。");
            }}
          >
            <PanelBottom size={12} /> 打开左下角快捷栏
          </button>
          <button className="btn btn-sm" onClick={closeQuickDock}>
            关闭快捷栏
          </button>
          <button
            className="btn btn-cyan btn-sm"
            onClick={async () => {
              onLog(await openQuickSearch() ? "已打开右上角快速搜索浮窗" : "未能打开，请检查本机状态。");
            }}
          >
            打开搜索浮窗
          </button>
          <button className="btn btn-sm" onClick={closeQuickSearch}>
            关闭搜索浮窗
          </button>
          <button
            className="btn btn-sm"
            onClick={async () => {
              await resetAllPopoverPositions();
              onLog("已重置全部浮窗到默认位置");
            }}
          >
            重置浮窗位置
          </button>
        </div>
      </div>

      {/* GM Sync Viewport & Fully Customizable Cyberpunk RED Transitions */}
      {isGm && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="card-title">
            <span>GM 视口同步与自定义转场 · GM TOOLS</span>
            <button
              className="btn btn-primary btn-sm"
              onClick={async () => {
                await broadcastSyncViewport();
                onLog("已广播同步视口给全体玩家");
              }}
            >
              <Eye size={11} /> 同步视口
            </button>
          </div>

          <div style={{ fontSize: 10, color: "var(--text-muted)" }}>
            点击模板载入下方编辑区临时改字（不会修改原模板），或点右侧 ▶ 直接播放原模板：
          </div>

          <div className="grid-2" style={{ gap: 5 }}>
            {TRANSITION_TEMPLATES.map((tpl) => {
              const active = selectedTplId === tpl.id;
              return (
                <div
                  key={tpl.id}
                  className="row"
                  style={{
                    gap: 3,
                    padding: 2,
                    borderRadius: 6,
                    background: active ? "rgba(255,255,255,0.06)" : "transparent",
                    border: `1px solid ${active ? tpl.color : "var(--border)"}`,
                  }}
                >
                  <button
                    className="btn btn-ghost btn-sm"
                    style={{
                      flex: 1,
                      justifyContent: "flex-start",
                      color: tpl.color,
                      padding: "4px 6px",
                    }}
                    onClick={() => loadTemplateToEditor(tpl)}
                    title="载入此模板到下方编辑区（可临时修改文字）"
                  >
                    <Film size={11} /> {tpl.name}
                  </button>
                  <button
                    className="btn btn-ghost btn-icon"
                    style={{ width: 22, height: 22, color: tpl.color }}
                    title="直接按原模板立即广播"
                    onClick={() =>
                      broadcastTransition({
                        variant: tpl.id,
                        kicker: tpl.kicker,
                        title: tpl.title,
                        subtitle: tpl.subtitle,
                        durationMs: transDuration,
                      })
                    }
                  >
                    <Play size={10} />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Live Customizable Transition Editor */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 6,
              padding: 8,
              borderRadius: 6,
              background: "var(--bg-input)",
              border: "1px solid var(--border)",
            }}
          >
            <div className="row-between">
              <span style={{ fontSize: 11, fontWeight: 700, color: "var(--cyan)" }}>
                临时自定义本次转场内容
              </span>
              <button
                className="btn btn-ghost btn-sm"
                onClick={resetCurrentTemplate}
                title="恢复当前模板默认文字"
              >
                <RotateCcw size={11} /> 还原模板默认
              </button>
            </div>

            <div className="row" style={{ gap: 5 }}>
              <select
                className="select"
                style={{ width: 120 }}
                value={selectedTplId}
                onChange={(e) =>
                  setSelectedTplId(e.target.value as NonNullable<TransitionPayload["variant"]>)
                }
                title="切换视觉特效风格"
              >
                {TRANSITION_TEMPLATES.map((t) => (
                  <option key={t.id} value={t.id}>
                    风格：{t.name}
                  </option>
                ))}
              </select>

              <select
                className="select"
                style={{ width: 92 }}
                value={transDuration}
                onChange={(e) => setTransDuration(parseInt(e.target.value, 10) || 2800)}
                title="显示时长"
              >
                <option value={2000}>时长 2 秒</option>
                <option value={2800}>时长 3 秒</option>
                <option value={4000}>时长 4 秒</option>
                <option value={5500}>时长 5.5 秒</option>
              </select>

              <select
                className="select"
                style={{ flex: 1 }}
                value=""
                onChange={(e) => {
                  if (e.target.value) setTransTitle(e.target.value);
                }}
              >
                <option value="">快捷区域...</option>
                <option value="沃森区 · 歌舞伎市场">沃森区</option>
                <option value="市政中心 · 企业广场">市政中心</option>
                <option value="海伍德 · 谷地区">海伍德</option>
                <option value="威斯布鲁克 · 日本街">日本街</option>
                <option value="太平洲 · 战区">太平洲</option>
                <option value="圣多明戈 · 工业区">圣多明戈</option>
                <option value="夜之城外 · 恶土荒原">恶土荒原</option>
              </select>
            </div>

            <input
              className="input"
              value={transKicker}
              onChange={(e) => setTransKicker(e.target.value)}
              placeholder="顶部角标（留空则隐藏）"
              style={{ fontFamily: "var(--font-mono)", fontSize: 11 }}
            />
            <input
              className="input"
              value={transTitle}
              onChange={(e) => setTransTitle(e.target.value)}
              placeholder="转场主标题（必填）"
              style={{ fontWeight: 700 }}
            />
            <input
              className="input"
              value={transSub}
              onChange={(e) => setTransSub(e.target.value)}
              placeholder="副标题 / 时间地点说明（留空则隐藏）"
            />

            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button
                className="btn btn-primary btn-sm"
                disabled={!transTitle.trim()}
                onClick={() =>
                  broadcastTransition({
                    variant: selectedTplId,
                    kicker: transKicker.trim(),
                    title: transTitle.trim(),
                    subtitle: transSub.trim(),
                    durationMs: transDuration,
                  })
                }
              >
                <Send size={11} /> 广播此转场给全房玩家
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Room Metadata Quota Diagnostics & Legacy Cleanup (GM Only) */}
      {isGm && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="card-title">
            <span>
              <Database size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />
              房间元数据体检 · ROOM METADATA (16 kB 上限)
            </span>
            <div className="row title-actions">
              <button
                className="btn btn-ghost btn-sm"
                disabled={metaBusy}
                onClick={refreshMetaReport}
                title="刷新元数据占用检测"
              >
                <RefreshCw size={11} />
              </button>
              <button
                className="btn btn-cyan btn-sm"
                disabled={metaBusy}
                onClick={handleCleanupLegacy}
                title="原子清除旧版遗留键并压缩 RED 房间数据"
              >
                <Trash2 size={11} /> 清理遗留
              </button>
            </div>
          </div>

          {metaReport ? (
            <>
              <div className="row-between" style={{ fontSize: 11 }}>
                <span style={{ color: "var(--text-muted)" }}>
                  全房总计:{" "}
                  <strong
                    style={{
                      color:
                        metaReport.totalBytes > 14000
                          ? "var(--red-bright)"
                          : metaReport.totalBytes > 10000
                          ? "var(--amber)"
                          : "var(--green)",
                    }}
                  >
                    {(metaReport.totalBytes / 1024).toFixed(2)} kB
                  </strong>{" "}
                  / 16.00 kB
                </span>
                <span style={{ color: "var(--cyan)", fontFamily: "var(--font-mono)" }}>
                  RED 占用: {(metaReport.redSuiteBytes / 1024).toFixed(2)} kB
                </span>
              </div>

              {metaReport.legacyRedKeys.length > 0 && (
                <div style={{ fontSize: 11, color: "var(--amber)" }}>
                  检测到 {metaReport.legacyRedKeys.length} 个旧版遗留键，请点击右上角「清理遗留」释放空间。
                </div>
              )}

              {metaReport.entries.length > 0 && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 3,
                    fontSize: 10,
                    fontFamily: "var(--font-mono)",
                    color: "var(--text-muted)",
                    maxHeight: 96,
                    overflowY: "auto",
                  }}
                >
                  {metaReport.entries.slice(0, 6).map((e) => (
                    <div key={e.key} className="row-between">
                      <span
                        style={{
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          maxWidth: "74%",
                          color: e.isLegacyRed
                            ? "var(--amber)"
                            : e.isRedSuite
                            ? "var(--cyan)"
                            : "var(--text-muted)",
                        }}
                      >
                        {e.key}
                      </span>
                      <span>{(e.bytes / 1024).toFixed(2)} kB</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div style={{ fontSize: 11, color: "var(--text-dim)" }}>正在读取房间元数据占用...</div>
          )}
        </div>
      )}
    </div>
  );
};
