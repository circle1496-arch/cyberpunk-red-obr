import React, { useState } from "react";
import {
  Link2,
  RefreshCw,
  Crosshair,
  Flame,
  Shield,
  Sliders,
  Swords,
  Eye,
  EyeOff,
  Sun,
  CircleDot,
} from "lucide-react";
import {
  DamageLocation,
  LightMode,
  RedCharacter,
  RedSuiteSettings,
  SceneTokenInfo,
  TokenAuraConfig,
  TokenLightConfig,
} from "../types/red";
import { calcMaxHp, getWoundState, ROLE_INFO } from "../utils/redRules";
import { DamagePopover } from "./DamagePopover";

interface TokenSyncPanelProps {
  isObr: boolean;
  tokens: SceneTokenInfo[];
  characters: RedCharacter[];
  tokenLinks: Record<string, string>;
  tokenLights: Record<string, TokenLightConfig>;
  tokenAuras: Record<string, TokenAuraConfig>;
  settings: RedSuiteSettings;
  onRefreshTokens: () => Promise<void>;
  onLinkToken: (tokenId: string, characterId: string | null) => Promise<void>;
  onToggleTokenBar: (tokenId: string) => Promise<void>;
  onUpdateTokenLight: (tokenId: string, cfg: TokenLightConfig | null) => Promise<void>;
  onUpdateTokenAura: (tokenId: string, cfg: TokenAuraConfig | null) => Promise<void>;
  onUpdateSettings: (patch: Partial<RedSuiteSettings>) => Promise<void>;
  onFocusToken: (tokenId?: string) => Promise<void>;
  onAddCharacterToCombat: (char: RedCharacter) => Promise<void>;
  onApplyDamageToCharacter: (
    charId: string,
    rawDamage: number,
    location: DamageLocation,
    ap: boolean
  ) => Promise<any>;
  onUpsertCharacter: (char: RedCharacter) => Promise<void>;
}

export const TokenSyncPanel: React.FC<TokenSyncPanelProps> = ({
  isObr,
  tokens,
  characters,
  tokenLinks,
  tokenLights,
  tokenAuras,
  settings,
  onRefreshTokens,
  onLinkToken,
  onToggleTokenBar,
  onUpdateTokenLight,
  onUpdateTokenAura,
  onUpdateSettings,
  onFocusToken,
  onAddCharacterToCombat,
  onApplyDamageToCharacter,
  onUpsertCharacter,
}) => {
  const [openDamageTokenId, setOpenDamageTokenId] = useState<string | null>(null);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {/* Sync Settings */}
      <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div className="card-title">
          <span>
            <Sliders size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />
            地图联动设置 · MAP SYNC
          </span>
          <button className="btn btn-sm" onClick={onRefreshTokens}>
            <RefreshCw size={11} /> 刷新 Token
          </button>
        </div>

        <label className="row" style={{ fontSize: 12, cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={settings.showTokenHealthBar}
            onChange={(e) =>
              onUpdateSettings({ showTokenHealthBar: e.target.checked })
            }
          />
          <span>在地图 Token 上显示赛博朋克风格血条</span>
        </label>

        <label className="row" style={{ fontSize: 12, cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={settings.showTokenOverlay}
            onChange={(e) =>
              onUpdateSettings({ showTokenOverlay: e.target.checked })
            }
          />
          <span>在血条下方显示 HP / 重伤 / 头身护甲 SP 数值</span>
        </label>

        <label className="row" style={{ fontSize: 12, cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={settings.autoCenterCamera}
            onChange={(e) =>
              onUpdateSettings({ autoCenterCamera: e.target.checked })
            }
          />
          <span>战斗切换回合时自动居中镜头到当前行动 Token</span>
        </label>

        <div style={{ borderTop: "1px solid var(--border)", paddingTop: 6, display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--amber)" }}>
            GM 玩家权限策略
          </div>
          <label className="row" style={{ fontSize: 12, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={settings.playersCanToggleDoors}
              onChange={(e) =>
                onUpdateSettings({ playersCanToggleDoors: e.target.checked })
              }
            />
            <span>允许玩家自行右键 / 点击地图门开关门</span>
          </label>
          <label className="row" style={{ fontSize: 12, cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={settings.hideNpcExactHp}
              onChange={(e) =>
                onUpdateSettings({ hideNpcExactHp: e.target.checked })
              }
            />
            <span>隐藏 NPC 地图标签精确 HP 数字（仅显示健康/重伤/濒死）</span>
          </label>
        </div>

        {!isObr && (
          <div style={{ fontSize: 11, color: "var(--amber)" }}>
            当前为本地独立预览模式（使用示例 Token）。在 Owlbear Rodeo
            房间中加载插件后，将自动读取当前场景的真实地图 Token 并渲染悬浮状态条。
          </div>
        )}
      </div>

      {/* Token List */}
      {tokens.length === 0 ? (
        <div className="empty-state">
          当前场景中没有检测到角色层（CHARACTER）Token。请先向地图拖入角色立绘
          Token，然后点击「刷新 Token」。
        </div>
      ) : (
        tokens.map((tok) => {
          const linkedCharId = tokenLinks[tok.id] || "";
          const char = characters.find((c) => c.id === linkedCharId);
          const maxHp = char
            ? calcMaxHp(char.stats.BODY, char.stats.WILL, char.maxHpOverride)
            : 0;
          const wound = char ? getWoundState(char.currentHp, maxHp) : "healthy";
          const isDamageOpen = openDamageTokenId === tok.id && Boolean(char);

          return (
            <div
              key={tok.id}
              className="card"
              style={{ display: "flex", flexDirection: "column", gap: 7 }}
            >
              <div className="row-between">
                <div className="row" style={{ minWidth: 0 }}>
                  <div className="avatar-thumb">
                    {tok.imageUrl ? (
                      <img
                        src={tok.imageUrl}
                        alt={tok.name}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          borderRadius: 5,
                        }}
                      />
                    ) : (
                      tok.name.slice(0, 1).toUpperCase()
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: 12,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {tok.name}
                    </div>
                    <div style={{ fontSize: 10, color: "var(--text-dim)" }}>
                      图层: {tok.layer} {!tok.visible && "· 已隐藏"}
                    </div>
                  </div>
                </div>

                <div className="row" style={{ gap: 3 }}>
                  <button
                    className={`btn btn-icon ${
                      tokenLights?.[tok.id]?.enabled ? "btn-primary" : "btn-ghost"
                    }`}
                    title={
                      tokenLights?.[tok.id]?.enabled
                        ? `随身光源已开启 (${
                            tokenLights[tok.id].mode === "soft" ? "柔光" : "正常光"
                          } ${tokenLights[tok.id].radiusMeters}m，点击关闭)`
                        : "开启 12m 随身光源（受墙和门阻挡）"
                    }
                    onClick={() =>
                      onUpdateTokenLight(
                        tok.id,
                        tokenLights?.[tok.id]?.enabled
                          ? null
                          : {
                              enabled: true,
                              mode: "normal",
                              radiusMeters: 12,
                              color: "#00E5FF",
                              revealFog: true,
                            }
                      )
                    }
                  >
                    <Sun size={13} />
                  </button>
                  <button
                    className={`btn btn-icon ${
                      tokenAuras?.[tok.id]?.enabled ? "btn-cyan" : "btn-ghost"
                    }`}
                    title={
                      tokenAuras?.[tok.id]?.enabled
                        ? `战术光环已开启 (${tokenAuras[tok.id].radiusMeters}m，点击关闭)`
                        : "开启 Token 战术范围光环（如黑客 6m NET 接入环）"
                    }
                    onClick={() =>
                      onUpdateTokenAura(
                        tok.id,
                        tokenAuras?.[tok.id]?.enabled
                          ? null
                          : {
                              enabled: true,
                              radiusMeters: 6,
                              color: "#2EE59D",
                            }
                      )
                    }
                  >
                    <CircleDot size={13} />
                  </button>
                  <button
                    className={`btn btn-icon ${
                      (settings.hiddenBarTokenIds || []).includes(tok.id)
                        ? "btn-ghost"
                        : "btn-cyan"
                    }`}
                    title={
                      (settings.hiddenBarTokenIds || []).includes(tok.id)
                        ? "已隐藏此 Token 的地图血条（点击显示）"
                        : "正在显示此 Token 的地图血条（点击隐藏）"
                    }
                    onClick={() => onToggleTokenBar(tok.id)}
                  >
                    {(settings.hiddenBarTokenIds || []).includes(tok.id) ? (
                      <EyeOff size={13} />
                    ) : (
                      <Eye size={13} />
                    )}
                  </button>
                  <button
                    className="btn btn-ghost btn-icon"
                    title="定位到此 Token"
                    onClick={() => onFocusToken(tok.id)}
                  >
                    <Crosshair size={13} />
                  </button>
                  {char && (
                    <>
                      <button
                        className="btn btn-primary btn-icon"
                        title="加入战斗并自动投先攻"
                        onClick={() => onAddCharacterToCombat(char)}
                      >
                        <Swords size={12} />
                      </button>
                      <button
                        className={`btn btn-icon ${isDamageOpen ? "btn-primary" : ""}`}
                        title="快速受击/护甲削减"
                        onClick={() =>
                          setOpenDamageTokenId(isDamageOpen ? null : tok.id)
                        }
                      >
                        <Flame size={12} />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Binding Selector */}
              <div className="row">
                <Link2 size={13} style={{ color: "var(--cyan)", flexShrink: 0 }} />
                <select
                  className="select"
                  value={linkedCharId}
                  onChange={(e) =>
                    onLinkToken(tok.id, e.target.value ? e.target.value : null)
                  }
                >
                  <option value="">-- 未绑定 RED 角色卡 --</option>
                  {characters.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.handle} ({ROLE_INFO[c.role].zh} · REF {c.stats.REF})
                    </option>
                  ))}
                </select>
              </div>

              {/* Token Light Mode (Normal / Soft), Radius & Fog Selector */}
              {tokenLights?.[tok.id]?.enabled && (
                <div
                  className="row-between wrap"
                  style={{
                    fontSize: 11,
                    padding: "5px 7px",
                    borderRadius: 6,
                    background: "rgba(0, 229, 255, 0.08)",
                    border: "1px solid rgba(0, 229, 255, 0.28)",
                    gap: 6,
                  }}
                >
                  <div className="row" style={{ gap: 4 }}>
                    <Sun size={12} style={{ color: "var(--cyan)" }} />
                    <select
                      className="select"
                      style={{ width: 74, padding: "2px 4px", fontSize: 11 }}
                      value={tokenLights[tok.id].mode || "normal"}
                      onChange={(e) =>
                        onUpdateTokenLight(tok.id, {
                          ...tokenLights[tok.id],
                          mode: e.target.value as LightMode,
                        })
                      }
                    >
                      <option value="normal">正常光</option>
                      <option value="soft">柔光</option>
                    </select>
                    <select
                      className="select"
                      style={{ width: 64, padding: "2px 4px", fontSize: 11 }}
                      value={tokenLights[tok.id].radiusMeters}
                      onChange={(e) =>
                        onUpdateTokenLight(tok.id, {
                          ...tokenLights[tok.id],
                          radiusMeters: parseInt(e.target.value, 10) || 12,
                        })
                      }
                    >
                      <option value={6}>6m</option>
                      <option value={12}>12m</option>
                      <option value={20}>20m</option>
                      <option value={30}>30m</option>
                    </select>
                  </div>
                  <label className="row" style={{ cursor: "pointer", gap: 4 }}>
                    <input
                      type="checkbox"
                      checked={tokenLights[tok.id].revealFog}
                      onChange={(e) =>
                        onUpdateTokenLight(tok.id, {
                          ...tokenLights[tok.id],
                          revealFog: e.target.checked,
                        })
                      }
                    />
                    <span>照亮迷雾</span>
                  </label>
                </div>
              )}

              {/* Token Tactical Aura Selector */}
              {tokenAuras?.[tok.id]?.enabled && (
                <div
                  className="row-between wrap"
                  style={{
                    fontSize: 11,
                    padding: "5px 7px",
                    borderRadius: 6,
                    background: "rgba(46, 229, 157, 0.08)",
                    border: "1px solid rgba(46, 229, 157, 0.3)",
                    gap: 6,
                  }}
                >
                  <div className="row" style={{ gap: 4 }}>
                    <CircleDot size={12} style={{ color: "var(--green)" }} />
                    <span>战术光环:</span>
                    <select
                      className="select"
                      style={{ width: 92, padding: "2px 4px", fontSize: 11 }}
                      value={tokenAuras[tok.id].radiusMeters}
                      onChange={(e) =>
                        onUpdateTokenAura(tok.id, {
                          ...tokenAuras[tok.id],
                          radiusMeters: parseInt(e.target.value, 10) || 6,
                        })
                      }
                    >
                      <option value={6}>6m (NET)</option>
                      <option value={10}>10m</option>
                      <option value={12}>12m</option>
                      <option value={20}>20m (无线)</option>
                      <option value={30}>30m</option>
                    </select>
                  </div>
                  <input
                    type="color"
                    value={tokenAuras[tok.id].color}
                    onChange={(e) =>
                      onUpdateTokenAura(tok.id, {
                        ...tokenAuras[tok.id],
                        color: e.target.value,
                      })
                    }
                    style={{ width: 26, height: 22, border: "none", background: "transparent", cursor: "pointer" }}
                    title="自定义光环颜色"
                  />
                </div>
              )}

              {/* Bound Status Preview */}
              {char && (
                <>
                  <div className="hp-track">
                    <div
                      className={`hp-fill ${wound}`}
                      style={{
                        width: `${Math.max(
                          0,
                          Math.min(100, (char.currentHp / Math.max(1, maxHp)) * 100)
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="row-between" style={{ fontSize: 11 }}>
                    <span style={{ color: "var(--text-muted)" }}>
                      HP <strong style={{ color: "#fff" }}>{char.currentHp}</strong>/{maxHp}
                      {wound === "seriously_wounded" && (
                        <span style={{ color: "var(--amber)", marginLeft: 5 }}>
                          [重伤 -2]
                        </span>
                      )}
                      {wound === "mortally_wounded" && (
                        <span style={{ color: "var(--red-bright)", marginLeft: 5 }}>
                          [濒死]
                        </span>
                      )}
                    </span>
                    <span className="badge badge-cyan">
                      <Shield size={10} /> 头 {char.armor.headSp}/{char.armor.headMaxSp} · 躯{" "}
                      {char.armor.bodySp}/{char.armor.bodyMaxSp}
                    </span>
                  </div>

                  {isDamageOpen && (
                    <DamagePopover
                      currentHp={char.currentHp}
                      maxHp={maxHp}
                      headSp={char.armor.headSp}
                      headMaxSp={char.armor.headMaxSp}
                      bodySp={char.armor.bodySp}
                      bodyMaxSp={char.armor.bodyMaxSp}
                      onApplyDamage={(raw, loc, ap) =>
                        onApplyDamageToCharacter(char.id, raw, loc, ap)
                      }
                      onHeal={(amt) =>
                        onUpsertCharacter({
                          ...char,
                          currentHp: Math.min(maxHp, char.currentHp + amt),
                        })
                      }
                      onRepairArmor={() =>
                        onUpsertCharacter({
                          ...char,
                          armor: {
                            ...char.armor,
                            headSp: char.armor.headMaxSp,
                            bodySp: char.armor.bodyMaxSp,
                          },
                        })
                      }
                      onClose={() => setOpenDamageTokenId(null)}
                    />
                  )}
                </>
              )}
            </div>
          );
        })
      )}
    </div>
  );
};
