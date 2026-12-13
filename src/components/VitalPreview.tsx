import type { RedSuiteSettings } from "../types/red";
import { vitalHud, type Vitals } from "../utils/vitalHud";

// OBR MOVE, LINE, QUAD, CONIC (unused), CUBIC, CLOSE.
const svgCommands = ["M", "L", "Q", "", "C", "Z"];

export function VitalPreview({ settings, stats }: { settings: RedSuiteSettings; stats: Vitals }) {
  const parts = vitalHud(stats, settings.showTokenHealthBar, settings.showTokenOverlay, settings.showArmorArcs !== false);
  return (
    <svg viewBox="-103 -84 206 210" className="vital-preview" role="img" aria-label="地图圆弧预览">
      <circle r="79" stroke="#505e70" strokeWidth="2" fill="#141923" />
      <circle r="70" stroke="#424958" strokeDasharray="1 6" strokeWidth="4" fill="none" />
      <image href={import.meta.env.BASE_URL + "icon.svg"} x="-38" y="-38" width="76" height="76" />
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
