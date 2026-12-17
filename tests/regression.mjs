import {testFog} from "./fog.mjs";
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
  await testFog(await page(),url);
  {
    const p = await page();
    await p.goto(url);
    await p.waitForSelector(".roster-card");
    const id = await p.evaluate(async () => {
      const bridge = await import("/src/services/obrBridge.ts");
      const { snapshots, rosterPrefix, decodeRoster } = await import("/src/services/rosterStorage.ts");
      const check = (ok, message) => { if (!ok) throw Error(message); };
      const rejects = fn => { try { fn(); } catch { return true; } return false; };
      const room = "standalone", key = rosterPrefix + room;
      const cards = bridge.loadCharactersLocal();
      const original = localStorage.getItem(key);
      for (const invalid of ["", "{", "null", "{}", '{"initialized":true,"characters":[{}]}',
        JSON.stringify({initialized:true,characters:[cards[0],cards[0]]})]) {
        localStorage.setItem(key, invalid);
        check(rejects(() => bridge.loadCharactersLocal()), "invalid read");
        check(!bridge.saveCharactersLocal(cards) && localStorage.getItem(key) === invalid, "invalid overwrite");
      }
      localStorage.removeItem(key);
      check(rejects(() => bridge.loadCharactersLocal()) && localStorage.getItem(key) === null, "missing with snapshots");
      localStorage.setItem(key, original);
      const get = Storage.prototype.getItem, set = Storage.prototype.setItem;
      Storage.prototype.getItem = function(k) {
        if (k === key) throw new DOMException("Denied", "SecurityError");
        return get.call(this,k);
      };
      check(rejects(() => bridge.loadCharactersLocal()) && !bridge.saveCharactersLocal([]), "read denied");
      Storage.prototype.getItem = get;
      check(localStorage.getItem(key) === original, "read failure preserved");
      const other = "other";
      bridge.loadCharactersLocal(other, []);
      check(bridge.loadCharactersLocal(other).length === 0, "valid empty room");
      const old = JSON.stringify({initialized:true, characters:cards});
      localStorage.setItem(rosterPrefix + "full", old);
      Storage.prototype.setItem = function(k,v) {
        if (k.includes("snapshots") || k === key) throw new DOMException("Full","QuotaExceededError");
        return set.call(this,k,v);
      };
      check(!bridge.saveCharactersLocal([], "full") && localStorage.getItem(rosterPrefix+"full") === old, "backup quota");
      check(!bridge.saveCharactersLocal([]) && localStorage.getItem(key) === original, "primary quota");
      Storage.prototype.setItem = set;
      for (let n=0;n<7;n++) {
        cards[0].handle = "test-" + n;
        check(bridge.saveCharactersLocal(cards), "save");
      }
      const list = snapshots(room);
      check(list.length === 5 && decodeRoster(list[0].raw)[0].handle === "test-6", "rotation");
      check(rejects(() => bridge.restoreRoster(room,list[1].raw,original)), "stale restore");
      check(bridge.loadCharactersLocal()[0].handle === "test-6", "stale preserved");
      const extra = {...cards[0],id:"new-card"};
      bridge.saveCharactersLocal([...cards,extra]);
      bridge.restoreRoster(room,list[1].raw,localStorage.getItem(key));
      check(bridge.loadCharactersLocal().some(c => c.id === extra.id), "keep newer IDs");
      check(bridge.loadCharactersLocal(other).length === 0, "room isolation");
      const sync = await bridge.loadRoomSyncData();
      sync.tokenLinks = {testToken:cards[0].id};
      await bridge.saveRoomSyncData(sync);
      localStorage.setItem(key,"damaged-data");
      return cards[0].id;
    });
    await p.reload();
    await p.getByText("初始化失败，已暂停操作").waitFor();
    const restore = p.getByRole("button",{name:"恢复快照"}).first();
    p.once("dialog", d => d.dismiss());
    await restore.click();
    assert.equal(await p.evaluate(() => localStorage.getItem("obr_red_characters_v2_standalone")), "damaged-data");
    p.once("dialog", d => d.accept());
    await restore.click();
    await p.waitForSelector(".roster-card");
    await p.reload();
    await p.waitForSelector(".roster-card");
    assert.deepEqual(await p.evaluate(async () => {
      const m = await import("/src/services/obrBridge.ts");
      const data = await m.loadRoomData();
      return [data.characters[0].id, data.characters[0].handle, data.tokenLinks.testToken,
        Object.keys(localStorage).some(k => k.startsWith("obr_red_rescue_") && localStorage[k] === "damaged-data")];
    }), [id,"test-5",id,true]);
    assert.deepEqual(errors, []);
    await p.locator('[title="编辑角色卡"]').first().click();
    await p.locator(".character-fields input").first().fill("stale draft");
    await p.evaluate(async () => {
      const m = await import("/src/services/obrBridge.ts");
      const cards = m.loadCharactersLocal();
      cards[0].handle = "newer edit";
      cards[0].updatedAt += 1000;
      if (!m.saveCharactersLocal(cards)) throw Error("newer edit failed");
    });
    await p.getByRole("button", {name:"保存角色卡"}).click();
    await p.getByRole("alert").filter({hasText:"角色卡已有更新"}).waitFor();
    assert.equal(await p.evaluate(async () =>
      (await import("/src/services/obrBridge.ts")).loadCharactersLocal()[0].handle), "newer edit");
    await p.evaluate(async () => {
      const { default: obr } = await import(performance.getEntriesByType("resource")
        .find(x => x.name.includes("owlbear-rodeo_sdk.js")).name);
      const m = await import("/src/services/obrBridge.ts");
      const cards = m.loadCharactersLocal();
      Object.defineProperty(obr, "isAvailable", {value:true, configurable:true});
      Object.defineProperty(obr.room, "id", {value:"migration"});
      obr.player.getRole = async () => "GM";
      const meta = { [m.ROOM_META_KEY]: {characters:cards, tokenLinks:{t:cards[0].id}} };
      obr.room.getMetadata = async () => meta;
      let writes = 0;
      obr.room.setMetadata = async patch => { writes++; Object.assign(meta,patch); };
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function(k,v) {
        if (k.endsWith("migration")) throw Error("quota");
        return set.call(this,k,v);
      };
      await m.loadRoomSyncData().catch(() => {});
      if (writes || !meta[m.ROOM_META_KEY].characters) throw Error("legacy lost on failed migration");
      Storage.prototype.setItem = set;
      await m.loadRoomSyncData();
      if (writes !== 1 || m.loadCharactersLocal()[0].id !== cards[0].id ||
          meta[m.ROOM_META_KEY].tokenLinks.t !== cards[0].id) throw Error("legacy migration");
    });
    await p.close();
    console.log("PASS roster corruption, blocked storage, quota, rotation, isolation, restore, IDs and token links");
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
        obr.room.getMetadata = async () => ({});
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
        const npc = {id:"guard", isNpc:true, currentHp:20, maxHpOverride:20,
          stats:{BODY:4,WILL:3}, armor:{headSp:4,bodySp:4,headMaxSp:4,bodyMaxSp:4}};
        data.characters=[npc];
        data.tokenLinks={token:"guard",other:"guard"};
        data.tokenStatuses={};
        data.settings={showTokenOverlay:true,showTokenHealthBar:true,showArmorArcs:true};
        items.push({...items[0],id:"other",position:{x:330,y:100}});
        data.combat.combatants=[];
        const beforeHit=structuredClone(data);
        data.npcVitals={token:[7,4,3]};
        await m.syncTokenOverlaysOnScene(beforeHit);
        const read=(token,key)=>items.find(i=>i.attachedTo===token && i.metadata[m.OVERLAY_PART_KEY]===key)?.text.plainText;
        check(read("token","vital-value")==="重伤" && read("other","vital-value")==="健康" &&
          read("token","vital-body-value")==="躯 3" && read("other","vital-body-value")==="躯 4",
          "late redraw respects current NPC health and armor without revealing exact HP");
        data.combat.combatants=[{...c,characterId:"guard",isNpc:true,currentHp:15,maxHp:20,hidden:false}];
        delete data.npcVitals;
        await m.syncTokenOverlaysOnScene(beforeHit);
        check(read("token","vital-value")==="健康" && !read("token","status-0"),"heal clears wound");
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
    assert.deepEqual(await p.locator(".vital-preview text").allTextContents(), ["头 11", "躯 11", "HP 40/40"]);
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
  {
    const p = await page();
    const combatants = Array.from({ length: 8 }, (_, i) => ({
      id: "c" + i, tokenId: "t" + i, name: ["赤狐", "搬运工", "蓝调"][i] || "夜城佣兵 " + i,
      isNpc: i !== 1, hidden: i === 4, currentHp: i === 0 ? 5 : 40, maxHp: 40,
      headSp: 11, bodySp: 11, ref: 6, roll: 3, initiative: 9,
    }));
    const data = {
      combat: { active: true, round: 12, turnIndex: 1, combatants },
      tokenStatuses: { t0: ["prone", "on_fire", "hold"], t1: ["emp", "stealth"] },
      timers: { t0: { on_fire: 3 }, t1: { emp: 2 } },
    };
    await p.addInitScript(d => localStorage.setItem("obr_red_sync_v2_standalone", JSON.stringify(d)), data);
    await p.goto(url + "?mode=hud");
    const cards = p.locator(".hud-card");
    const current = p.locator(".hud-card-active .hud-name");
    const row = p.locator(".hud-cards-row");
    await cards.last().waitFor();
    assert.equal(await cards.count(), 8);
    assert.match(await cards.first().locator(".condition-strip").innerText(), /重伤/);
    assert.match(await cards.first().locator(".condition-strip").getAttribute("title"), /着火3/);
    assert.ok(await cards.first().getByTitle("左移一位").isDisabled());
    assert.ok(await cards.last().getByTitle("右移一位").isDisabled());
    for (const width of [320, 390, 440, 466, 495, 740]) {
      await p.setViewportSize({ width, height: 200 });
      await cards.first().getByTitle("右移一位").hover();
      assert.ok(await p.evaluate(() => {
        const bar = document.querySelector(".hud-toolbar").getBoundingClientRect();
        const row = document.querySelector(".hud-cards-row");
        return bar.left >= 0 && bar.right <= innerWidth && row.getBoundingClientRect().bottom <= innerHeight &&
          row.scrollWidth > row.clientWidth && row.scrollHeight <= row.clientHeight &&
          [...row.querySelectorAll(".hud-card")].every(card => {
            const status = card.querySelector(".condition-strip");
            const rect = status.getBoundingClientRect();
            return status.clientWidth >= status.scrollWidth &&
              card.querySelector(".hud-mini-hp-track").getBoundingClientRect().bottom <= rect.top &&
              [...card.querySelectorAll(".hud-order-btn")].every(b => b.getBoundingClientRect().top >= rect.bottom);
          });
      }), "initiative layout at " + width);
    }
    await cards.first().getByTitle("右移一位").click();
    await cards.first().getByText("搬运工", { exact: true }).last().waitFor();
    assert.equal(await current.textContent(), "搬运工");
    await cards.nth(1).getByTitle("左移一位").click();
    await cards.first().locator(".hud-name").filter({ hasText: "赤狐" }).waitFor();
    await cards.first().locator(".hud-init-score").click();
    await p.getByLabel("修改先攻数值").fill("20");
    await p.getByLabel("修改先攻数值").press("Enter");
    await cards.first().getByText("20", { exact: true }).waitFor();
    await p.setViewportSize({ width: 320, height: 200 });
    for (let i = 2; i < combatants.length; i++) {
      await p.getByTitle("推进到下一位行动者").click();
      await p.waitForFunction(name => document.querySelector(".hud-card-active .hud-name")?.textContent === name,
        combatants[i].name);
    }
    await p.waitForFunction(() => {
      const card = document.querySelector(".hud-card-active").getBoundingClientRect();
      const row = document.querySelector(".hud-cards-row").getBoundingClientRect();
      return card.right <= row.right && card.left >= row.left;
    });
    await p.getByTitle("折叠先攻顺序").click();
    assert.equal(await cards.count(), 0);
    assert.ok(await p.locator(".hud-root").evaluate(e => e.offsetHeight <= 50));
    await p.getByTitle("展开先攻顺序").click();
    await p.getByTitle("推进到下一位行动者").click();
    await p.getByText("第 13 轮").waitFor();
    await p.waitForFunction(() => document.querySelector(".hud-cards-row").scrollLeft < 4);

    // Render the same scene with player permissions, without a live room.
    await p.route("**/src/hooks/useRedSuite.ts*", route => route.fulfill({
      contentType: "application/javascript",
      body: `export const useRedSuite = () => ({ready:true, playerRole:"PLAYER", isObr:false,
        sceneTokens:[], data:${JSON.stringify(data)}});`,
    }));
    await p.reload();
    await cards.first().waitFor();
    assert.equal(await cards.count(), 7);
    assert.equal(await p.locator(".hud-order-btn,.hud-reroll-btn,.hud-status-add").count(), 0);
    assert.equal(await cards.first().locator(".hud-hp").count(), 0);
    await cards.first().locator(".condition-strip").click();
    await p.locator(".hud-effects-list").getByText("着火3").waitFor();
    assert.deepEqual(errors, []);
    console.log("PASS initiative layout, arrow order, editing, turn scroll, collapse, player visibility");
    await p.close();
  }
  {
    const p = await page();
    await p.addInitScript(() => localStorage.setItem("com.redsuite.obr/ops-v4/standalone/host",
      JSON.stringify({check:{rows:[{},{}]}})));
    await p.goto(url + "?mode=dock");
    await p.getByText("时停", {exact:true}).click();
    await p.locator(".dock-btn-timestop").waitFor();
    for (const width of [304,320,375,405,440,470,472]) {
      await p.setViewportSize({width,height:50});
      assert.ok(await p.locator(".dock-tools").evaluate(e =>
        e.scrollWidth <= e.clientWidth && e.getBoundingClientRect().bottom <= innerHeight));
    }
    await p.locator(".dock-brand").click();
    await p.setViewportSize({width:100,height:50});
    await p.locator(".dock-paused").waitFor();
    assert.equal(await p.locator(".dock-pending").textContent(),"2");
    assert.ok(await p.locator(".drag-handle").evaluate(e => e.getBoundingClientRect().right <= innerWidth));
    await p.goto(url + "?mode=dock&compact=1");
    await p.locator(".is-collapsed .dock-icon-btn:not(.drag-handle)").click();
    await p.setViewportSize({width:472,height:50});
    await p.locator(".dock-btn-timestop").waitFor();
    assert.deepEqual(errors, []);
    console.log("PASS quick dock, compact re-open, simultaneous indicators and sizing");
  }
  {
    const context = await browser.newContext({viewport:{width:460,height:640}});
    context.setDefaultTimeout(5000);
    context.on("weberror", err => errors.push(err.error().message));
    const p = await context.newPage();
    await p.goto(url);
    await p.waitForSelector(".roster-card");
    await p.evaluate(async () => {
      const m = await import("/src/services/obrBridge.ts");
      const sheet = m.loadCharactersLocal().find(c => c.id === "preset_mook_booster");
      const pair = ["demo_token_1", "demo_token_2"].map(id =>
        m.buildCombatantFromCharacter(sheet, {id,name:"守卫",visible:true}));
      await m.updateRoomSyncData(d => ({ ...d, tokenLinks: Object.fromEntries(pair.map(c => [c.id, sheet.id])),
        combat: {...d.combat, combatants:pair} }));
    });
    const hud = await p.context().newPage(), quick = await p.context().newPage();
    hud.setDefaultTimeout(5000);
    quick.setDefaultTimeout(5000);
    await hud.goto(url+"?mode=hud");
    await quick.goto(url+"?mode=quick-damage&tokenId=demo_token_1");
    const rows = p.locator(".npc-instances > div > button");
    await rows.first().waitFor();
    assert.equal(await rows.count(),2);
    await quick.getByText("结算伤害",{exact:true}).click();
    await hud.locator(".hud-hp").first().filter({hasText:"10/20"}).waitFor();
    await rows.first().filter({hasText:"10/20"}).waitFor();
    assert.match(await rows.nth(1).textContent(),/20\/20/);
    assert.deepEqual(await hud.locator(".hud-hp").allTextContents(),["10/20","20/20"]);
    await rows.first().click();
    await p.locator(".npc-instances input[placeholder=伤害]").fill("3");
    await p.locator(".npc-instances").getByTitle("回复生命值").click();
    await quick.getByText("独立 HP 13/20").waitFor();
    await p.evaluate(async () => {
      const m = await import("/src/services/obrBridge.ts");
      await m.updateRoomSyncData(d => ({...d,combat:{...d.combat,combatants:[]}}));
    });
    await quick.reload();
    await quick.getByText("独立 HP 13/20").waitFor();
    await quick.getByTitle("恢复头/躯干护甲至满 SP").click();
    await rows.first().filter({hasText:/躯 4/}).waitFor();
    await quick.getByPlaceholder("伤害").fill("2");
    await quick.getByTitle("回复生命值").click();
    await rows.first().filter({hasText:"15/20"}).waitFor();
    await p.evaluate(async () => {
      const m = await import("/src/services/obrBridge.ts");
      const sheet = m.loadCharactersLocal().find(c => c.id === "preset_mook_booster");
      if (sheet.currentHp !== 20 || sheet.armor.bodySp !== 4) throw Error("template mutated");
      await m.updateRoomSyncData(d => ({...d,combat:{...d.combat,combatants:Object.keys(d.tokenLinks)
        .map(id => m.buildCombatantFromCharacter(sheet,{id,name:"守卫",visible:true}))}}));
    });
    await hud.locator(".hud-hp").first().filter({hasText:"15/20"}).waitFor();
    assert.deepEqual(await hud.locator(".hud-hp").allTextContents(),["15/20","20/20"]);
    await quick.setViewportSize({width:320,height:290});
    assert.ok(await quick.locator("fieldset").evaluate(e=>e.getBoundingClientRect().bottom <= innerHeight &&
      e.getBoundingClientRect().right <= innerWidth), "quick NPC controls fit popover");
    await quick.getByLabel("独立生命值").fill("7");
    await quick.getByText("仅修改此 Token").click();
    await rows.first().filter({hasText:"7/20"}).waitFor();
    await hud.locator(".hud-hp").first().filter({hasText:"7/20"}).waitFor();
    assert.deepEqual(await hud.locator(".hud-hp").allTextContents(),["7/20","20/20"]);
    await p.goto(url+"?tab=tokens");
    p.on("dialog", dialog => dialog.accept());
    await p.getByText("按角色卡同步先攻与地图").click();
    await p.getByText(/已按角色卡同步/).waitFor();
    await p.getByText(/独立 HP 7\/20/).first().waitFor();
    assert.deepEqual(errors, []);
    await context.close();
    console.log("PASS shared NPCs: sheet, popover, HUD, token panel, removal, healing and re-entry");
  }
} finally {
  await browser?.close();
  await server.close();
}
