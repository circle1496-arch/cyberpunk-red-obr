import { chromium } from "playwright-core";
import { createServer } from "vite";
import assert from "node:assert/strict";
const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 5199 } });
await server.listen();
const url = server.resolvedUrls.local[0];
let browser;
try {
  browser = await chromium.launch({ channel: process.env.RED_BROWSER || "chrome", headless: true });
  const errors = [];
  async function page() {
    const p = await browser.newPage({ viewport: { width: 460, height: 640 } });
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(6000);
    return p;
  }
  {
    const p = await page();
    await p.goto(url);
    await p.waitForSelector(".roster-card");
    console.log(
      await p.evaluate(async () => {
        const { default: obr } = await import(
          performance.getEntriesByType("resource").find((x) => x.name.includes("owlbear-rodeo_sdk.js"))
            .name
        );
        const m = await import("/src/services/obrBridge.ts");
        const items = [
          {
            id: "token",
            type: "IMAGE",
            layer: "CHARACTER",
            position: { x: 100, y: 100 },
            visible: true,
          },
        ];
        Object.defineProperty(obr, "isAvailable", { value: true, configurable: true });
        Object.defineProperty(obr.player, "id", { value: "gm" });
        obr.player.getRole = async () => "GM";
        obr.scene.isReady = async () => true;
        obr.scene.grid.getDpi = async () => 150;
        Object.assign(obr.scene.items, {
          getItems: async () => items,
          addItems: async (a) => items.push(...a),
          updateItems: async (ids, fn) => fn(items.filter((x) => ids.includes(x.id))),
          deleteItems: async (ids) => {
            for (const id of ids)
              items.splice(
                items.findIndex((x) => x.id === id),
                1,
              );
          },
        });
        const c = { tokenId: "token", currentHp: 100, maxHp: 100,
          headSp: 8, headMaxSp: 11, bodySp: 11, bodyMaxSp: 11 };
        const data = {
          tokenStatuses: {},
          characters: [],
          settings: { showTokenHealthBar: true, showTokenOverlay: true },
          combat: { combatants: [c] },
          tokenLinks: {},
        };
        const sync = () => m.syncTokenOverlaysOnScene(data);
        const check = (ok, msg) => {
          if (!ok) throw Error(msg);
        };
        const part = (name) => items.find(i => i.metadata?.[m.OVERLAY_PART_KEY] === name);
        for (const name of ["bar-bg", "bar-fill", "label"]) {
          items.push({id:name, layer:"ATTACHMENT", metadata:{
            [m.OVERLAY_PART_KEY]:name, [m.OVERLAY_META_KEY]:"token"
          }});
        }
        await sync();
        check(!part("bar-bg") && !part("bar-fill") && !part("label"), "legacy bar cleanup");
        const bg = part("vital-frame"), f = part("vital-hp"), head = part("vital-head");
        check(f.type === "PATH" && f.commands.some(c=>c[0]===4) && f.zIndex > bg.zIndex &&
          f.style.fillColor === "#FF324E" && f.visible, "native HP arc");
        check(items.every(i=>i.id==="token"||i.attachedTo==="token" && i.disableHit && i.locked &&
          i.disableAttachmentBehavior.includes("ROTATION")), "upright attachments");
        const headShape=JSON.stringify(head.commands);
        const bodyShape=JSON.stringify(part("vital-body").commands);
        check(part("vital-head-value").text.plainText==="头 8" && part("vital-body-value").text.plainText==="躯 11","SP labels");
        // Compare OBR TEXT bounds to the actual cut-corner plates, independently of the SVG preview.
        function checkPlateCenters() {
          const frame = part("vital-frame");
          const ids = ["vital-head-value", "vital-body-value", "vital-value"].filter(id => part(id));
          const corners = frame.commands;
          // Plates start with MOVE + LINE, arcs with MOVE + CUBIC.
          const starts = corners.flatMap(([op], i) =>
            op === 0 && corners[i + 1]?.[0] === 1 ? [i] : []);
          check(starts.length === ids.length && ids.length > 0, "one plate per readout");
          const ctx = document.createElement("canvas").getContext("2d");
          const near = (a,b) => Math.abs(a-b) < 1e-6;
          ids.forEach((id, i) => {
            const { position, text } = part(id);
            const k = starts[i];
            const x = j => frame.position.x + corners[k+j][1] * frame.scale.x;
            const y = j => frame.position.y + corners[k+j][2] * frame.scale.y;
            check(near(position.x, x(0)) && near(position.y, y(0)) &&
              near(position.x + text.width, x(1)) && near(position.y + text.height, y(3)),
              id + " matches plate bounds");
            check(text.style.textAlign === "CENTER" && text.style.textAlignVertical === "MIDDLE" &&
              text.style.padding === 0 && text.style.lineHeight * text.style.fontSize <= text.height,
              id + " centered in text box");
            ctx.font = text.style.fontWeight + " " + text.style.fontSize + "px Roboto, Arial, sans-serif";
            check(ctx.measureText(text.plainText).width + text.style.strokeWidth <= text.width,
              id + " fits on one line: " + [text.plainText, ctx.measureText(text.plainText).width, text.style.strokeWidth, text.width]);
          });
        }
        checkPlateCenters();
        c.headSp = 11;
        c.currentHp = c.maxHp = 45;
        await sync();
        const old = part("vital-value");
        old.text.width = old.text.height = "AUTO";
        old.position = {x:100, y:100 + 111 * 150 / 160};
        await sync();
        check(part("vital-value") === old && old.text.plainText === "HP 45/45" &&
          part("vital-head-value").text.plainText === "头 11" &&
          part("vital-body-value").text.plainText === "躯 11", "repair v4.1.0 labels in place");
        checkPlateCenters();
        c.maxHp = 100;
        c.headSp=0;
        c.currentHp=25;
        f.zIndex=0;
        await sync();
        check(f.zIndex>bg.zIndex && f.style.fillColor==="#FF922E" && part("vital-hp")===f,"update in place");
        check(JSON.stringify(head.commands)!==headShape && JSON.stringify(part("vital-body").commands)===bodyShape
          && part("vital-head-value").text.plainText==="头 0", "independent armor");
        c.currentHp=0;
        await sync();
        check(f.commands.filter(c=>c[0]===0).length>5 && part("vital-value").text.plainText==="濒死","zero warning");
        c.currentHp=1;
        c.maxHp=500;
        await sync();
        check(f.visible && f.commands.filter(c=>c[0]===0).length===1,"critical sliver");
        c.hidden=true;
        await sync();
        check(items.slice(1).every(i=>!i.visible), "hidden");
        c.hidden=false;
        c.currentHp=500;
        c.isNpc=true;
        c.headSp=8;
        await sync();
        check(f.visible && f.style.fillColor==="#FF324E" && JSON.stringify(head.commands)===headShape, "repair");
        check(part("vital-value").text.plainText==="健康", "NPC HP privacy");
        checkPlateCenters();
        items.splice(items.indexOf(bg),1);
        await sync();
        check(part("vital-frame").zIndex<f.zIndex, "restore missing track behind fill");
        Object.assign(items[0],{image:{width:512,height:512},grid:{dpi:512},scale:{x:-2,y:2}});
        await sync();
        check(f.scale.x===300/160 && part("vital-value").position.y>250,"scaled and mirrored token");
        checkPlateCenters();
        c.isNpc = false;
        items[0].scale = {x:0.5,y:0.5};
        await sync();
        const readout = part("vital-value");
        check(readout.text.plainText === "500/500" && readout.text.style.fontSize >= 10 &&
          readout.position.y - part("vital-head-value").position.y > readout.text.style.fontSize,
          "small token separates three-digit HP and SP");
        checkPlateCenters();
        data.settings.showTokenOverlay = false;
        await sync();
        check(!part("vital-value") && !part("vital-head-value") && part("vital-body"), "arcs only");
        data.settings.showTokenOverlay = true;
        data.settings.showArmorArcs=false;
        await sync();
        check(!part("vital-head")&&!part("vital-body-value")&&part("vital-hp"),"armor off");
        data.settings.showTokenHealthBar=false;
        await sync();
        check(!part("vital-hp")&&part("vital-value"),"text only");
        checkPlateCenters();
        data.settings.showTokenOverlay=false;
        await sync();
        check(items.length===1,"off");
        const auraPart = "tactical-aura";
        const rings = () => items.filter((x) => x.metadata?.[m.OVERLAY_PART_KEY] === auraPart);
        const drawing = { id: "sketch", layer: "DRAWING", metadata: {} };
        items.push(drawing);
        data.tokenAuras = { token: { enabled: true, radiusMeters: 6, color: "#2EE59D" } };
        obr.room.getMetadata = async () => ({ [m.ROOM_META_KEY]: data });
        await Promise.all([sync(), sync()]);
        const ring = rings()[0];
        check(rings().length === 1 && ring.layer === "DRAWING" && ring.attachedTo === "token", "one aura");
        items.push({ ...ring, id: "legacy-duplicate" });
        data.tokenAuras.token = { enabled: true, radiusMeters: 10, color: "#FF0000" };
        await sync();
        check(rings().length === 1 && ring.width === 1500 && ring.style.strokeColor === "#FF0000", "aura update");
        const stale = structuredClone(data);
        data.tokenAuras = {};
        await sync();
        await m.syncTokenOverlaysOnScene(stale);
        check(rings().length === 0 && items.includes(drawing), "aura off preserves other drawings");
        items.push(ring);
        await sync();
        check(items.length === 2 && items.includes(drawing), "orphan aura cleanup");
        items.splice(items.indexOf(drawing), 1);
        data.tokenStatuses = { token: ["prone", "on_fire", "stunned", "hold"] };
        data.timers = { token: { on_fire: 3 } };
        await sync();
        check(
          items.length === 5 &&
            items.slice(1).every((x) => x.text.type === "PLAIN") &&
            items[2].text.plainText === "着火3" &&
            items[4].position.y < items[1].position.y,
          "status",
        );
        check(items[4].position.x + items[4].text.width / 2 === items[0].position.x,
          "single status centered above token");
        items[1].text.type = "RICH";
        data.tokenStatuses.token = ["poison"];
        await sync();
        check(
          items.length === 2 && items[1].text.type === "PLAIN" && items[1].text.plainText === "中毒",
          "repair",
        );
        c.hidden = true;
        await sync();
        check(!items[1].visible, "hide");
        Object.defineProperty(obr, "isAvailable", { value: false, configurable: true });
        const u = await import("/src/services/session.ts");
        const cards = m.loadCharactersLocal();
        const v = cards[0];
        v.editorPlayerId = "alice";
        m.saveCharactersLocal(cards);
        const q = {
          id: "x",
          skill: "察觉",
          hidden: true,
          secret: true,
          luck: true,
          dv: 16,
          rows: [{ id: v.id, name: v.handle }],
        };
        await u.change({ check: q });
        await u.respond("x", v.id, 1, false, "bob");
        check(!u.readSession(true).check.rows[0].result, "permission");
        await Promise.all([
          u.respond("x", v.id, 1, false, "alice"),
          u.respond("x", v.id, 1, false, "alice"),
        ]);
        check(m.loadCharactersLocal()[0].currentLuck === v.currentLuck - 1, "dedup");
        check(
          u.readSession(false).check.rows[0].result === "已处理" &&
            u.readSession(false).check.dv === undefined,
          "secret",
        );
        const h = await import("/src/services/combat.ts");
        const a = await m.loadRoomSyncData();
        a.combat.combatants = [
          { id: "a", name: "same", isNpc: true, currentHp: 50 },
          { id: "b", name: "same", isNpc: true, currentHp: 50 },
        ];
        const before = await m.saveRoomSyncData(a);
        const after = structuredClone(before);
        after.combat.combatants[0].currentHp = 22;
        const state = await m.saveRoomSyncData(after);
        await h.recordChange(before, state);
        const key = await h.historyKey(),
          log = h.logs(key)[0];
        await h.undo(key, log.time);
        check(
          (await m.loadRoomSyncData()).combat.combatants.every((c) => c.currentHp === 50),
          "undo",
        );
        return "PASS HP, status, repair, visibility, authorization, duplicate rolls, secret DV, undo";
      }),
    );
  }
  {
    const p = await page();
    const click = (t) => p.getByText(t, { exact: true }).first().click();
    await p.goto(url);
    await p.waitForSelector(".roster-card");
    async function checkTitles() {
      for (const width of [360, 460]) {
        await p.setViewportSize({ width, height: 640 });
        const collisions = await p.locator(".card-title").evaluateAll((titles) =>
          titles.filter((title) => {
            const [name, controls] = title.children;
            if (title.scrollWidth > title.clientWidth + 1) return true;
            if (!controls || name.tagName !== "SPAN") return false;
            const a = name.getBoundingClientRect(), b = controls.getBoundingClientRect();
            return b.top < a.bottom && b.left - a.right < 11;
          }).map((title) => title.textContent.trim())
        );
        assert.deepEqual(collisions, [], "crowded titles at " + width);
      }
    }
    for (const tab of await p.locator(".tab-btn").all()) {
      await tab.click();
      await checkTitles();
      assert.equal(
        await p.locator(".app-body").evaluate((e) => e.scrollWidth - e.clientWidth),
        0,
        await tab.innerText(),
      );
    }
    await click("血条");
    assert.equal(await p.locator(".vital-preview text").count(),3);
    await p.getByLabel("显示护甲").click();
    await p.locator(".vital-preview text").nth(1).waitFor({state:"detached"});
    await p.getByLabel("显示护甲").click();
    await p.locator(".vital-preview text").nth(2).waitFor();
    await p.getByTitle(/开启 Token 战术范围光环/).first().click();
    await click("关闭光环");
    await p.getByText("关闭光环", {exact:true}).waitFor({state:"detached"});
    await click("角色卡");
    await p.getByTitle("编辑角色卡").first().click();
    await checkTitles();
    await p.locator("button").filter({ hasText: "跳至技能库" }).click();
    await p.getByPlaceholder("技能名 / English / 属性").fill("Judo");
    await p.getByLabel("添加目录技能").selectOption("武术：柔道");
    await p.getByPlaceholder("技能名 / English / 属性").fill("");
    await p.locator("button").filter({ hasText: "补齐基础" }).click();
    await p.locator("button").filter({ hasText: "保存" }).first().click();
    await click("骰子");
    await p.getByLabel("检定角色").selectOption({index:1});
    await p.getByLabel("角色技能").selectOption({index:1});
    await p.getByText("投 1d10",{exact:true}).click();
    await p.getByText("发起团队检定").waitFor();
    await click("发起团队检定");
    await p.getByText("发起检定 ·", { exact: false }).first().click();
    await p.getByText("代投").first().click();
    await p
      .locator(".ops")
      .filter({ hasText: /成功|失败/ })
      .first()
      .waitFor();
    await click("网行者");
    await p.locator("summary").first().click();
    await click("＋ 添加楼层");
    await p.locator(".node input[type=checkbox]").first().check();
    await click("同步公开节点");
    await click("已同步公开节点");
    console.log(
      await p.evaluate(async () => {
        const m = await import("/src/services/session.ts");
        const d = m.readSession(false);
        if (d.board.floors.length !== 1 || d.check.dv !== undefined || !d.check.rows[0].result)
          throw Error("view");
        const x = await import("/src/services/obrBridge.ts");
        const o = await x.loadRoomSyncData();
        const a = {
          ...o,
          tokenStatuses: { A: ["prone", "hold", "emp"], B: ["out"] },
          timers: { A: { prone: 1, hold: -2, emp: 2 }, B: { out: -1 } },
          combat: { turnIndex: 0, round: 1, combatants: [{ tokenId: "A" }, { tokenId: "B" }] },
        };
        const t = (await import("/src/utils/conditions.ts")).advance(a, 1, 2);
        if (t.tokenStatuses.B || t.tokenStatuses.A.join() !== "emp" || t.timers.A.emp !== 1)
          throw Error("advance");
        return "PASS session, advance";
      }),
    );
    await p.goto(url + "?mode=quick-status&tokenId=A");
    await click("着火");
    await p.getByText("着火 ✓").waitFor();
    await p.goto(url + "?tab=gm");
    await p.locator("summary").first().click();
    await click("撤销");
    await p.getByText("暂无可撤销操作").waitFor();
    await p.goto(url + "?mode=quick-status&tokenId=A");
    await click("着火");
    await p.getByText("着火 ✓").waitFor();
    await p.goto(url + "?mode=search");
    await p.locator("input").fill("ＤＥＸ 柔道");
    await p.getByText("武术：柔道", { exact: true }).first().waitFor();
    assert.deepEqual(errors, []);
    console.log("PASS workbench, skills, team, floor visibility, status, search");
  }
} finally {
  await browser?.close();
  await server.close();
}
