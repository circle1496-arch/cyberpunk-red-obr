import { Command, type PathCommand } from "@owlbear-rodeo/sdk";
import { getWoundState } from "./redRules";

export interface Vitals {
  hp: number;
  maxHp: number;
  headSp: number;
  headMaxSp: number;
  bodySp: number;
  bodyMaxSp: number;
  isNpc: boolean;
}

export type HudPart =
  | { kind: "path"; id: string; color: string; commands: PathCommand[]; order: number }
  | { kind: "text"; id: string; color: string; text: string; x: number; y: number; width: number; height: number; size: number; order: number };

export const HEAD = "#48E7FC";
export const BODY = "#FFE451";
const RED = "#FF324E";
const INK = "#090D16";
const rad = Math.PI / 180;
const round = (x: number) => Math.round(x * 100) / 100;
const ratio = (n: number, max: number) => max > 0 ? Math.max(0, Math.min(1, n / max)) : 0;

// Degrees from six o'clock. Cubic curves keep the contour smooth at high map zoom.
function band(out: PathCommand[], from: number, to: number, inner: number, outer: number) {
  const point = (r: number, a: number, tangent = 0): [number, number] => [
    round(r * (Math.sin(a) + tangent * Math.cos(a))),
    round(r * (Math.cos(a) - tangent * Math.sin(a))),
  ];
  function edge(r: number, start: number, end: number) {
    const segments = Math.ceil(Math.abs(end - start) / 80);
    const step = (end - start) * rad / segments;
    const tangent = (4 / 3) * Math.tan(step / 4);
    for (let i = 0; i < segments; i++) {
      const a = start * rad + step * i, b = a + step;
      out.push([Command.CUBIC, ...point(r, a, tangent), ...point(r, b, -tangent), ...point(r, b)]);
    }
  }
  out.push([Command.MOVE, ...point(outer, from * rad)]);
  edge(outer, from, to);
  out.push([Command.LINE, ...point(inner, to * rad)]);
  edge(inner, to, from);
  out.push([Command.CLOSE]);
}

// The scene and the in-panel preview use the same 160-unit token and local origin.
export function vitalHud(v: Vitals, bars: boolean, text: boolean, armor: boolean, compact = false): HudPart[] {
  const parts: HudPart[] = [];
  const frame: PathCommand[] = [], track: PathCommand[] = [], hp: PathCommand[] = [];
  const wound = getWoundState(v.hp, v.maxHp);
  const wounded = wound === "seriously_wounded", dying = wound === "mortally_wounded";
  const path = (id: string, color: string, commands: PathCommand[], order: number) => {
    if (commands.length) parts.push({ kind: "path", id, color, commands, order });
  };
  // Cut-corner readouts add contrast even against bright maps. Small tokens get
  // two distinct rows so their text can grow without covering the portrait.
  const caption = (id: string, color: string, text: string, x: number, y: number,
    half: number, h: number, size: number) => {
    parts.push({ kind: "text", id, text, x, y, width: 2 * half, height: 2 * h, size, color, order: 4 });
    frame.push([Command.MOVE, x - half, y - h], [Command.LINE, x + half, y - h],
      [Command.LINE, x + half, y + h - 5], [Command.LINE, x + half - 5, y + h],
      [Command.LINE, x - half + 5, y + h], [Command.LINE, x - half, y + h - 5], [Command.CLOSE]);
  };

  if (bars) {
    band(frame, -54, 54, 82, 98);
    band(track, -52, 52, 85, 95);
    if (dying) {
      for (let a = -52; a < 52; a += 8) band(hp, a, a + 4, 86, 94);
    } else {
      band(hp, -52, -52 + Math.max(1, 104 * ratio(v.hp, v.maxHp)), 85, 95);
    }
    // A narrow break at half HP and two shorter quarter marks.
    const ticks: PathCommand[] = [];
    for (const a of [-26, 0, 26]) band(ticks, a - 0.65, a + 0.65, a ? 92 : 89, 96);
    path("vital-ticks", INK, ticks, 3);
    path("vital-hp", wounded ? "#FF922E" : RED, hp, 2);
  }

  if (armor) {
    for (const side of [-1, 1]) {
      const head = side < 0, id = head ? "head" : "body";
      const sp = (head ? v.headSp : v.bodySp) ?? 0;
      const max = (head ? v.headMaxSp : v.bodyMaxSp) ?? sp;
      const color = head ? HEAD : BODY;
      if (bars) {
        const fill: PathCommand[] = [];
        band(frame, side * 55, side * 122, 83, 95);
        // Five cells per side, including a fractional last cell for non-multiples of five.
        const amount = ratio(sp, max) * 5;
        for (let i = 0; i < 5; i++) {
          const a = 57 + 12 * i;
          band(track, side * a, side * (a + 10.5), 86, 92);
          if (amount > i) band(fill, side * a, side * (a + 10.5 * Math.min(1, amount - i)), 86, 92);
        }
        // A double end cap distinguishes an equipped but depleted side from no armor.
        if (max > 0) {
          band(fill, side * 117, side * 118.5, 85, 93);
          band(fill, side * 120, side * 121, 85, 93);
        }
        path("vital-" + id, color, fill, 2);
      }
      if (text) {
        const x = side * (compact ? 39 : 60), y = compact ? 114 : 99;
        caption("vital-" + id + "-value", color, (head ? "头 " : "躯 ") + sp, x, y,
          compact ? 36 : 22, compact ? 14 : 10, compact ? 22 : 15);
      }
    }
  }
  if (text) {
    const hpText = v.hp + "/" + v.maxHp;
    const label = dying ? "濒死" : v.isNpc ? (wounded ? "重伤" : "健康")
      : hpText.length > 5 ? hpText : "HP " + hpText;
    const y = compact ? (armor ? 144 : 114) : (bars || armor ? 111 : 94);
    // Leave room for the outline and wider fallback fonts on "HP 45/45".
    const size = Math.min(compact ? 22 : 15, (compact ? 176 : 108) / label.length);
    caption("vital-value", dying ? "#FF6579" : wounded ? "#FFBD69" : "#F4FCFF", label, 0, y,
      compact ? 60 : 37, compact ? 14 : 10, size);
  }
  path("vital-frame", INK, frame, 0);
  path("vital-track", "#3D485D", track, 1);
  return parts.sort((a, b) => a.order - b.order);
}
