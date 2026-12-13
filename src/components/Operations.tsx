import { useEffect, useState } from "react";
import OBR from "@owlbear-rodeo/sdk";
import { catalog, modifier } from "../data/skills";
import { uid } from "../utils/redRules";
import { historyKey, logs, undo } from "../services/combat";
import { isPublicCharacter } from "../services/sharedRoster";
import { change, respond, skillFor, submit, useSession, Check } from "../services/session";
import type { RedCharacter } from "../types/red";
import { matches } from "../utils/search";
export function download(name: string, value: unknown) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }));
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function History() {
  const [key, set] = useState(""),
    [err, error] = useState(""),
    [, refresh] = useState(0);
  useEffect(() => {
    const load = () =>
      historyKey()
        .then((k) => {
          set(k);
          refresh((v) => v + 1);
        })
        .catch((e) => error(String(e)));
    load();
    const fn = () => void load();
    window.addEventListener("storage", fn);
    window.addEventListener("red-history", fn);
    const off = OBR.isAvailable ? OBR.scene.onReadyChange(fn) : undefined;
    return () => {
      window.removeEventListener("storage", fn);
      window.removeEventListener("red-history", fn);
      off?.();
    };
  }, []);
  const rows = key ? logs(key) : [];
  return (
    <details className="ops card">
      <summary>战斗记录 / 撤销 · {rows.length}</summary>
      {err && <p role="alert">{err}</p>}
      {!rows.length && <p>暂无可撤销操作</p>}
      {rows.map((r, i) => (
        <div className="row-between" key={r.time}>
          <span>
            {new Date(r.time).toLocaleTimeString()} · {r.title}
          </span>
          {!i && (
            <button
              className="btn"
              onClick={async () => {
                try {
                  await undo(key, r.time);
                  error("");
                  refresh((v) => v + 1);
                } catch (e) {
                  error(String(e));
                }
              }}
            >
              撤销
            </button>
          )}
        </div>
      ))}
      <div className="row">
        <button className="btn" onClick={() => download("combat", rows)}>
          导出记录
        </button>
        <button
          className="btn"
          disabled={!rows.length}
          onClick={() => {
            if (confirm("清空本场战斗记录？")) {
              localStorage.removeItem(key);
              refresh((v) => v + 1);
            }
          }}
        >
          清空历史
        </button>
      </div>
    </details>
  );
}
type Props = { gm: boolean; cards: RedCharacter[] };
function CheckRow({ gm, c, q }: { gm: boolean; c: RedCharacter; q: Check }) {
  const [luck, set] = useState(0),
    [busy, wait] = useState(false),
    [err, report] = useState("");
  const row = q.rows.find((r) => r.id === c.id)!,
    s = skillFor(c, q.skill);
  const act = async (skip = false) => {
    wait(true);
    report("");
    try {
      if (gm) await respond(q.id, c.id, luck, skip);
      else await submit(q.id, c.id, luck);
    } catch (e) {
      report(String(e));
    } finally {
      setTimeout(() => wait(false), 1200);
    }
  };
  return (
    <div className="row wrap">
      <strong>{c.handle}</strong>
      {row.result || (
        <>
          <span>
            {s ? "1d10 " + (modifier(c, s) + luck >= 0 ? "+" : "") + (modifier(c, s) + luck) : "不可用"}
          </span>
          {err && <span role="alert">{err}</span>}
          {q.luck && (
            <>
              幸运{" "}
              <input
                className="input input-num"
                type="number"
                min={0}
                max={c.currentLuck}
                value={luck}
                onChange={(e) => set(Math.min(c.currentLuck, Math.max(0, Math.floor(+e.target.value))))}
              />
              /{c.currentLuck}
            </>
          )}
          <button className="btn btn-primary" disabled={busy || !s} onClick={() => act()}>
            {gm ? "代投" : "掷骰"}
          </button>
          {gm && (
            <button className="btn" onClick={() => act(true)}>
              跳过
            </button>
          )}
        </>
      )}
    </div>
  );
}
export function Team({ gm, cards }: Props) {
  const { check: q } = useSession(gm);
  useEffect(() => {
    document.querySelector(".app-body")?.scrollTo(0, 0);
  }, [q?.id]);
  const [query, search] = useState(""),
    [skill, pick] = useState("察觉"),
    [dv, difficulty] = useState(15),
    [excluded, exclude] = useState<string[]>([]),
    [hidden, hide] = useState(true),
    [secret, conceal] = useState(false),
    [luck, allow] = useState(true);
  const list = cards.filter((c) => isPublicCharacter(c) && skillFor(c, skill));
  const rows = list.filter((c) => !excluded.includes(c.id)).map((c) => ({ id: c.id, name: c.handle }));
  const choices = catalog.filter((k) => matches(query, k.name, k.en, k.stat, k.group));
  if (q)
    return (
      <section className="ops card">
        <div className="card-title">
          团队检定 · {q.skill} / DV {q.dv ?? "隐藏"} {q.secret ? "暗骰" : ""}
        </div>
        <small>
          已处理 {q.rows.filter((r) => r.result).length} / {q.rows.length} ·{" "}
          {q.luck ? "允许幸运" : "禁用幸运"}
        </small>
        {q.rows.map((r) => {
          const c = cards.find((x) => x.id === r.id);
          return c && (gm || c.editorPlayerId === OBR.player.id) ? (
            <CheckRow key={q.id + r.id} gm={gm} q={q} c={c} />
          ) : (
            <p key={r.id}>
              {r.name} · {r.result || "等待中"}
              {gm && !r.result && (
                <button className="btn" onClick={() => respond(q.id, r.id, 0, true)}>
                  跳过
                </button>
              )}
            </p>
          );
        })}
        {gm && (
          <button className="btn" onClick={() => change({ check: undefined })}>
            结束检定
          </button>
        )}
      </section>
    );
  return gm ? (
    <details className="card ops">
      <summary>发起团队检定</summary>
      <input
        className="input"
        value={query}
        placeholder="搜索技能或属性"
        onChange={(e) => search(e.target.value)}
      />
      <div className="row">
        <select className="select" value={skill} onChange={(e) => pick(e.target.value)}>
          {!choices.some((k) => k.name === skill) && <option>{skill}</option>}
          {choices.map((k) => (
            <option key={k.name}>{k.name}</option>
          ))}
        </select>{" "}
        DV{" "}
        <input
          className="input input-num"
          type="number"
          value={dv}
          onChange={(e) => difficulty(+e.target.value)}
        />
      </div>
      <div className="row wrap">
        {list.map((c) => (
          <label key={c.id}>
            <input
              type="checkbox"
              checked={!excluded.includes(c.id)}
              onChange={(e) =>
                exclude(e.target.checked ? excluded.filter((x) => x !== c.id) : [...excluded, c.id])
              }
            />{" "}
            {c.handle}
          </label>
        ))}
      </div>
      <div className="row wrap">
        <label>
          <input type="checkbox" checked={hidden} onChange={() => hide(!hidden)} /> 隐藏难度
        </label>
        <label>
          <input type="checkbox" checked={secret} onChange={() => conceal(!secret)} /> 暗骰
        </label>
        <label>
          <input type="checkbox" checked={luck} onChange={() => allow(!luck)} /> 使用幸运
        </label>
      </div>
      <small>未学习的技能按 0 级计算。以已保存的角色卡为准。</small>
      <button
        className="btn btn-primary"
        disabled={!rows.length}
        onClick={() => change({ check: { id: uid("q"), rows, dv, hidden, secret, luck, skill } })}
      >
        发起检定 · {rows.length} 人
      </button>
    </details>
  ) : null;
}
