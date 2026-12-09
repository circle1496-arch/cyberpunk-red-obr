import React from "react";
import { X } from "lucide-react";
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

  if (suite.playerRole !== "GM") return <div className="card">此操作仅限 GM。</div>;

  const linkedCharId = suite.data.tokenLinks[tokenId];
  const char = linkedCharId
    ? suite.data.characters.find((c) => c.id === linkedCharId)
    : undefined;
  const comb = suite.data.combat.combatants.find((c) => c.tokenId === tokenId);
  const tokenInfo = suite.sceneTokens.find((t) => t.id === tokenId);
  const title = char?.handle || comb?.name || tokenInfo?.name || "地图 Token";

  if (mode === "quick-damage") {
    const useIndependentCombatant = Boolean(comb && (comb.isNpc || !char));
    const maxHp = useIndependentCombatant
      ? comb!.maxHp
      : char
      ? calcMaxHp(char.stats.BODY, char.stats.WILL, char.maxHpOverride)
      : 35;
    const currentHp = useIndependentCombatant
      ? comb!.currentHp
      : char
      ? char.currentHp
      : maxHp;
    const headSp = useIndependentCombatant ? comb!.headSp : char ? char.armor.headSp : 11;
    const headMaxSp = useIndependentCombatant
      ? comb!.headMaxSp
      : char
      ? char.armor.headMaxSp
      : 11;
    const bodySp = useIndependentCombatant ? comb!.bodySp : char ? char.armor.bodySp : 11;
    const bodyMaxSp = useIndependentCombatant
      ? comb!.bodyMaxSp
      : char
      ? char.armor.bodyMaxSp
      : 11;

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
            if (useIndependentCombatant && comb) {
              await suite.applyDamageToCombatant(comb.id, raw, loc, ap);
            } else if (char) {
              await suite.applyDamageToCharacter(char.id, raw, loc, ap);
            }
          }}
          onHeal={async (amt) => {
            if (useIndependentCombatant && comb) {
              await suite.updateCombatant(comb.id, {
                currentHp: Math.min(maxHp, comb.currentHp + amt),
              });
            } else if (char) {
              await suite.upsertCharacter({
                ...char,
                currentHp: Math.min(maxHp, char.currentHp + amt),
              });
            }
          }}
          onRepairArmor={async () => {
            if (useIndependentCombatant && comb) {
              await suite.updateCombatant(comb.id, {
                headSp: comb.headMaxSp,
                bodySp: comb.bodyMaxSp,
              });
            } else if (char) {
              await suite.upsertCharacter({
                ...char,
                armor: {
                  ...char.armor,
                  headSp: char.armor.headMaxSp,
                  bodySp: char.armor.bodyMaxSp,
                },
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

  // Quick Status toggle
  const activeStatuses = suite.data.tokenStatuses?.[tokenId] || [];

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
    </div>
  );
};
