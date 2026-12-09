import React, { useEffect, useRef, useState } from "react";
import {
  Plus,
  Upload,
  Download,
  Swords,
  Edit3,
  Trash2,
  ArrowLeft,
  Save,
  Copy,
  Shield,
  Flame,
  UserPlus,
  FileJson,
  Dices,
} from "lucide-react";
import {
  DamageLocation,
  DiceRollRecord,
  RedCharacter,
  RedRoleId,
  RedSkill,
} from "../types/red";
import { rollRedCheck, rollRedDamage } from "../utils/redDice";
import {
  calcCurrentEmp,
  calcDeathSave,
  calcMaxHp,
  calcMaxHumanity,
  calcSeriouslyWounded,
  createBlankCharacter,
  getWoundState,
  parseImportedCharactersJson,
  ROLE_INFO,
  STAT_KEYS,
  STAT_LABELS,
  uid,
} from "../utils/redRules";
import { ARMOR_PRESETS } from "../data/presets";
import { createCatalogWeapon, WEAPON_CATALOG } from "../data/redEquipment";
import { DamagePopover } from "./DamagePopover";

interface CharacterPanelProps {
  characters: RedCharacter[];
  isGm?: boolean;
  viewerId?: string;
  assignablePlayers?: Array<{ id: string; name: string }>;
  tokenLinks: Record<string, string>;
  initialCharId?: string | null;
  onUpsert: (char: RedCharacter) => Promise<void | string>;
  onDelete: (charId: string) => Promise<void>;
  onImport: (chars: RedCharacter[]) => Promise<void>;
  onAddToCombat: (char: RedCharacter) => Promise<void>;
  onAddAllToCombat: (chars: RedCharacter[]) => Promise<void>;
  onApplyDamage: (
    charId: string,
    rawDamage: number,
    location: DamageLocation,
    ap: boolean
  ) => Promise<any>;
  onRecordRoll: (record: DiceRollRecord) => Promise<void>;
  onLog: (msg: string) => void;
}

export const CharacterPanel: React.FC<CharacterPanelProps> = ({
  characters,
  isGm = true,
  viewerId,
  assignablePlayers = [],
  tokenLinks,
  initialCharId,
  onUpsert,
  onDelete,
  onImport,
  onAddToCombat,
  onAddAllToCombat,
  onApplyDamage,
  onRecordRoll,
  onLog,
}) => {
  const [editing, setEditing] = useState<RedCharacter | null>(null);
  const [didInitChar, setDidInitChar] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);
  const latest = characters.find((character) => character.id === editing?.id);
  const canEdit = isGm || Boolean(viewerId && latest?.editorPlayerId === viewerId);

  useEffect(() => {
    if (!isGm && editing && !latest) setEditing(null);
    else if (!canEdit && latest && editing !== latest) setEditing(latest);
  }, [canEdit, editing, isGm, latest]);

  useEffect(() => {
    if (initialCharId && !didInitChar && characters.length > 0) {
      const found = characters.find((c) => c.id === initialCharId);
      if (found) setEditing(found);
      setDidInitChar(true);
    }
  }, [initialCharId, didInitChar, characters]);
  const [filter, setFilter] = useState<"all" | "pc" | "npc">("all");
  const [search, setSearch] = useState("");
  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState("");
  const [showDamageBox, setShowDamageBox] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const downloadJson = (data: unknown, filename: string) => {
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const text = String(reader.result || "");
      const res = parseImportedCharactersJson(text);
      if (res.error) {
        setImportError(res.error);
        setShowImportModal(true);
        setImportText(text);
      } else {
        await onImport(res.characters);
        setShowImportModal(false);
        setImportError("");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handlePasteImport = async () => {
    const res = parseImportedCharactersJson(importText);
    if (res.error) {
      setImportError(res.error);
      return;
    }
    await onImport(res.characters);
    setImportText("");
    setImportError("");
    setShowImportModal(false);
  };

  // --- EDITOR VIEW ---
  if (editing) {
    const maxHp = calcMaxHp(
      editing.stats.BODY,
      editing.stats.WILL,
      editing.maxHpOverride
    );
    const swThreshold = calcSeriouslyWounded(maxHp);
    const woundState = getWoundState(editing.currentHp, maxHp);
    const deathSave = calcDeathSave(editing.stats.BODY);
    const maxHum = calcMaxHumanity(editing.stats.EMP);
    const curEmp = calcCurrentEmp(editing.currentHumanity);

    const updateStat = (key: keyof RedCharacter["stats"], val: number) => {
      const clamped = Math.max(0, Math.min(20, val));
      const nextStats = { ...editing.stats, [key]: clamped };
      const prevMaxHp = calcMaxHp(
        editing.stats.BODY,
        editing.stats.WILL,
        editing.maxHpOverride
      );
      const nextMaxHp = calcMaxHp(
        nextStats.BODY,
        nextStats.WILL,
        editing.maxHpOverride
      );
      const nextHp =
        editing.currentHp === prevMaxHp
          ? nextMaxHp
          : Math.min(editing.currentHp, nextMaxHp);
      setEditing({
        ...editing,
        stats: nextStats,
        currentHp: nextHp,
        currentLuck:
          key === "LUCK"
            ? Math.min(editing.currentLuck, clamped)
            : editing.currentLuck,
        currentHumanity:
          key === "EMP"
            ? Math.min(editing.currentHumanity, calcMaxHumanity(clamped))
            : editing.currentHumanity,
      });
    };

    const handleSave = async () => {
      if (!canEdit || saving) return;
      setSaving(true);
      setSaveError("");
      try {
        const warning = await onUpsert(editing);
        onLog(warning || `已保存角色卡：${editing.handle}`);
        setEditing(null);
        setShowDamageBox(false);
      } catch (error) {
        setSaveError(error instanceof Error ? error.message : "保存失败。");
      } finally {
        setSaving(false);
      }
    };

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {/* Top bar */}
        <div className="row-between">
          <button
            className="btn btn-sm"
            onClick={() => {
              setEditing(null);
              setShowDamageBox(false);
              setSaveError("");
            }}
          >
            <ArrowLeft size={13} /> 返回列表
          </button>
          <div className="row">
            <button
              className="btn btn-sm"
              onClick={() =>
                downloadJson(editing, `${editing.handle || "red-character"}.red.json`)
              }
              title="导出此角色卡 JSON"
            >
              <Download size={12} /> 导出
            </button>
            {canEdit ? <button className="btn btn-primary btn-sm" disabled={saving} onClick={handleSave}>
              <Save size={12} /> {saving ? "正在保存…" : "保存角色卡"}
            </button> : <span className="badge badge-muted">只读</span>}
          </div>
        </div>
        {saveError && <div role="alert" className="card">{saveError}</div>}

        <fieldset className="reference-stack character-fields" disabled={!canEdit || saving}>
        {/* Basic Info */}
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="card-title">基础档案 · HANDLE & ROLE</div>
          <div className="grid-2">
            <div>
              <label className="field-label">角色绰号 (Handle)</label>
              <input
                className="input"
                value={editing.handle}
                onChange={(e) => setEditing({ ...editing, handle: e.target.value })}
              />
            </div>
            <div>
              <label className="field-label">玩家名 / 阵营</label>
              <input
                className="input"
                value={editing.playerName || ""}
                onChange={(e) =>
                  setEditing({ ...editing, playerName: e.target.value })
                }
                placeholder="玩家名或帮派"
              />
            </div>
          </div>

          <div className="grid-3">
            <div>
              <label className="field-label">职业 (Role)</label>
              <select
                className="select"
                value={editing.role}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    role: e.target.value as RedRoleId,
                    isNpc: e.target.value === "Mook" ? true : editing.isNpc,
                  })
                }
              >
                {(Object.keys(ROLE_INFO) as RedRoleId[]).filter((r) => isGm || r !== "Mook").map((r) => (
                  <option key={r} value={r}>
                    {ROLE_INFO[r].zh} ({r})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">
                职业等级 ({ROLE_INFO[editing.role].abilityZh})
              </label>
              <input
                type="number"
                min={0}
                max={10}
                className="input input-num"
                value={editing.roleRank}
                onChange={(e) =>
                  setEditing({
                    ...editing,
                    roleRank: Math.max(0, parseInt(e.target.value || "0", 10) || 0),
                  })
                }
              />
            </div>
            {isGm && <div>
              <label className="field-label">类型</label>
              <select
                className="select"
                value={editing.isNpc ? "npc" : "pc"}
                onChange={(e) =>
                  setEditing({ ...editing, isNpc: e.target.value === "npc" })
                }
              >
                <option value="pc">PC 玩家角色</option>
                <option value="npc">NPC / 杂兵</option>
              </select>
            </div>}
          </div>
          {isGm && (
            <div className="row wrap">
              <label className="row">
                <input type="checkbox" checked={Boolean(editing.isEnemy)}
                  onChange={(event) => setEditing({ ...editing, isEnemy: event.target.checked })} />
                敌人
              </label>
              {!editing.isNpc && !editing.isEnemy && editing.role !== "Mook" && (
                <label>
                  <span className="field-label">可编辑的玩家</span>
                  <select className="select" value={editing.editorPlayerId || ""}
                    onChange={(event) => setEditing({ ...editing, editorPlayerId: event.target.value || undefined })}>
                    <option value="">无（玩家只读）</option>
                    {editing.editorPlayerId && !assignablePlayers.some(({ id }) => id === editing.editorPlayerId) &&
                      <option value={editing.editorPlayerId}>已指派玩家（离线）</option>}
                    {assignablePlayers.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
                  </select>
                </label>
              )}
            </div>
          )}
        </div>

        {/* 10 STATs */}
        <div className="card">
          <div className="card-title">
            <span>十项核心属性 · STATS</span>
            <span style={{ fontSize: 10, color: "var(--red-bright)" }}>
              先攻 = 1d10 + REF({editing.stats.REF})
            </span>
          </div>
          <div className="stat-grid">
            {STAT_KEYS.map((key) => (
              <div
                key={key}
                className={`stat-cell ${key === "REF" ? "highlight-ref" : ""}`}
              >
                <span className="stat-label">
                  {STAT_LABELS[key].zh} {key}
                </span>
                <input
                  type="number"
                  min={0}
                  max={20}
                  className="input input-num"
                  style={{ width: "100%", fontSize: 13, fontWeight: 700 }}
                  value={editing.stats[key]}
                  onChange={(e) =>
                    updateStat(key, parseInt(e.target.value || "0", 10) || 0)
                  }
                />
              </div>
            ))}
          </div>
        </div>

        {/* Derived Combat Stats + HP/Humanity */}
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="card-title">
            <span>生命 / 重伤 / 人性 · VITALS</span>
            <button
              className="btn btn-sm btn-primary"
              onClick={() => setShowDamageBox((v) => !v)}
              disabled={!isGm}
            >
              <Flame size={11} /> 受击结算
            </button>
          </div>

          <div className="derived-grid">
            <div className="derived-box">
              <div className="derived-label">生命 HP</div>
              <div className="row" style={{ justifyContent: "center", marginTop: 2 }}>
                <input
                  type="number"
                  min={0}
                  max={maxHp}
                  className="input input-num"
                  style={{ width: 42 }}
                  value={editing.currentHp}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      currentHp: Math.max(
                        0,
                        Math.min(maxHp, parseInt(e.target.value || "0", 10) || 0)
                      ),
                    })
                  }
                />
                <span style={{ color: "var(--text-muted)", fontSize: 11 }}>
                  /{maxHp}
                </span>
              </div>
            </div>

            <div className="derived-box">
              <div className="derived-label">重伤阈值</div>
              <div
                className="derived-value"
                style={{
                  color:
                    woundState === "mortally_wounded"
                      ? "var(--red-bright)"
                      : woundState === "seriously_wounded"
                      ? "var(--amber)"
                      : "var(--green)",
                }}
              >
                &lt;{swThreshold}
              </div>
            </div>

            <div className="derived-box">
              <div className="derived-label">死亡豁免</div>
              <div className="derived-value">{deathSave}</div>
            </div>

            <div className="derived-box">
              <div className="derived-label">人性 (EMP {curEmp})</div>
              <div className="row" style={{ justifyContent: "center", marginTop: 2 }}>
                <input
                  type="number"
                  min={0}
                  max={maxHum}
                  className="input input-num"
                  style={{ width: 40 }}
                  value={editing.currentHumanity}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      currentHumanity: Math.max(
                        0,
                        Math.min(maxHum, parseInt(e.target.value || "0", 10) || 0)
                      ),
                    })
                  }
                />
                <span style={{ color: "var(--text-muted)", fontSize: 10 }}>
                  /{maxHum}
                </span>
              </div>
            </div>
          </div>

          <div className="hp-track">
            <div
              className={`hp-fill ${woundState}`}
              style={{
                width: `${Math.max(0, Math.min(100, (editing.currentHp / Math.max(1, maxHp)) * 100))}%`,
              }}
            />
          </div>

          <div className="row-between">
            <div className="row">
              {woundState === "healthy" && (
                <span className="badge badge-cyan">状态正常</span>
              )}
              {woundState === "seriously_wounded" && (
                <span className="badge badge-amber">重伤：所有行动 -2</span>
              )}
              {woundState === "mortally_wounded" && (
                <span className="badge badge-red">濒死：-4 且每回合死亡豁免</span>
              )}
            </div>
            <div className="row" style={{ fontSize: 11, color: "var(--text-muted)" }}>
              <span>自定义最大HP:</span>
              <input
                type="number"
                min={0}
                className="input input-num"
                style={{ width: 52 }}
                placeholder="自动"
                value={editing.maxHpOverride ?? ""}
                onChange={(e) => {
                  const v = parseInt(e.target.value, 10);
                  setEditing({
                    ...editing,
                    maxHpOverride: Number.isFinite(v) && v > 0 ? v : undefined,
                  });
                }}
              />
            </div>
          </div>

          {isGm && showDamageBox && (
            <DamagePopover
              currentHp={editing.currentHp}
              maxHp={maxHp}
              headSp={editing.armor.headSp}
              headMaxSp={editing.armor.headMaxSp}
              bodySp={editing.armor.bodySp}
              bodyMaxSp={editing.armor.bodyMaxSp}
              onApplyDamage={async (raw, loc, ap) => {
                // Save current draft first so calculation matches
                await onUpsert(editing);
                const res = await onApplyDamage(editing.id, raw, loc, ap);
                if (res) {
                  setEditing((prev) =>
                    prev
                      ? {
                          ...prev,
                          currentHp: res.newHp,
                          armor: {
                            ...prev.armor,
                            headSp: loc === "head" ? res.spAfter : prev.armor.headSp,
                            bodySp: loc === "body" ? res.spAfter : prev.armor.bodySp,
                          },
                        }
                      : null
                  );
                }
              }}
              onHeal={(amt) =>
                setEditing({
                  ...editing,
                  currentHp: Math.min(maxHp, editing.currentHp + amt),
                })
              }
              onRepairArmor={() =>
                setEditing({
                  ...editing,
                  armor: {
                    ...editing.armor,
                    headSp: editing.armor.headMaxSp,
                    bodySp: editing.armor.bodyMaxSp,
                  },
                })
              }
              onClose={() => setShowDamageBox(false)}
            />
          )}
        </div>

        {/* Armor SP */}
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="card-title">
            <span>
              <Shield size={12} style={{ verticalAlign: "-2px", marginRight: 4 }} />
              护甲 · ARMOR SP
            </span>
            <select
              className="select"
              style={{ width: 155, padding: "2px 6px", fontSize: 11 }}
              value=""
              onChange={(e) => {
                const preset = ARMOR_PRESETS.find((p) => p.name === e.target.value);
                if (!preset) return;
                setEditing({
                  ...editing,
                  armor: {
                    ...editing.armor,
                    headName: preset.name,
                    headSp: preset.sp,
                    headMaxSp: preset.sp,
                    bodyName: preset.name,
                    bodySp: preset.sp,
                    bodyMaxSp: preset.sp,
                  },
                });
              }}
            >
              <option value="">快速套用官方护甲...</option>
              {ARMOR_PRESETS.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.name} (SP {p.sp})
                </option>
              ))}
            </select>
          </div>

          <div className="grid-2">
            <div>
              <label className="field-label">头部护甲 (当前 / 上限 SP)</label>
              <div className="row">
                <input
                  type="number"
                  min={0}
                  max={30}
                  className="input input-num"
                  value={editing.armor.headSp}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      armor: {
                        ...editing.armor,
                        headSp: Math.max(0, parseInt(e.target.value || "0", 10) || 0),
                      },
                    })
                  }
                />
                <span style={{ color: "var(--text-muted)" }}>/</span>
                <input
                  type="number"
                  min={0}
                  max={30}
                  className="input input-num"
                  value={editing.armor.headMaxSp}
                  onChange={(e) => {
                    const m = Math.max(0, parseInt(e.target.value || "0", 10) || 0);
                    setEditing({
                      ...editing,
                      armor: {
                        ...editing.armor,
                        headMaxSp: m,
                        headSp: Math.min(editing.armor.headSp, m),
                      },
                    });
                  }}
                />
              </div>
            </div>

            <div>
              <label className="field-label">躯干护甲 (当前 / 上限 SP)</label>
              <div className="row">
                <input
                  type="number"
                  min={0}
                  max={30}
                  className="input input-num"
                  value={editing.armor.bodySp}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      armor: {
                        ...editing.armor,
                        bodySp: Math.max(0, parseInt(e.target.value || "0", 10) || 0),
                      },
                    })
                  }
                />
                <span style={{ color: "var(--text-muted)" }}>/</span>
                <input
                  type="number"
                  min={0}
                  max={30}
                  className="input input-num"
                  value={editing.armor.bodyMaxSp}
                  onChange={(e) => {
                    const m = Math.max(0, parseInt(e.target.value || "0", 10) || 0);
                    setEditing({
                      ...editing,
                      armor: {
                        ...editing.armor,
                        bodyMaxSp: m,
                        bodySp: Math.min(editing.armor.bodySp, m),
                      },
                    });
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Weapons */}
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="card-title">
            <span>武器装备 · WEAPONS</span>
            <select
              className="select"
              style={{ width: 155, padding: "2px 6px", fontSize: 11 }}
              value=""
              aria-label="从图鉴选择武器"
              onChange={(e) => {
                const entry = WEAPON_CATALOG.find((weapon) => weapon.id === e.target.value);
                if (entry) setEditing({ ...editing, weapons: [...editing.weapons, createCatalogWeapon(entry)] });
              }}
            >
              <option value="">从图鉴选择武器...</option>
              {WEAPON_CATALOG.map((weapon) => (
                <option key={weapon.id} value={weapon.id}>{weapon.name} · {weapon.damage}</option>
              ))}
            </select>
            <button
              className="btn btn-sm"
              onClick={() =>
                setEditing({
                  ...editing,
                  weapons: [
                    ...editing.weapons,
                    {
                      id: uid("wpn"),
                      name: "新武器",
                      skill: "手枪",
                      damage: "3d6",
                      rof: 2,
                      ammo: 8,
                      maxAmmo: 8,
                    },
                  ],
                })
              }
            >
              <Plus size={11} /> 自定义武器
            </button>
          </div>

          {editing.weapons.map((w, idx) => (
            <div
              key={w.id}
              className="row"
              style={{
                background: "var(--bg-input)",
                padding: 6,
                borderRadius: 6,
                border: "1px solid var(--border)",
              }}
            >
              <input
                className="input"
                style={{ flex: 2 }}
                value={w.name}
                placeholder="武器名"
                onChange={(e) => {
                  const next = [...editing.weapons];
                  next[idx] = { ...w, name: e.target.value };
                  setEditing({ ...editing, weapons: next });
                }}
              />
              <input
                className="input input-num"
                style={{ width: 54 }}
                value={w.damage}
                placeholder="3d6"
                onChange={(e) => {
                  const next = [...editing.weapons];
                  next[idx] = { ...w, damage: e.target.value };
                  setEditing({ ...editing, weapons: next });
                }}
              />
              <input
                type="number"
                min={1}
                max={4}
                className="input input-num"
                style={{ width: 38 }}
                title="射速 ROF"
                value={w.rof}
                onChange={(e) => {
                  const next = [...editing.weapons];
                  next[idx] = {
                    ...w,
                    rof: Math.max(1, parseInt(e.target.value || "1", 10) || 1),
                  };
                  setEditing({ ...editing, weapons: next });
                }}
              />
              <button
                className="btn btn-primary btn-icon"
                title={`一键投掷 ${w.name} 伤害 (${w.damage})`}
                onClick={() =>
                  onRecordRoll(
                    rollRedDamage({
                      label: `${w.name} 伤害`,
                      diceExpr: w.damage,
                      rollerName: editing.handle,
                    })
                  )
                }
              >
                <Dices size={12} />
              </button>
              <button
                className="btn btn-ghost btn-icon"
                onClick={() =>
                  setEditing({
                    ...editing,
                    weapons: editing.weapons.filter((x) => x.id !== w.id),
                  })
                }
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>

        {/* Key Skills */}
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="card-title">
            <span>常用技能 · SKILLS</span>
            <button
              className="btn btn-sm"
              onClick={() =>
                setEditing({
                  ...editing,
                  skills: [
                    ...editing.skills,
                    { id: uid("sk"), name: "新技能", stat: "REF", level: 4 },
                  ],
                })
              }
            >
              <Plus size={11} /> 添加
            </button>
          </div>
          {editing.skills.map((s: RedSkill, idx) => {
            const base = editing.stats[s.stat] + s.level;
            return (
              <div key={s.id} className="row">
                <input
                  className="input"
                  style={{ flex: 2 }}
                  value={s.name}
                  onChange={(e) => {
                    const next = [...editing.skills];
                    next[idx] = { ...s, name: e.target.value };
                    setEditing({ ...editing, skills: next });
                  }}
                />
                <select
                  className="select"
                  style={{ width: 68 }}
                  value={s.stat}
                  onChange={(e) => {
                    const next = [...editing.skills];
                    next[idx] = {
                      ...s,
                      stat: e.target.value as keyof RedCharacter["stats"],
                    };
                    setEditing({ ...editing, skills: next });
                  }}
                >
                  {STAT_KEYS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={0}
                  max={10}
                  className="input input-num"
                  style={{ width: 42 }}
                  value={s.level}
                  onChange={(e) => {
                    const next = [...editing.skills];
                    next[idx] = {
                      ...s,
                      level: Math.max(0, parseInt(e.target.value || "0", 10) || 0),
                    };
                    setEditing({ ...editing, skills: next });
                  }}
                />
                <button
                  className="btn btn-cyan btn-sm"
                  style={{ minWidth: 50, padding: "4px 6px", fontFamily: "var(--font-mono)" }}
                  title={`点击一键投掷 1d10 + ${base}${
                    woundState === "seriously_wounded"
                      ? " (重伤-2)"
                      : woundState === "mortally_wounded"
                      ? " (濒死-4)"
                      : ""
                  }`}
                  onClick={() => {
                    const penalty =
                      woundState === "mortally_wounded"
                        ? -4
                        : woundState === "seriously_wounded"
                        ? -2
                        : 0;
                    onRecordRoll(
                      rollRedCheck({
                        label:
                          penalty === 0
                            ? `${s.name} 检定`
                            : `${s.name} 检定 (${penalty === -2 ? "重伤-2" : "濒死-4"})`,
                        modifier: base + penalty,
                        rollerName: editing.handle,
                      })
                    );
                  }}
                >
                  <Dices size={11} /> +{base}
                </button>
                <button
                  className="btn btn-ghost btn-icon"
                  onClick={() =>
                    setEditing({
                      ...editing,
                      skills: editing.skills.filter((x) => x.id !== s.id),
                    })
                  }
                >
                  <Trash2 size={12} />
                </button>
              </div>
            );
          })}
        </div>

        {/* Cyberware & Notes */}
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div className="card-title">义体与备注 · CYBERWARE & NOTES</div>
          <div>
            <label className="field-label">义体（逗号分隔）</label>
            <input
              className="input"
              value={editing.cyberware.join(", ")}
              onChange={(e) =>
                setEditing({
                  ...editing,
                  cyberware: e.target.value
                    .split(/[,，]/)
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
            />
          </div>
          <div>
            <label className="field-label">角色备注</label>
            <textarea
              className="textarea"
              rows={3}
              value={editing.notes}
              onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
            />
          </div>
        </div>
        </fieldset>
      </div>
    );
  }

  // --- LIST VIEW ---
  const filtered = characters.filter((c) => {
    if (filter === "pc" && c.isNpc) return false;
    if (filter === "npc" && !c.isNpc) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        c.handle.toLowerCase().includes(q) ||
        ROLE_INFO[c.role].zh.toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const linkedCounts = Object.values(tokenLinks).reduce<Record<string, number>>(
    (acc, cid) => {
      acc[cid] = (acc[cid] || 0) + 1;
      return acc;
    },
    {}
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {/* Action Toolbar */}
      {isGm && <div className="row wrap">
        <button
          className="btn btn-primary btn-sm"
          onClick={() => setEditing(createBlankCharacter())}
        >
          <UserPlus size={13} /> 新建角色卡
        </button>

        <button
          className="btn btn-cyan btn-sm"
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={12} /> 导入 JSON
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          style={{ display: "none" }}
          onChange={handleFileUpload}
        />

        <button
          className="btn btn-sm"
          onClick={() => {
            setImportError("");
            setShowImportModal((v) => !v);
          }}
        >
          <FileJson size={12} /> 粘贴 JSON
        </button>

        <button
          className="btn btn-sm"
          disabled={filtered.length === 0}
          onClick={() => onAddAllToCombat(filtered)}
          title="将当前筛选出的全部角色一键加入顶部先攻栏"
        >
          <Swords size={12} /> 全部参战
        </button>

        <button
          className="btn btn-sm"
          disabled={characters.length === 0}
          onClick={() =>
            downloadJson(
              { schemaVersion: 1, characters },
              `cyberpunk-red-roster-${new Date().toISOString().slice(0, 10)}.json`
            )
          }
          title="导出全部角色卡为 JSON"
        >
          <Download size={12} /> 全部导出
        </button>
      </div>}

      {/* Paste JSON Import Drawer */}
      {showImportModal && (
        <div className="card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="card-title">
            <span>粘贴 RED 角色卡 JSON</span>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setShowImportModal(false)}
            >
              关闭
            </button>
          </div>
          <textarea
            className="textarea"
            rows={5}
            placeholder='粘贴单个角色对象 {...} 或数组 [...] 或 { "characters": [...] }'
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
          />
          {importError && (
            <div style={{ fontSize: 11, color: "var(--red-bright)" }}>{importError}</div>
          )}
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <button className="btn btn-primary btn-sm" onClick={handlePasteImport}>
              确认导入
            </button>
          </div>
        </div>
      )}

      {/* Search & Filter */}
      <div className="row">
        <input
          className="input"
          placeholder="搜索角色名 / 职业..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="select"
          style={{ width: 92 }}
          value={filter}
          onChange={(e) => setFilter(e.target.value as any)}
        >
          <option value="all">全部</option>
          <option value="pc">仅 PC</option>
          <option value="npc">仅 NPC</option>
        </select>
      </div>

      {/* Character Cards */}
      {filtered.length === 0 ? (
        <div className="empty-state">
          暂无匹配的赛博朋克红角色卡。点击上方「新建角色卡」或「导入 JSON」。
        </div>
      ) : (
        filtered.map((char) => {
          const maxHp = calcMaxHp(
            char.stats.BODY,
            char.stats.WILL,
            char.maxHpOverride
          );
          const wound = getWoundState(char.currentHp, maxHp);
          const linkedNum = linkedCounts[char.id] || 0;

          return (
            <div key={char.id} className="card" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div className="row-between">
                <div className="row" style={{ minWidth: 0 }}>
                  <div className="avatar-thumb">
                    {char.avatarUrl ? (
                      <img
                        src={char.avatarUrl}
                        alt={char.handle}
                        style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 5 }}
                      />
                    ) : (
                      char.handle.slice(0, 1).toUpperCase()
                    )}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: 13,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {char.handle}
                    </div>
                    <div className="row" style={{ gap: 4, marginTop: 2 }}>
                      <span className={`badge ${char.isNpc ? "badge-muted" : "badge-red"}`}>
                        {ROLE_INFO[char.role].zh}
                        {char.roleRank > 0 ? ` Lv.${char.roleRank}` : ""}
                      </span>
                      <span className="badge badge-cyan">REF {char.stats.REF}</span>
                      {linkedNum > 0 && (
                        <span className="badge badge-muted">已绑 {linkedNum} Token</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="row" style={{ gap: 3 }}>
                  {isGm && <button
                    className="btn btn-primary btn-icon"
                    title="加入战斗并自动投掷 1d10+REF 先攻"
                    onClick={() => onAddToCombat(char)}
                  >
                    <Swords size={13} />
                  </button>}
                  <button
                    className="btn btn-icon"
                    title={isGm || (viewerId && char.editorPlayerId === viewerId) ? "编辑角色卡" : "查看角色卡"}
                    onClick={() => setEditing(char)}
                  >
                    <Edit3 size={13} />
                  </button>
                  {isGm && <><button
                    className="btn btn-icon"
                    title="复制角色卡"
                    onClick={() =>
                      onUpsert({
                        ...char,
                        id: uid("char"),
                        handle: `${char.handle} (副本)`,
                        editorPlayerId: undefined,
                      })
                    }
                  >
                    <Copy size={12} />
                  </button>
                  <button
                    className="btn btn-ghost btn-icon"
                    title="导出此角色 JSON"
                    onClick={() =>
                      downloadJson(char, `${char.handle || "character"}.red.json`)
                    }
                  >
                    <Download size={12} />
                  </button>
                  <button
                    className="btn btn-ghost btn-icon"
                    title="删除角色卡"
                    onClick={() => onDelete(char.id)}
                  >
                    <Trash2 size={12} />
                  </button></>}
                </div>
              </div>

              <div className="hp-track">
                <div
                  className={`hp-fill ${wound}`}
                  style={{
                    width: `${Math.max(0, Math.min(100, (char.currentHp / Math.max(1, maxHp)) * 100))}%`,
                  }}
                />
              </div>

              <div className="row-between" style={{ fontSize: 11, color: "var(--text-muted)" }}>
                <span>
                  HP <strong style={{ color: "#fff" }}>{char.currentHp}</strong>/{maxHp}
                  {wound === "seriously_wounded" && (
                    <span style={{ color: "var(--amber)", marginLeft: 5 }}>[重伤-2]</span>
                  )}
                  {wound === "mortally_wounded" && (
                    <span style={{ color: "var(--red-bright)", marginLeft: 5 }}>[濒死]</span>
                  )}
                </span>
                <span>
                  头 SP <strong style={{ color: "var(--cyan)" }}>{char.armor.headSp}</strong> · 躯 SP{" "}
                  <strong style={{ color: "var(--cyan)" }}>{char.armor.bodySp}</strong>
                </span>
              </div>
            </div>
          );
        })
      )}
    </div>
  );
};
