import OBR from "@owlbear-rodeo/sdk";
import type { LightConfig } from "./types/LightConfig";
import "../styles.css";

const key = "rodeo.owlbear.dynamic-fog/light";
const form = document.forms[0];
const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
const status = document.querySelector("small")!;
const buttons = form.querySelectorAll("button");
OBR.onReady(async () => {
  try {
    const ids = await OBR.player.getSelection();
    if (!ids?.length || await OBR.player.getRole() !== "GM") throw Error();
    const dpi = await OBR.scene.grid.getDpi();
    const lights = (await OBR.scene.items.getItems(ids)).filter(i => i.metadata[key]);
    if (!lights.length) throw Error();
    const c = lights[0].metadata[key] as LightConfig;
    field("radius").value = String((c.attenuationRadius ?? 6*dpi)/dpi);
    field("angle").value = (c.outerAngle ?? 360) === 360 ? "360" : "60";
    field("turn").value = String(c.rotation ?? 0);
    field("kind").value = c.lightType ?? "PRIMARY";
    field("edge").value = c.falloff === 0 ? "hard" : "soft";
    const save = async (remove: boolean) => {
      buttons.forEach(b => b.disabled = true);
      try {
        if ((await OBR.player.getRole()) !== "GM" || (await OBR.scene.getMetadata())["com.redsuite.obr/fog-enabled"] !== true) throw Error();
        const cone = field("angle").value === "60", soft = field("edge").value === "soft";
        await OBR.scene.items.updateItems(lights, items => {
          for (const item of items) {
            if (!item.metadata[key]) continue;
            if (remove) delete item.metadata[key];
            else item.metadata[key] = {
              ...item.metadata[key] as LightConfig,
              attenuationRadius: Number(field("radius").value)*dpi,
              innerAngle: cone ? 45 : 360, outerAngle: cone ? 60 : 360,
              rotation: Number(field("turn").value), lightType: field("kind").value,
              falloff: soft ? 0.2 : 0, sourceRadius: soft ? 25 : 0
            };
          }
        });
        status.textContent = remove ? "已移除" : "已应用";
        if (remove) return;
      } catch { status.textContent = "保存失败"; }
      buttons.forEach(b => b.disabled = false);
    };
    form.onsubmit = e => { e.preventDefault(); void save(false); };
    buttons[1].onclick = () => void save(true);
    buttons.forEach(b => b.disabled = false);
  } catch { status.textContent = "请 GM 重选光源"; }
});
