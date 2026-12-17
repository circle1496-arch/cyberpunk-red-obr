// Adapted from Owlbear Rodeo Dynamic Fog 55e22b7, GPLv3. See ../LICENSE.
import OBR from "@owlbear-rodeo/sdk";
import init from "canvaskit-wasm";
import wasm from "canvaskit-wasm/bin/canvaskit.wasm?url";
import { createLightMenu } from "./createLightMenu";
import { cancelDoor, createDoorMode } from "./createDoorMode";
import { cancelLine, createLineMode } from "./createLineMode";
import { Reconciler } from "./reconcile/Reconciler";
import { LightReactor } from "./reconcile/reactors/LightReactor";
import { SelfLightReactor } from "./reconcile/reactors/SelfLightReactor";
import { DoorReactor } from "./reconcile/reactors/DoorReactor";
import { WallReactor } from "./reconcile/reactors/WallReactor";
import { initOverlay } from "./overlay";

let kit: ReturnType<typeof init> | undefined;
export async function startFog(gm: boolean, fail: (error: unknown) => void, current: () => boolean) {
  // Bound a stalled download so a later repair can start a fresh initialization.
  if (!kit) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 30000);
    kit = fetch(wasm, {signal:controller.signal}).then(async response => {
      if (!response.ok) throw Error("CanvasKit HTTP " + response.status);
      const options = { locateFile: () => wasm, wasmBinary: await response.arrayBuffer() };
      return init(options);
    }).catch(e => { kit = undefined; throw e; }).finally(() => clearTimeout(timeout));
  }
  const canvas = await kit;
  if (!current()) return;
  const r = new Reconciler(canvas, fail);
  let off = () => {};
  const stop = async () => {
    off();
    const jobs = [r.delete()];
    if (gm) {
      cancelLine();
      jobs.push(cancelDoor(), ...["door-mode","line-mode"].map(id => OBR.tool.removeMode("com.redsuite.obr/"+id)),
        ...["light-add","light-settings"].map(id => OBR.contextMenu.remove("com.redsuite.obr/"+id)));
    }
    await Promise.allSettled(jobs);
  };
  try {
    r.register(new DoorReactor(r));
    r.register(new WallReactor(r), new LightReactor(r), new SelfLightReactor(r));
    await r.start();
    if (gm && current()) {
      off = initOverlay(r);
      await createLineMode();
      await createDoorMode(canvas);
      await createLightMenu();
    }
    return stop;
  } catch (e) { await stop(); throw e; }
}
