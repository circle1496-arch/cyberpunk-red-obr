import React from "react";
import { Sun, X } from "lucide-react";
import { useRedSuite } from "../hooks/useRedSuite";
import { DamagePopover } from "./DamagePopover";
import { calcMaxHp } from "../utils/redRules";
import { TOKEN_STATUS_LIST, TOKEN_STATUS_META } from "../utils/redDice";
import { closeQuickTokenPopover } from "../services/obrBridge";

interface QuickTokenPopoverProps {
  mode: "quick-damage" | "quick-status";
  tokenId: string;
}

export const QuickTokenPopover: React.FC<QuickTokenPopoverProps> = ({
  mode,
  tokenId,
}) => {
  const suite = useRedSuite();

  if (!suite.ready) {
    return (
      <div style={{ padding: 12, color: "var(--text-muted)", fontSize: 12 }}>
        加载中...
      </div>
    );
  }

  const linkedCharId = suite.data.tokenLinks[tokenId];
  const char = linkedCharId
    ? suite.data.characters.find((c) => c.id === linkedCharId)
    : undefined;
  const comb = suite.data.combat.combatants.find((c) => c.tokenId === tokenId);
  const tokenInfo = suite.sceneTokens.find((t) => t.id === tokenId);
  const title = char?.handle || comb?.name || tokenInfo?.name || "地图 Token";

  if (mode === "quick-damage") {
    const maxHp = char
      ? calcMaxHp(char.stats.BODY, char.stats.WILL, char.maxHpOverride)
      : comb?.maxHp ?? 35;
    const currentHp = char ? char.currentHp : comb?.currentHp ?? maxHp;
    const headSp = char ? char.armor.headSp : comb?.headSp ?? 11;
    const headMaxSp = char ? char.armor.headMaxSp : comb?.headMaxSp ?? 11;
    const bodySp = char ? char.armor.bodySp : comb?.bodySp ?? 11;
    const bodyMaxSp = char ? char.armor.bodyMaxSp : comb?.bodyMaxSp ?? 11;

    return (
      <div style={{ padding: 8, display: "flex", flexDirection: "column", gap: 6 }}>
        <div className="row-between">
          <strong style={{ fontSize: 12, color: "#fff" }}>{title}</strong>
          <span style={{ fontSize: 11, color: "var(--cyan)", fontFamily: "var(--font-mono)" }}>
            HP {currentHp}/{maxHp}
          </span>
        </div>

        <DamagePopover
          currentHp={currentHp}
          maxHp={maxHp}
          headSp={headSp}
          headMaxSp={headMaxSp}
          bodySp={bodySp}
          bodyMaxSp={bodyMaxSp}
          onApplyDamage={async (raw, loc, ap) => {
            if (char) {
              await suite.applyDamageToCharacter(char.id, raw, loc, ap);
            } else if (comb) {
              await suite.applyDamageToCombatant(comb.id, raw, loc, ap);
            }
          }}
          onHeal={async (amt) => {
            if (char) {
              await suite.upsertCharacter({
                ...char,
                currentHp: Math.min(maxHp, char.currentHp + amt),
              });
            } else if (comb) {
              await suite.updateCombatant(comb.id, {
                currentHp: Math.min(maxHp, comb.currentHp + amt),
              });
            }
          }}
          onRepairArmor={async () => {
            if (char) {
              await suite.upsertCharacter({
                ...char,
                armor: {
                  ...char.armor,
                  headSp: char.armor.headMaxSp,
                  bodySp: char.armor.bodyMaxSp,
                },
              });
            } else if (comb) {
              await suite.updateCombatant(comb.id, {
                headSp: comb.headMaxSp,
                bodySp: comb.bodyMaxSp,
              });
            }
          }}
          onClose={closeQuickTokenPopover}
        />

        {!char && !comb && (
          <div style={{ fontSize: 10, color: "var(--amber)" }}>
            提示：此 Token 尚未绑定角色卡也未加入战斗，请先绑定角色卡或右键加入 RED 战斗。
          </div>
        )}
      </div>
    );
  }

  // Quick Status + Light toggle
  const activeStatuses = suite.data.tokenStatuses?.[tokenId] || [];
  const light = suite.data.tokenLights?.[tokenId];

  return (
    <div style={{ padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="row-between">
        <strong style={{ fontSize: 12, color: "#fff" }}>{title} · 状态标记</strong>
        <button className="btn btn-ghost btn-icon" onClick={closeQuickTokenPopover}>
          <X size={13} />
        </button>
      </div>

      <div className="grid-2" style={{ gap: 6 }}>
        {TOKEN_STATUS_LIST.map((st) => {
          const active = activeStatuses.includes(st);
          const meta = TOKEN_STATUS_META[st];
          return (
            <button
              key={st}
              className={`btn btn-sm ${active ? "btn-primary" : ""}`}
              style={{
                justifyContent: "flex-start",
                borderColor: active ? meta.color : undefined,
              }}
              onClick={() => suite.toggleTokenStatus(tokenId, st)}
            >
              {meta.short}
            </button>
          );
        })}
      </div>

      <div
        className="row-between"
        style={{
          paddingTop: 6,
          borderTop: "1px solid var(--border)",
        }}
      >
        <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
          <Sun size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />
          光源 (
          {light?.enabled
            ? `${light.mode === "soft" ? "柔光" : "正常光"} ${light.radiusMeters}m`
            : "关"}
          )
        </span>
        <button
          className={`btn btn-sm ${light?.enabled ? "btn-cyan" : ""}`}
          onClick={() => {
            if (!light?.enabled) {
              suite.updateTokenLight(tokenId, {
                enabled: true,
                mode: "normal",
                radiusMeters: 12,
                color: "#00E5FF",
                revealFog: true,
              });
            } else if (light.mode === "normal") {
              suite.updateTokenLight(tokenId, { ...light, mode: "soft" });
            } else {
              suite.updateTokenLight(tokenId, null);
            }
          }}
        >
          {!light?.enabled ? "开正常光" : light.mode === "normal" ? "切柔光" : "关闭"}
        </button>
      </div>
    </div>
  );
};
