import type { RedSuiteSettings } from "../types/red";
import { vitalHud, type Vitals } from "../utils/vitalHud";

// OBR MOVE, LINE, QUAD, CONIC (unused), CUBIC, CLOSE.
const svgCommands = ["M", "L", "Q", "", "C", "Z"];

export function VitalPreview({ settings, stats }: { settings: RedSuiteSettings; stats: Vitals }) {
  const parts = vitalHud(stats, settings.showTokenHealthBar, settings.showTokenOverlay, settings.showArmorArcs !== false);
  return (
    <svg viewBox={settings.showTokenOverlay ? "-103 -84 206 210" : "-103 -84 206 188"} className="vital-preview" role="img" aria-label="地图圆弧预览">
      <circle r="79" stroke="#505e70" strokeWidth="2" fill="#141923" />
      <circle r="70" stroke="#424958" strokeDasharray="1 6" strokeWidth="4" fill="none" />
      <path fill="#ff3048" transform="translate(-38 -38) scale(2.375)"
        d="M2 8 8 2H24L18 8H9V13H20L25 8H31L22 18H19L29 30H20L11 18H9V30H2ZM22 7 27 2H30L25 7Z" />
      {parts.map(p => p.kind === "path" ? (
        <path key={p.id} fill={p.color} d={p.commands.map(([op, ...args]) =>
          svgCommands[op] + args.join(" ")).join(" ")} />
      ) : (
        <text key={p.id} x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central"
          fill={p.color} fontWeight="800" fontSize={p.size} stroke="#090D16"
          strokeWidth="3" paintOrder="stroke">{p.text}</text>
      ))}
    </svg>
  );
}
