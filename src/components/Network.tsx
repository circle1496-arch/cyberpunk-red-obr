import { useEffect, useState } from "react";
import { Board, Floor, change, newBoard, prefix, useSession } from "../services/session";
import { download } from "./Operations";
import { uid } from "../utils/redRules";
import { NET_CATALOG } from "../data/netCatalog";
import type { CombatState, RedCharacter } from "../types/red";

function validate(value: Board): Board {
  if (typeof value?.title !== "string" || !Array.isArray(value.floors) || value.floors.length > 80)
    throw Error("架构格式错误或超过 80 层");
  const ids = new Set<string>();
  const floors = value.floors.map((f) => {
    if (
      !f.id ||
      ids.has(f.id) ||
      ![f.id, f.name, f.note, f.parent].every((s) => typeof s === "string") ||
      (f.parent && !ids.has(f.parent))
    )
      throw Error("节点或上游连接无效");
    ids.add(f.id);
    return { id: f.id, name: f.name, note: f.note, parent: f.parent, open: false, done: false };
  });
  return { title: value.title, here: "", floors };
}
function Deck({ combat, cards }: { combat: CombatState; cards: RedCharacter[] }) {
  const runners = cards.filter((c) => c.role === "Netrunner");
  const [runner, choose] = useState(localStorage.getItem(prefix() + "/runner") || "");
  const card = runners.find((c) => c.id === runner);
  const actions = card
    ? card.roleRank >= 10
      ? 5
      : card.roleRank >= 7
        ? 4
        : card.roleRank >= 4
          ? 3
          : 2
    : 0;
  return (
    <div className="ops">
      <select
        className="select"
        value={card?.id || ""}
        onChange={(e) => {
          choose(e.target.value);
          localStorage.setItem(prefix() + "/runner", e.target.value);
        }}
      >
        <option value="">个人终端 · 手动设置动作数</option>
        {runners.map((c) => (
          <option key={c.id} value={c.id}>
            {c.handle} · 接口 Lv.{c.roleRank}
          </option>
        ))}
      </select>
      <Terminal
        key={card?.id || "local"}
        combat={combat}
        owner={card?.id || "local"}
        actions={actions}
      />
    </div>
  );
}
function Terminal({ combat, owner, actions }: { combat: CombatState; owner: string; actions: number }) {
  const key = prefix() + "/deck/" + owner;
  const [deck, set] = useState<{
    round: number;
    max: number;
    used: number;
    apps: { name: string; rez: number }[];
  }>(
    () =>
      JSON.parse(localStorage.getItem(key) || "null") || {
        round: combat.round,
        max: 3,
        used: 0,
        apps: [],
      },
  );
  useEffect(() => {
    if (combat.active && combat.round !== deck.round) set({ ...deck, round: combat.round, used: 0 });
    else localStorage.setItem(key, JSON.stringify(deck));
  }, [deck, combat.round, combat.active]);
  const max = actions || deck.max;
  return (
    <div className="card ops">
      <div className="card-title">个人终端 · 第 {combat.round} 轮</div>
      <div className="row wrap">
        剩余 {Math.max(0, max - deck.used)} /{" "}
        <input
          className="input input-num"
          type="number"
          min={1}
          disabled={!!actions}
          value={max}
          onChange={(e) => set({ ...deck, max: Math.max(1, +e.target.value) })}
        />
        <button
          className="btn"
          disabled={deck.used >= max}
          onClick={() => set({ ...deck, used: deck.used + 1 })}
        >
          使用动作
        </button>
        <button className="btn" onClick={() => set({ ...deck, used: 0 })}>
          重置
        </button>
      </div>
      <select
        className="select"
        value=""
        onChange={(e) => {
          const p = NET_CATALOG.programs[+e.target.value];
          set({ ...deck, apps: [...deck.apps, { name: p.name, rez: Number(p.rez) || 0 }] });
        }}
      >
        <option disabled value="">
          启用程序
        </option>
        {NET_CATALOG.programs.map((p, i) => (
          <option key={i} value={i}>
            {p.name}
          </option>
        ))}
      </select>
      {deck.apps.map((p, i) => (
        <div className="row" key={i}>
          {p.name} · REZ{" "}
          <input
            className="input input-num"
            type="number"
            value={p.rez}
            onChange={(e) =>
              set({
                ...deck,
                apps: deck.apps.map((x, j) =>
                  i === j ? { ...x, rez: Math.max(0, +e.target.value) } : x,
                ),
              })
            }
          />
          <button
            className="btn"
            onClick={() => set({ ...deck, apps: deck.apps.filter((_, j) => j !== i) })}
          >
            关闭
          </button>
        </div>
      ))}
    </div>
  );
}
export function NetworkBoard({
  gm,
  combat,
  cards,
}: {
  gm: boolean;
  combat: CombatState;
  cards: RedCharacter[];
}) {
  const { board } = useSession(gm);
  const draftKey = prefix() + "/draft";
  const [draft] = useState<Board | undefined>(() =>
    gm ? JSON.parse(localStorage.getItem(draftKey) || "null") : undefined,
  );
  const [b, set] = useState(draft || board || newBoard),
    [msg, note] = useState(draft ? "已恢复上次草稿" : ""),
    [dirty, mark] = useState(!!draft);
  const key = prefix() + "/templates";
  const [templates, save] = useState<Board[]>(() => JSON.parse(localStorage.getItem(key) || "[]"));
  useEffect(() => {
    if (board && !dirty) set(board);
  }, [board, dirty]);
  function update(next: Board) {
    localStorage.setItem(draftKey, JSON.stringify(next));
    set(next);
    mark(true);
    note("草稿 · 点击同步后生效");
  }
  function patch(id: string, p: Partial<Floor>) {
    update({ ...b, floors: b.floors.map((f) => (f.id === id ? { ...f, ...p } : f)) });
  }
  function move(i: number, j: number) {
    const floors = b.floors.slice();
    [floors[i], floors[j]] = [floors[j], floors[i]];
    try {
      validate({ ...b, floors });
      update({ ...b, floors });
    } catch {
      note("上游必须排在分支之前，请先调整连接。");
    }
  }
  const shown = gm ? b : board;
  return (
    <details className="card ops">
      <summary>网络架构 / NET · {shown?.title || "等待 GM"}</summary>
      {gm && (
        <>
          <input
            className="input"
            value={b.title}
            placeholder="网络名称"
            onChange={(e) => update({ ...b, title: e.target.value })}
          />
          <div className="row wrap">
            <button className="btn" onClick={() => update(newBoard())}>
              新建草稿
            </button>
            <button
              className="btn"
              onClick={() => {
                const next = [validate(b), ...templates.filter((x) => x.title !== b.title)];
                localStorage.setItem(key, JSON.stringify(next));
                save(next);
                note("已保存模板");
              }}
            >
              存为模板
            </button>
            <button className="btn" onClick={() => download("network", b)}>
              导出
            </button>
            <label className="btn">
              导入
              <input
                type="file"
                hidden
                accept=".json"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f)
                    try {
                      update(validate(JSON.parse(await f.text())));
                    } catch (e) {
                      note(String(e));
                    }
                }}
              />
            </label>
          </div>
          <select className="select" value="" onChange={(e) => update(templates[+e.target.value])}>
            <option value="" disabled>
              加载模板（重置探索）
            </option>
            {templates.map((t, i) => (
              <option key={i} value={i}>
                {t.title}
              </option>
            ))}
          </select>
        </>
      )}
      {shown?.floors.map((f, i) => {
        const parent = shown.floors.find((x) => x.id === f.parent);
        return (
          <div key={f.id} className={"node ops " + (shown.here === f.id ? "current" : "")}>
            <b>
              {parent ? "↳ " + parent.name + " / " : ""}
              {f.name} {f.done ? "✓" : ""}
              {shown.here === f.id ? " ◉ 当前" : ""}
            </b>
            {gm ? (
              <>
                <div className="row">
                  <input
                    className="input"
                    list="layers"
                    value={f.name}
                    onChange={(e) => patch(f.id, { name: e.target.value })}
                  />
                  <select
                    className="select"
                    value={f.parent}
                    onChange={(e) => patch(f.id, { parent: e.target.value })}
                  >
                    <option value="">根节点</option>
                    {b.floors.slice(0, i).map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  className="input"
                  value={f.note}
                  placeholder="揭示时公开的说明 / DV"
                  onChange={(e) => patch(f.id, { note: e.target.value })}
                />
                <div className="row wrap">
                  <label>
                    <input
                      type="checkbox"
                      checked={f.open}
                      onChange={() => patch(f.id, { open: !f.open })}
                    />
                    公开
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={f.done}
                      onChange={() => patch(f.id, { done: !f.done })}
                    />
                    完成
                  </label>
                  <button
                    className="btn"
                    disabled={!f.open}
                    onClick={() => update({ ...b, here: f.id })}
                  >
                    定位
                  </button>
                  <button className="btn" disabled={!i} onClick={() => move(i, i - 1)}>
                    ↑
                  </button>
                  <button
                    className="btn"
                    disabled={i === b.floors.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    ↓
                  </button>
                  <button
                    className="btn"
                    onClick={() =>
                      update({
                        ...b,
                        floors: b.floors
                          .filter((x) => x.id !== f.id)
                          .map((x) => (x.parent === f.id ? { ...x, parent: f.parent } : x)),
                      })
                    }
                  >
                    移除
                  </button>
                </div>
              </>
            ) : (
              <p>{f.note}</p>
            )}
          </div>
        );
      })}
      {gm && (
        <>
          <datalist id="layers">
            {["密码", "文件", "控制节点", "底层节点", ...NET_CATALOG.ice.map((p) => p.name)].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </datalist>
          <div className="row">
            <button
              className="btn"
              disabled={b.floors.length >= 80}
              onClick={() =>
                update({
                  ...b,
                  floors: [
                    ...b.floors,
                    {
                      id: uid("floor"),
                      name: "新楼层",
                      parent: b.floors[b.floors.length - 1]?.id || "",
                      note: "",
                      open: false,
                      done: false,
                    },
                  ],
                })
              }
            >
              ＋ 添加楼层
            </button>
            <button
              className="btn btn-primary"
              onClick={async () => {
                try {
                  await change({ board: b });
                  localStorage.removeItem(draftKey);
                  mark(false);
                  note("已同步公开节点");
                } catch (e) {
                  note(String(e));
                }
              }}
            >
              同步公开节点
            </button>
          </div>
          <small>{msg}</small>
        </>
      )}
      <Deck combat={combat} cards={cards} />
    </details>
  );
}
