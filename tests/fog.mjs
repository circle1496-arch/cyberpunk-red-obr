import assert from "node:assert/strict";
export async function testFog(p,url) {
  const wasm = [];
  p.on("request", req => { if(req.url().includes(".wasm") && req.resourceType() === "fetch") wasm.push(req.url()); });
  await p.goto(url);
  await p.waitForSelector(".roster-card");
  assert.equal(wasm.length,0);
  await p.evaluate(async () => {
    const sdk = await import(performance.getEntriesByType("resource").find(x=>x.name.includes("owlbear-rodeo_sdk.js")).name);
    const obr = sdk.default;
    Object.defineProperty(obr.player,"id",{value:"tester"});
    const {ensureWindow,installRuntime,fogKey} = await import("/src/services/runtime.ts");
    let count = 0;
    obr.popover.getWidth = async () => undefined;
    if (!await ensureWindow("test",async compact=>{count++; return compact;}) || count!==3) throw Error("retry");
    obr.popover.getWidth = async () => 400;
    if (!await ensureWindow("test",async()=>false,true)) throw Error("duplicate window");
    const key = "rodeo.owlbear.dynamic-fog/";
    const wall = sdk.buildLine().startPosition({x:0,y:0}).endPosition({x:800,y:0}).strokeWidth(10).layer("FOG").build();
    const lamp = sdk.buildShape().shapeType("CIRCLE").build();
    lamp.metadata[key+"light"] = {attenuationRadius:600,outerAngle:60,innerAngle:45,lightType:"PRIMARY"};
    const items = [wall,lamp];
    const local = new Map(), modes = new Map(), menus = new Map(), subs = new Set();
    const t = window.fogTest = {items,local,modes,menus,subs,enabled:false,role:"GM",report:{}, key,updates:0};
    const listen = (set,cb) => {set.add(cb);return ()=>set.delete(cb)};
    let n=0;
    t.emit = () => {
      wall.lastModified = new Date(1700000000000 + ++n).toISOString();
      for(const cb of subs) cb(structuredClone(items));
    };
    Object.assign(obr.scene,{isReady:async()=>true,getMetadata:async()=>({[fogKey]:t.enabled}),
      onMetadataChange:cb=>t.change=cb,onReadyChange:cb=>t.ready=cb});
    Object.assign(obr.player,{getRole:async()=>t.role,onChange:cb=>t.player=cb});
    Object.assign(obr.broadcast,{onMessage:cb=>{},sendMessage:async(_,d)=>{t.report=d.report}});
    Object.assign(obr.scene.items,{getItems:async ids=>structuredClone(items.filter(i=>!ids||ids.includes(i.id))),
      updateItems:async(_,fn)=>{fn([wall]);t.emit()},onChange:cb=>listen(subs,cb)});
    Object.assign(obr.scene.local,{
      addItems:async a=>{for(const i of a)local.set(i.id,i)},
      deleteItems:async ids=>{for(const id of ids)local.delete(id)},
      updateItems:async(ids,fn)=>{t.updates++;fn(ids.map(id=>local.get(id)).filter(Boolean))}
    });
    Object.assign(obr.tool,{createMode:async m=>modes.set(m.id,m),removeMode:async id=>modes.delete(id),
      onToolChange:cb=>{t.tool=cb;return ()=>t.tool=null},getActiveTool:async()=>"rodeo.owlbear.tool/fog"});
    Object.assign(obr.contextMenu,{create:async m=>menus.set(m.id,m),remove:async id=>menus.delete(id)});
    installRuntime();
  });
  await p.waitForFunction(()=>window.fogTest.report.动态雾==="关闭");
  assert.equal(wasm.length,0);
  await p.evaluate(()=>{const t=window.fogTest;t.enabled=true;t.change()});
  await p.waitForFunction(()=>window.fogTest.report.动态雾==="已启动"||window.fogTest.report.动态雾?.includes("异常"));
  assert.equal(await p.evaluate(()=>window.fogTest.report.动态雾),"已启动");
  await p.evaluate(async()=>{
    const t=window.fogTest;
    const check=(v,m)=>{if(!v)throw Error(m)};
    const of=type=>[...t.local.values()].filter(i=>i.type===type);
    const settle=()=>new Promise(r=>setTimeout(r,5));
    check(t.subs.size===1 && t.modes.size===2 && t.menus.size===2,"registration");
    check(of("LIGHT").length===2 && of("WALL").length===1 && of("WALL")[0].blocking,"native items");
    const before=t.updates;
    const unrelated=Array.from({length:500},(_,i)=>({id:"npc-"+i,metadata:{},layer:"CHARACTER"}));
    for(let i=0;i<100;i++) {
      t.items[1].position.x=i;
      t.items[1].lastModified=new Date(1800000000000+i).toISOString();
      for(const fn of t.subs)fn([...structuredClone(t.items),...unrelated]);
    }
    await settle();
    check(t.updates===before,"no patch for attached light drags");
    const tool=t.modes.get("com.redsuite.obr/door-mode");
    const event=x=>({target:t.items[0],pointerPosition:{x,y:0}});
    await tool.onToolDragStart({},event(200));
    await tool.onToolDragMove({},event(500));
    await tool.onToolDragEnd();
    await settle();
    check(t.items[0].metadata[t.key+"doors"]?.length===1,"drag door");
    const target=of("BILLBOARD").find(i=>t.key+"door-index" in i.metadata);
    check(target,"door handle");
    for(let i=0;i<20;i++){
      await tool.onToolClick({},{target});
      await settle();
      check(of("WALL").length===(i%2?1:2),"door geometry "+i);
    }
    await tool.onToolDoubleClick({},{target});
    await settle();
    check(!t.items[0].metadata[t.key+"doors"].length,"delete door");
    t.tool("other");
    await settle();
    check(!of("BILLBOARD").length,"hide controls");
    t.role="PLAYER";t.player({role:t.role});
  });
  await p.waitForFunction(()=>fogTest.modes.size===0 && fogTest.local.size===3);
  await p.evaluate(()=>{fogTest.enabled=false;fogTest.change()});
  await p.waitForFunction(()=>!fogTest.subs.size&&!fogTest.local.size&&!fogTest.menus.size);
  await p.evaluate(()=>{fogTest.enabled=true;fogTest.change()});
  await p.waitForFunction(()=>fogTest.subs.size===1&&fogTest.local.size===3);
  await p.evaluate(()=>fogTest.ready(false));
  await p.waitForFunction(()=>!fogTest.subs.size&&!fogTest.local.size);
  assert.equal(wasm.length,1);
  await p.close();
  console.log("PASS native fog, real WASM, GM/player, door drag/toggle/delete, teardown, lazy loading and HUD retry");
}
