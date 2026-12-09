import React, { useState } from "react";
import { Shield, Heart, Flame, RotateCcw } from "lucide-react";
import { DamageLocation } from "../types/red";

interface DamagePopoverProps {
  currentHp: number;
  maxHp: number;
  headSp: number;
  headMaxSp: number;
  bodySp: number;
  bodyMaxSp: number;
  onApplyDamage: (rawDamage: number, location: DamageLocation, armorPiercing: boolean) => void;
  onHeal: (amount: number) => void;
  onRepairArmor: () => void;
  onClose?: () => void;
}

export const DamagePopover: React.FC<DamagePopoverProps> = ({
  currentHp,
  maxHp,
  headSp,
  headMaxSp,
  bodySp,
  bodyMaxSp,
  onApplyDamage,
  onHeal,
  onRepairArmor,
  onClose,
}) => {
  const [amount, setAmount] = useState<string>("14");
  const [location, setLocation] = useState<DamageLocation>("body");
  const [ap, setAp] = useState<boolean>(false);

  const parsed = Math.max(0, parseInt(amount || "0", 10) || 0);

  return (
    <div className="damage-box">
      <div className="row-between">
        <span style={{ fontSize: 11, fontWeight: 700, color: "var(--red-bright)" }}>
          <Flame size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />
          RED 受击 / 护甲削减结算
        </span>
        {onClose && (
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            收起
          </button>
        )}
      </div>

      <div className="row" style={{ gap: 6 }}>
        <input
          type="number"
          min={0}
          className="input input-num"
          style={{ width: 68 }}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="伤害"
        />
        <select
          className="select"
          value={location}
          onChange={(e) => setLocation(e.target.value as DamageLocation)}
        >
          <option value="body">躯干 (SP {bodySp})</option>
          <option value="head">头部 ×2 (SP {headSp})</option>
          <option value="bypass">无视护甲直伤</option>
        </select>
      </div>

      <div className="row-between wrap">
        <label
          className="row"
          style={{ fontSize: 11, color: "var(--text-muted)", cursor: "pointer" }}
        >
          <input
            type="checkbox"
            checked={ap}
            onChange={(e) => setAp(e.target.checked)}
          />
          穿甲弹 (AP: SP -2)
        </label>

        <div className="row">
          <button
            className="btn btn-primary btn-sm"
            disabled={parsed <= 0}
            onClick={() => onApplyDamage(parsed, location, ap)}
          >
            结算伤害
          </button>
          <button
            className="btn btn-cyan btn-sm"
            disabled={parsed <= 0 || currentHp >= maxHp}
            onClick={() => onHeal(parsed)}
            title="回复生命值"
          >
            <Heart size={11} /> 治疗
          </button>
          <button
            className="btn btn-sm"
            disabled={headSp >= headMaxSp && bodySp >= bodyMaxSp}
            onClick={onRepairArmor}
            title="恢复头/躯干护甲至满 SP"
          >
            <RotateCcw size={11} /> 修甲
          </button>
        </div>
      </div>

      <div style={{ fontSize: 10, color: "var(--text-dim)" }}>
        <Shield size={10} style={{ verticalAlign: "-1px", marginRight: 3 }} />
        规则：伤害 &gt; SP 时穿透造成 (伤害-SP) 伤害（爆头×2），且该部位 SP -1（穿甲 -2）。
      </div>
    </div>
  );
};
