import { applySheet, cardId, independentNpc, tokenVitals, setTokenVitals } from "../utils/linkedVitals";
import {advance} from "../utils/conditions"
import {recordChange,recordCard} from "../services/combat"
import { useCallback, useEffect, useRef, useState } from "react";
import OBR from "@owlbear-rodeo/sdk";
import {
  Combatant,
  DamageLocation,
  DamageResult,
  DiceRollRecord,
  RedCharacter,
  RedSuiteRoomData,
  RedSuiteRoomSyncData,
  SceneTokenInfo,
  TokenAuraConfig,
  TokenStatusId,
} from "../types/red";
import {
  appendDiceLogLocal,
  applyTimeStopOnScene,
  broadcastDiceRoll,
  buildCombatantFromCharacter,
  createDefaultRoomData,
  focusTokenOnMap,
  getSceneTokens, sceneTokensFrom,
  getSelectedSceneTokens,
  getStorageRoomId,
  getUniqueCombatantName,
  isObrAvailable,
  loadCharactersLocal,
  loadRoomData,
  loadRoomSyncData,
  mergeRoomSyncData,
  notifyUser,
  ROOM_META_KEY,
  saveCharactersLocal,
  saveDiceLogLocal,
  subscribeLocalBus,
  syncTokenOverlaysOnScene,
  updateRoomSyncData,
} from "../services/obrBridge";
import {
  applyRedDamage,
  calcMaxHp,
  rollRedInitiative,
  sortCombatants,
} from "../utils/redRules";

export function useRedSuite(watchTokens = true) {
  const [initFailed, setInitFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const [isObr, setIsObr] = useState(false);
  const [playerRole, setPlayerRole] = useState<"GM" | "PLAYER">(() => isObrAvailable() ? "PLAYER" : "GM");
  const [data, setData] = useState<RedSuiteRoomData>(createDefaultRoomData);
  const [sceneTokens, setSceneTokens] = useState<SceneTokenInfo[]>([]);
  const [lastLog, setLastLog] = useState<string>("");

  const dataRef = useRef<RedSuiteRoomData>(data);
  dataRef.current = data;

  /**
   * Update shared combat and Token state against the latest room metadata.
   */
  const commitSyncData = useCallback(
    async (
      updater: (prev: RedSuiteRoomSyncData, latestChars: RedCharacter[]) => RedSuiteRoomSyncData,
      shouldSyncOverlays = true
    ): Promise<RedSuiteRoomSyncData | null> => {
      try {
        if (OBR.isAvailable && await OBR.player.getRole() !== "GM") return null;
        const roomId = getStorageRoomId();
        let previous!: RedSuiteRoomSyncData;
        const savedSync = await updateRoomSyncData((prev) => {
          previous = prev;
          return updater(prev, loadCharactersLocal(roomId));
        });
        await recordChange(previous,savedSync).catch(console.warn);
        const hydrated: RedSuiteRoomData = {
          ...savedSync,
          characters: loadCharactersLocal(roomId),
          diceLog: dataRef.current.diceLog,
        };
        dataRef.current = hydrated;
        setData(hydrated);
        if (shouldSyncOverlays) {
          await syncTokenOverlaysOnScene(hydrated);
        }
        return savedSync;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.error("[RED Suite] Failed to save room sync data:", err);
        setLastLog(`同步房间数据失败：${msg}`);
        return null;
      }
    },
    []
  );

  /**
   * Persist GM character roster locally (per OBR room ID) with instant cross-iframe BroadcastChannel sync.
   * Keeps character sheets completely outside OBR's 16 kB room metadata cap!
   */
  const commitCharacters = useCallback(
    (updater: (prev: RedCharacter[]) => RedCharacter[]): RedCharacter[] => {
      const roomId = getStorageRoomId();
      const current = loadCharactersLocal(roomId);
      const nextChars = updater(current);
      if(!saveCharactersLocal(nextChars, roomId, true)) throw Error("本地空间不足，角色卡未保存。");
      const hydrated: RedSuiteRoomData = {
        ...dataRef.current,
        characters: nextChars,
      };
      dataRef.current = hydrated;
      setData(hydrated);
      return nextChars;
    },
    []
  );

  const refreshTokens = useCallback(async () => {
    const tokens = await getSceneTokens();
    setSceneTokens(tokens);
  }, []);

  useEffect(() => {
    let disposed = false;
    let cleanupFns: Array<() => void> = [];

    const subscribeLocal = () =>
      subscribeLocalBus((msg) => {
        const roomId = getStorageRoomId();
        if (msg.roomId !== roomId) return;
        if (msg.type === "characters") {
          setData((prev) => {
            const next = { ...prev, characters: msg.characters };
            dataRef.current = next;
            return next;
          });
        } else if (msg.type === "diceLog") {
          setData((prev) => {
            const next = { ...prev, diceLog: msg.diceLog };
            dataRef.current = next;
            return next;
          });
        } else if (msg.type === "room-sync") {
          setData((prev) => {
            const next: RedSuiteRoomData = {
              ...msg.syncData,
              characters: prev.characters,
              diceLog: prev.diceLog,
            };
            dataRef.current = next;
            return next;
          });
        }
      });

    const init = async () => {
      if (!isObrAvailable()) {
        setIsObr(false);
        setPlayerRole("GM");
        const initial = await loadRoomData();
        dataRef.current = initial;
        setData(initial);
        const tokens = watchTokens ? await getSceneTokens() : [];
        if (disposed) return;
        setSceneTokens(tokens);
        setReady(true);
        cleanupFns = [subscribeLocal()];
        return;
      }

      OBR.onReady(async () => {
        if (disposed) return;
        setIsObr(true);
        try {
          const role = await OBR.player.getRole();
          setPlayerRole(role);

          const initial = await loadRoomData();
          dataRef.current = initial;
          setData(initial);
          if (watchTokens) await refreshTokens();
          if (disposed) return;

          const unsubLocal = subscribeLocal();

          const unsubRoom = OBR.room.onMetadataChange((meta) => {
            const incoming = meta[ROOM_META_KEY] as Partial<RedSuiteRoomSyncData> | undefined;
            if (incoming) {
              const syncData = mergeRoomSyncData(incoming);
              setData((prev) => {
                const next: RedSuiteRoomData = {
                  ...syncData,
                  characters: prev.characters,
                  diceLog: prev.diceLog,
                };
                dataRef.current = next;
                return next;
              });
            }
          });

          const unsubPlayer = OBR.player.onChange((p) => {
            setPlayerRole(p.role);
          });

          cleanupFns = [unsubLocal, unsubRoom, unsubPlayer];
          // The background owns repainting. Floating windows only need token labels and visibility.
          if (watchTokens) cleanupFns.push(
            OBR.scene.onReadyChange(ready => {
              if (ready) void refreshTokens().catch(console.warn);
              else setSceneTokens([]);
            }),
            OBR.scene.items.onChange(items => {
              const next = sceneTokensFrom(items);
              setSceneTokens(prev => next.length === prev.length && next.every((t,i) => {
                const old = prev[i];
                return old.id===t.id && old.visible===t.visible && old.name===t.name &&
                  old.imageUrl===t.imageUrl && old.layer===t.layer;
              }) ? prev : next);
            })
          );
        } catch (err) {
          setInitFailed(true);
          console.warn("[RED Suite] OBR init warning:", err);
        } finally {
          setReady(true);
        }
      });
    };

    init().catch(() => { setInitFailed(true); setReady(true); });

    return () => {
      disposed = true;
      cleanupFns.forEach((fn) => fn());
    };
  }, [refreshTokens, watchTokens]);

  // --- Character Operations (Local GM Roster + Sync linked PCs in Combat/Overlays) ---
  const upsertCharacter = useCallback(
    async (char: RedCharacter) => {
      if (OBR.isAvailable && await OBR.player.getRole() !== "GM") return;
      const prior=loadCharactersLocal().find(c=>c.id===char.id)
      if(prior && prior.updatedAt>char.updatedAt && prior.currentLuck!==char.currentLuck)
        throw Error("幸运值已有变动，请重新打开角色卡，避免覆盖团队检定。")
      if (prior && prior.updatedAt > char.updatedAt && (prior.currentHp !== char.currentHp ||
          prior.armor.headSp !== char.armor.headSp || prior.armor.bodySp !== char.armor.bodySp))
        throw Error("生命或护甲已更新，请重新打开角色卡再修改。");
      if (prior && prior.updatedAt > char.updatedAt)
        throw Error("角色卡已有更新，请重新载入后再编辑。");
      const maxHp = calcMaxHp(char.stats.BODY, char.stats.WILL, char.maxHpOverride);
      const updatedChar = { ...char, currentHp: Math.min(maxHp, Math.max(0, char.currentHp)),
        updatedAt: Math.max(Date.now(), (prior?.updatedAt || 0) + 1) };

      const nextChars = commitCharacters((prevChars) => {
        const exists = prevChars.some((c) => c.id === updatedChar.id);
        return exists
          ? prevChars.map((c) => (c.id === updatedChar.id ? updatedChar : c))
          : [updatedChar, ...prevChars];
      });

      const state = await loadRoomSyncData({ migrateLegacy: false });
      if (state.combat.combatants.some(c => cardId(state, c) === char.id)) {
        const saved = await commitSyncData((prev, cards) => applySheet(prev, cards.find(c => c.id === char.id) || updatedChar));
        if (!saved) throw Error("本地已保存，房间同步失败。请在血条页重试同步。");
      } else {
        if (prior) await recordCard(prior, updatedChar, state).catch(console.warn);
        await syncTokenOverlaysOnScene({ ...dataRef.current, ...state, characters: nextChars });
      }
      setLastLog(`已保存角色卡：${updatedChar.handle}`);
    },
    [commitCharacters, commitSyncData]
  );

  const deleteCharacter = useCallback(
    async (charId: string) => {
      if (OBR.isAvailable && await OBR.player.getRole() !== "GM") return;
      commitCharacters((prevChars) => prevChars.filter((c) => c.id !== charId));

      const hasLinkOrComb =
        Object.values(dataRef.current.tokenLinks).includes(charId) ||
        dataRef.current.combat.combatants.some((c) => c.characterId === charId);

      if (hasLinkOrComb) {
        await commitSyncData((prev) => {
          const nextLinks = { ...prev.tokenLinks };
          for (const [tid, cid] of Object.entries(nextLinks)) {
            if (cid === charId) delete nextLinks[tid];
          }
          return {
            ...prev,
            tokenLinks: nextLinks,
            combat: {
              ...prev.combat,
              combatants: prev.combat.combatants.map((c) =>
                c.characterId === charId ? { ...c, characterId: undefined } : c
              ),
            },
          };
        });
      }
    },
    [commitCharacters, commitSyncData]
  );

  const importCharacters = useCallback(
    async (incoming: RedCharacter[]) => {
      if (OBR.isAvailable && await OBR.player.getRole() !== "GM") return;
      commitCharacters((prevChars) => [...incoming, ...prevChars]);
      setLastLog(`成功导入 ${incoming.length} 张赛博朋克红角色卡`);
      await notifyUser(`成功导入 ${incoming.length} 张角色卡`, "SUCCESS");
    },
    [commitCharacters]
  );

  // --- Token Link Operations ---
  const linkTokenToCharacter = useCallback(
    async (tokenId: string, characterId: string | null) => {
      await commitSyncData((prev, latestChars) => {
        const tokenLinks = { ...prev.tokenLinks };
        if (characterId) {
          tokenLinks[tokenId] = characterId;
        } else {
          delete tokenLinks[tokenId];
        }

        const char = characterId
          ? latestChars.find((c) => c.id === characterId)
          : undefined;

        const combatants = prev.combat.combatants.map((comb) => {
          if (comb.tokenId !== tokenId || (char && prev.tokenLinks[tokenId] === char.id && comb.characterId === char.id)) return comb;
          if (!char) return { ...comb, characterId: undefined };
          const maxHp = calcMaxHp(char.stats.BODY, char.stats.WILL, char.maxHpOverride);
          return {
            ...comb,
            characterId: char.id,
            ref: char.stats.REF,
            currentHp: char.currentHp,
            maxHp,
            headSp: char.armor.headSp,
            headMaxSp: char.armor.headMaxSp,
            bodySp: char.armor.bodySp,
            bodyMaxSp: char.armor.bodyMaxSp,
            isNpc: Boolean(char.isNpc),
          };
        });

        return {
          ...prev,
          tokenLinks,
          combat: { ...prev.combat, combatants },
        };
      });
    },
    [commitSyncData]
  );

  // --- Combat & Initiative Operations (1d10 + REF simplified) ---
  const addSelectedTokensToCombat = useCallback(async () => {
    const selected = await getSelectedSceneTokens();
    if (selected.length === 0) {
      setLastLog("请先在地图上选中至少一个 Token");
      await notifyUser("请先在地图上选中 Token", "WARNING");
      return;
    }

    let addedCount = 0;
    const saved = await commitSyncData((prev, latestChars) => {
      const existingTokenIds = new Set(
        prev.combat.combatants.map((c) => c.tokenId).filter(Boolean)
      );
      const nextCombatants = [...prev.combat.combatants];

      for (const tok of selected) {
        if (existingTokenIds.has(tok.id)) continue;
        const charId = prev.tokenLinks[tok.id];
        const char = latestChars.find((c) => c.id === charId);
        const uniqueName = getUniqueCombatantName(
          tok.name,
          nextCombatants.map((c) => c.name)
        );
        const namedTok = { ...tok, name: uniqueName };
        if (char) {
          const rolled = rollRedInitiative(char.stats.REF);
          nextCombatants.push(buildCombatantFromCharacter(char, namedTok, rolled));
        } else {
          const rolled = rollRedInitiative(6);
          nextCombatants.push({
            id: tok.id,
            tokenId: tok.id,
            name: uniqueName,
            ref: 6,
            roll: rolled.roll,
            initiative: rolled.total,
            currentHp: 35,
            maxHp: 35,
            headSp: 11,
            headMaxSp: 11,
            bodySp: 11,
            bodyMaxSp: 11,
            hidden: !tok.visible,
            isNpc: false,
          });
        }
        existingTokenIds.add(tok.id);
        addedCount++;
      }

      return {
        ...prev,
        combat: {
          ...prev.combat,
          combatants: sortCombatants(nextCombatants),
        },
      };
    });

    if (!saved) return;
    if (addedCount > 0) {
      setLastLog(`已将 ${addedCount} 个地图 Token 加入战斗并投掷 1d10+REF 先攻`);
    } else {
      setLastLog("选中的 Token 已在战斗列表中");
    }
  }, [commitSyncData]);

  /**
   * Add a specific map Token (whether linked to a character sheet or unbound) into combat.
   * If already in combat, re-rolls its 1d10+REF initiative in place.
   */
  const addTokenToCombat = useCallback(
    async (tok: SceneTokenInfo) => {
      let actionLabel = "加入战斗";
      const saved = await commitSyncData((prev, latestChars) => {
        const charId = prev.tokenLinks[tok.id];
        const char = latestChars.find((c) => c.id === charId);
        const existing = prev.combat.combatants.find((c) => c.tokenId === tok.id);

        if (existing) {
          actionLabel = "重投先攻";
          const ref = char ? char.stats.REF : existing.ref;
          const rolled = rollRedInitiative(ref);
          const updated = prev.combat.combatants.map((c) =>
            c.id === existing.id
              ? { ...c, ref, roll: rolled.roll, initiative: rolled.total }
              : c
          );
          return {
            ...prev,
            combat: { ...prev.combat, combatants: sortCombatants(updated) },
          };
        }

        const uniqueName = getUniqueCombatantName(
          tok.name,
          prev.combat.combatants.map((c) => c.name)
        );
        const namedTok = { ...tok, name: uniqueName };
        const nextComb: Combatant = char
          ? buildCombatantFromCharacter(char, namedTok, rollRedInitiative(char.stats.REF))
          : (() => {
              const rolled = rollRedInitiative(6);
              return {
                id: tok.id,
                tokenId: tok.id,
                name: uniqueName,
                ref: 6,
                roll: rolled.roll,
                initiative: rolled.total,
                currentHp: 35,
                maxHp: 35,
                headSp: 11,
                headMaxSp: 11,
                bodySp: 11,
                bodyMaxSp: 11,
                hidden: !tok.visible,
                isNpc: false,
              };
            })();

        return {
          ...prev,
          combat: {
            ...prev.combat,
            combatants: sortCombatants([...prev.combat.combatants, nextComb]),
          },
        };
      });

      if (saved) {
        setLastLog(`${tok.name} 已${actionLabel} (1d10 + REF)`);
      }
    },
    [commitSyncData]
  );

  const addCharacterToCombat = useCallback(
    async (char: RedCharacter, specificToken?: SceneTokenInfo) => {
      const saved = await commitSyncData((prev) => {
        let token = specificToken;
        if (!token) {
          const existingTokenIds = new Set(
            prev.combat.combatants.map((c) => c.tokenId).filter(Boolean)
          );
          const linkedTokenIds = Object.entries(prev.tokenLinks)
            .filter(([, cid]) => cid === char.id)
            .map(([tid]) => tid);
          const freeTid = linkedTokenIds.find((tid) => !existingTokenIds.has(tid));
          if (freeTid) {
            token = sceneTokens.find((t) => t.id === freeTid);
          }
        }

        const rolled = rollRedInitiative(char.stats.REF);
        const otherCombatants = token
          ? prev.combat.combatants.filter((c) => c.tokenId !== token!.id)
          : prev.combat.combatants;
        const uniqueName = getUniqueCombatantName(
          token ? token.name : char.handle,
          otherCombatants.map((c) => c.name)
        );
        const comb = buildCombatantFromCharacter(
          char,
          token ? { ...token, name: uniqueName } : undefined,
          rolled
        );
        if (!token) comb.name = uniqueName;

        return {
          ...prev,
          combat: {
            ...prev.combat,
            combatants: sortCombatants([...otherCombatants, comb]),
          },
        };
      });

      if (saved) {
        setLastLog(`${specificToken?.name || char.handle} 加入战斗 (1d10 + REF ${char.stats.REF})`);
      }
    },
    [commitSyncData, sceneTokens]
  );

  const addAllCharactersToCombat = useCallback(
    async (chars: RedCharacter[]) => {
      if (chars.length === 0) return;
      const saved = await commitSyncData((prev) => {
        const nextCombatants = [...prev.combat.combatants];
        const existingCharIds = new Set(
          nextCombatants.map((c) => c.characterId).filter(Boolean)
        );
        const existingTokenIds = new Set(
          nextCombatants.map((c) => c.tokenId).filter(Boolean)
        );

        for (const char of chars) {
          if (existingCharIds.has(char.id)) continue;
          const linkedTid = Object.entries(prev.tokenLinks).find(
            ([tid, cid]) => cid === char.id && !existingTokenIds.has(tid)
          )?.[0];
          const tok = linkedTid
            ? sceneTokens.find((t) => t.id === linkedTid)
            : undefined;
          const rolled = rollRedInitiative(char.stats.REF);
          const uniqueName = getUniqueCombatantName(
            tok ? tok.name : char.handle,
            nextCombatants.map((c) => c.name)
          );
          const comb = buildCombatantFromCharacter(
            char,
            tok ? { ...tok, name: uniqueName } : undefined,
            rolled
          );
          if (!tok) comb.name = uniqueName;
          nextCombatants.push(comb);
          existingCharIds.add(char.id);
          if (tok) existingTokenIds.add(tok.id);
        }

        return {
          ...prev,
          combat: {
            ...prev.combat,
            combatants: sortCombatants(nextCombatants),
          },
        };
      });

      if (saved) {
        setLastLog(`已批量将 ${chars.length} 名角色加入顶部先攻栏`);
      }
    },
    [commitSyncData, sceneTokens]
  );

  const addAllSceneTokensToCombat = useCallback(async () => {
    const tokens = await getSceneTokens();
    if (tokens.length === 0) return;
    let addedCount = 0;
    const saved = await commitSyncData((prev, latestChars) => {
      const existingTokenIds = new Set(
        prev.combat.combatants.map((c) => c.tokenId).filter(Boolean)
      );
      const nextCombatants = [...prev.combat.combatants];
      for (const tok of tokens) {
        if (existingTokenIds.has(tok.id)) continue;
        const charId = prev.tokenLinks[tok.id];
        const char = latestChars.find((c) => c.id === charId);
        const uniqueName = getUniqueCombatantName(
          tok.name,
          nextCombatants.map((c) => c.name)
        );
        const namedTok = { ...tok, name: uniqueName };
        if (char) {
          const rolled = rollRedInitiative(char.stats.REF);
          nextCombatants.push(buildCombatantFromCharacter(char, namedTok, rolled));
        } else {
          const rolled = rollRedInitiative(6);
          nextCombatants.push({
            id: tok.id,
            tokenId: tok.id,
            name: uniqueName,
            ref: 6,
            roll: rolled.roll,
            initiative: rolled.total,
            currentHp: 35,
            maxHp: 35,
            headSp: 11,
            headMaxSp: 11,
            bodySp: 11,
            bodyMaxSp: 11,
            hidden: !tok.visible,
            isNpc: false,
          });
        }
        existingTokenIds.add(tok.id);
        addedCount++;
      }
      return {
        ...prev,
        combat: { ...prev.combat, combatants: sortCombatants(nextCombatants) },
      };
    });
    if (saved) {
      setLastLog(
        addedCount > 0
          ? `已将 ${addedCount} 个场景 Token 加入顶部先攻栏`
          : "场景全部 Token 均已在先攻栏中"
      );
    }
  }, [commitSyncData]);

  const rollAllInitiatives = useCallback(async () => {
    const saved = await commitSyncData((prev) => {
      const rolled = prev.combat.combatants.map((c) => {
        const res = rollRedInitiative(c.ref);
        return {
          ...c,
          roll: res.roll,
          initiative: res.total,
        };
      });
      return {
        ...prev,
        combat: {
          ...prev.combat,
          turnIndex: 0,
          combatants: sortCombatants(rolled),
        },
      };
    });
    if (saved) {
      setLastLog("已为全员重新投掷赛博朋克红先攻 (1d10 + REF)");
    }
  }, [commitSyncData]);

  const rollSingleInitiative = useCallback(
    async (combatantId: string) => {
      let summary = "";
      const saved = await commitSyncData((prev) => {
        const next = prev.combat.combatants.map((c) => {
          if (c.id !== combatantId) return c;
          const res = rollRedInitiative(c.ref);
          summary = `${c.name} 先攻: 1d10(${res.roll}) + REF(${res.ref}) = ${res.total}`;
          return { ...c, roll: res.roll, initiative: res.total };
        });
        return {
          ...prev,
          combat: { ...prev.combat, combatants: sortCombatants(next) },
        };
      });
      if (saved && summary) setLastLog(summary);
    },
    [commitSyncData]
  );

  const adjustNpc = useCallback(async (token: string, id: string,
    action: { kind: "damage"; raw: number; location: DamageLocation; ap: boolean } |
      { kind: "heal"; amount: number } | { kind: "repair" } | { kind: "hp"; value: number }) => {
    const saved = await commitSyncData((d, cards) => {
      const sheet = cards.find(c => c.id === id);
      const entry = d.combat.combatants.find(c => c.tokenId === token);
      if (!sheet?.isNpc || (d.tokenLinks[token] || entry?.characterId) !== id || !independentNpc(d, id))
        throw Error("NPC 绑定发生变化，请刷新后重试。");
      const v = tokenVitals(d, token, sheet);
      if (action.kind === "heal") return setTokenVitals(d, token, { ...v, currentHp: Math.min(v.maxHp, v.currentHp + action.amount) });
      if (action.kind === "repair") return setTokenVitals(d, token, { ...v, headSp: v.headMaxSp, bodySp: v.bodyMaxSp });
      if (action.kind === "hp") return setTokenVitals(d, token, { ...v, currentHp: Math.max(0, Math.min(v.maxHp, action.value)) });
      const result = applyRedDamage({ ...v, location: action.location, rawDamage: action.raw, armorPiercing: action.ap });
      return setTokenVitals(d, token, { currentHp: result.newHp,
        headSp: action.location === "head" ? result.spAfter : v.headSp,
        bodySp: action.location === "body" ? result.spAfter : v.bodySp });
    });
    if (!saved) throw Error("未能同步这个 NPC，请检查房间权限、绑定和存储空间。");
  }, [commitSyncData]);

  const syncSheets = useCallback(async () => {
    const saved = await commitSyncData((state, cards) =>
      cards.reduce((d, card) => applySheet(d, card), state));
    if (saved) setLastLog("已按角色卡同步先攻与地图，共用模板的 NPC 保留独立血量。");
  }, [commitSyncData]);

  const updateCombatant = useCallback(
    async (combatantId: string, patch: Partial<Combatant>, resort = false) => {
      const changesVitals = patch.currentHp !== undefined || patch.headSp !== undefined || patch.bodySp !== undefined;

      if (changesVitals) {
        const d = await loadRoomSyncData({ migrateLegacy: false });
        const entry = d.combat.combatants.find(c => c.id === combatantId);
        if (!entry) return;
        const sheet = loadCharactersLocal().find(ch => ch.id === cardId(d, entry));
        if (sheet && !(sheet.isNpc && independentNpc(d, sheet.id))) {
          await upsertCharacter({ ...sheet, currentHp: patch.currentHp ?? sheet.currentHp,
            armor: { ...sheet.armor, headSp: patch.headSp ?? sheet.armor.headSp,
              bodySp: patch.bodySp ?? sheet.armor.bodySp } });
          return;
        }
      }
      await commitSyncData((prev) => {
        const activeId = prev.combat.active ? prev.combat.combatants[prev.combat.turnIndex]?.id : undefined;
        let combatants = prev.combat.combatants.map(c => c.id === combatantId ? { ...c, ...patch } : c);

        if (resort) {
          combatants = sortCombatants(combatants);
        }

        const nextTurnIndex = activeId
          ? Math.max(0, combatants.findIndex((c) => c.id === activeId))
          : prev.combat.turnIndex;

        return {
          ...prev,
          combat: { ...prev.combat, turnIndex: nextTurnIndex, combatants },
        };
      });

    },
    [commitSyncData, upsertCharacter]
  );

  const reorderCombatants = useCallback(
    async (fromId: string, toId: string) => {
      if (fromId === toId) return;
      await commitSyncData((prev) => {
        const list = [...prev.combat.combatants];
        const fromIdx = list.findIndex((c) => c.id === fromId);
        const toIdx = list.findIndex((c) => c.id === toId);
        if (fromIdx < 0 || toIdx < 0) return prev;

        const activeId = prev.combat.active
          ? list[prev.combat.turnIndex]?.id
          : undefined;

        const [moved] = list.splice(fromIdx, 1);
        list.splice(toIdx, 0, moved);

        const nextTurnIndex = activeId
          ? Math.max(0, list.findIndex((c) => c.id === activeId))
          : prev.combat.turnIndex;

        return {
          ...prev,
          combat: { ...prev.combat, turnIndex: nextTurnIndex, combatants: list },
        };
      }, false);
    },
    [commitSyncData]
  );

  const moveCombatantBy = useCallback(
    async (combatantId: string, delta: -1 | 1) => {
      await commitSyncData((prev) => {
        const list = [...prev.combat.combatants];
        const idx = list.findIndex((c) => c.id === combatantId);
        const targetIdx = idx + delta;
        if (idx < 0 || targetIdx < 0 || targetIdx >= list.length) return prev;

        const activeId = prev.combat.active
          ? list[prev.combat.turnIndex]?.id
          : undefined;

        const [moved] = list.splice(idx, 1);
        list.splice(targetIdx, 0, moved);

        const nextTurnIndex = activeId
          ? Math.max(0, list.findIndex((c) => c.id === activeId))
          : prev.combat.turnIndex;

        return {
          ...prev,
          combat: { ...prev.combat, turnIndex: nextTurnIndex, combatants: list },
        };
      }, false);
    },
    [commitSyncData]
  );

  const removeCombatant = useCallback(
    async (combatantId: string) => {
      await commitSyncData((prev) => {
        const nextList = prev.combat.combatants.filter((c) => c.id !== combatantId);
        const nextTurn =
          nextList.length === 0 ? 0 : Math.min(prev.combat.turnIndex, nextList.length - 1);
        return {
          ...prev,
          combat: {
            ...prev.combat,
            turnIndex: nextTurn,
            combatants: nextList,
          },
        };
      });
    },
    [commitSyncData]
  );

  const startOrEndCombat = useCallback(async () => {
    let focusId: string | undefined;
    const saved = await commitSyncData((prev) => {
      if (prev.combat.active) {
        return {
          ...prev,
          combat: { ...prev.combat, active: false, round: 1, turnIndex: 0 },
        };
      }
      const sorted = sortCombatants(prev.combat.combatants);
      focusId = sorted[0]?.tokenId;
      return {
        ...prev,
        combat: {
          ...prev.combat,
          active: true,
          round: 1,
          turnIndex: 0,
          combatants: sorted,
        },
      };
    }, false);
    if (saved && focusId && saved.settings.autoCenterCamera) {
      await focusTokenOnMap(focusId);
    }
  }, [commitSyncData]);

  const stepTurn = useCallback(
    async (delta: 1 | -1) => {
      let focusId: string | undefined;
      const saved = await commitSyncData((prev) => {
        const list = prev.combat.combatants;
        if (list.length === 0) return prev;

        let nextTurn = prev.combat.turnIndex + delta;
        let nextRound = prev.combat.round;

        if (nextTurn >= list.length) {
          nextTurn = 0;
          nextRound += 1;
        } else if (nextTurn < 0) {
          nextTurn = list.length - 1;
          nextRound = Math.max(1, nextRound - 1);
        }

        focusId = list[nextTurn]?.tokenId;
        return {
          ...(delta>0?advance(prev,nextTurn,nextRound):prev),
          combat: {
            ...prev.combat,
            active: true,
            round: nextRound,
            turnIndex: nextTurn,
          },
        };
      });
      if (saved && focusId && saved.settings.autoCenterCamera) {
        await focusTokenOnMap(focusId);
      }
    },
    [commitSyncData]
  );

  const applyDamageToCombatant = useCallback(
    async (
      combatantId: string,
      rawDamage: number,
      location: DamageLocation,
      armorPiercing: boolean
    ): Promise<DamageResult | null> => {
      const target = dataRef.current.combat.combatants.find((c) => c.id === combatantId);
      if (!target) return null;

      const result = applyRedDamage({
        rawDamage,
        location,
        armorPiercing,
        currentHp: target.currentHp,
        headSp: target.headSp,
        bodySp: target.bodySp,
      });

      await updateCombatant(combatantId, {
        currentHp: result.newHp,
        headSp: location === "head" ? result.spAfter : target.headSp,
        bodySp: location === "body" ? result.spAfter : target.bodySp,
      });

      setLastLog(`${target.name}: ${result.summary}`);
      return result;
    },
    [updateCombatant]
  );

  const applyDamageToCharacter = useCallback(
    async (
      characterId: string,
      rawDamage: number,
      location: DamageLocation,
      armorPiercing: boolean
    ): Promise<DamageResult | null> => {
      const target = loadCharactersLocal(getStorageRoomId()).find(
        (c) => c.id === characterId
      );
      if (!target) return null;

      const result = applyRedDamage({
        rawDamage,
        location,
        armorPiercing,
        currentHp: target.currentHp,
        headSp: target.armor.headSp,
        bodySp: target.armor.bodySp,
      });

      await upsertCharacter({
        ...target,
        currentHp: result.newHp,
        armor: {
          ...target.armor,
          headSp: location === "head" ? result.spAfter : target.armor.headSp,
          bodySp: location === "body" ? result.spAfter : target.armor.bodySp,
        },
      });

      setLastLog(`${target.handle}: ${result.summary}`);
      return result;
    },
    [upsertCharacter]
  );

  const clearCombatants = useCallback(async () => {
    const saved = await commitSyncData((prev) => ({
      ...prev,
      combat: {
        active: false,
        round: 1,
        turnIndex: 0,
        combatants: [],
      },
    }));
    if (saved) setLastLog("已清空战斗先攻列表");
  }, [commitSyncData]);

  const toggleTokenBarVisibility = useCallback(
    async (tokenId: string) => {
      await commitSyncData((prev) => {
        const list = prev.settings.hiddenBarTokenIds || [];
        const exists = list.includes(tokenId);
        const nextHidden = exists
          ? list.filter((id) => id !== tokenId)
          : [...list, tokenId];
        return {
          ...prev,
          settings: {
            ...prev.settings,
            hiddenBarTokenIds: nextHidden,
          },
        };
      });
    },
    [commitSyncData]
  );

  const updateSettings = useCallback(
    async (patch: Partial<RedSuiteRoomData["settings"]>) => {
      await commitSyncData((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    [commitSyncData]
  );

  const recordDiceRoll = useCallback(async (record: DiceRollRecord) => {
    const nextLog = appendDiceLogLocal(record, getStorageRoomId());
    setData((prev) => {
      const next = { ...prev, diceLog: nextLog };
      dataRef.current = next;
      return next;
    });
    await broadcastDiceRoll(record);
    setLastLog(`${record.rollerName} · ${record.label}: ${record.detail}`);
  }, []);

  const clearDiceLog = useCallback(async () => {
    saveDiceLogLocal([], getStorageRoomId(), true);
    setData((prev) => {
      const next = { ...prev, diceLog: [] };
      dataRef.current = next;
      return next;
    });
  }, []);

  const updateTokenAura = useCallback(
    async (tokenId: string, config: TokenAuraConfig | null) => {
      await commitSyncData((prev) => {
        const nextAuras = { ...(prev.tokenAuras || {}) };
        if (!config || !config.enabled) {
          delete nextAuras[tokenId];
        } else {
          nextAuras[tokenId] = config;
        }
        return { ...prev, tokenAuras: nextAuras };
      });
    },
    [commitSyncData]
  );

  const toggleTimeStop = useCallback(async () => {
    let nextActive = false;
    const saved = await commitSyncData((prev) => {
      nextActive = !prev.settings.timeStop;
      return {
        ...prev,
        settings: { ...prev.settings, timeStop: nextActive },
      };
    }, false);
    if (saved) {
      await applyTimeStopOnScene(nextActive);
      setLastLog(nextActive ? "已开启时停（锁定角色 Token）" : "已解除时停");
    }
  }, [commitSyncData]);

  const clearTokenStatuses = useCallback(async(tokenId:string)=>{
    await commitSyncData(prev=>{
      const timers={...prev.timers},tokenStatuses={...prev.tokenStatuses}
      delete timers[tokenId];delete tokenStatuses[tokenId]
      return {...prev,timers,tokenStatuses}
    })
  },[commitSyncData])

  const toggleTokenStatus = useCallback(
    async (tokenId: string, status: TokenStatusId, duration=0) => {
      await commitSyncData((prev) => {
        const current = prev.tokenStatuses?.[tokenId] || [];
        const exists = current.includes(status);
        const nextList = exists
          ? current.filter((s) => s !== status)
          : [...current, status];
        const nextStatuses = { ...(prev.tokenStatuses || {}) };
        if (nextList.length === 0) {
          delete nextStatuses[tokenId];
        } else {
          nextStatuses[tokenId] = nextList;
        }
        const timers=structuredClone(prev.timers||{})
        const map=timers[tokenId] ||= {}
        if(!exists && duration)map[status]=duration
        else delete map[status]
        if(!Object.keys(map).length)delete timers[tokenId]
        return { ...prev, tokenStatuses: nextStatuses,timers };
      });
    },
    [commitSyncData]
  );

  return {
    initFailed, ready,
    isObr,
    playerRole,
    data,
    sceneTokens,
    lastLog,
    setLastLog,
    refreshTokens,
    upsertCharacter,
    deleteCharacter,
    importCharacters,
    linkTokenToCharacter,
    addSelectedTokensToCombat,
    addTokenToCombat,
    addCharacterToCombat,
    addAllCharactersToCombat,
    addAllSceneTokensToCombat,
    rollAllInitiatives,
    rollSingleInitiative,
    adjustNpc,
    syncSheets,
    updateCombatant,
    reorderCombatants,
    moveCombatantBy,
    removeCombatant,
    clearCombatants,
    toggleTokenBarVisibility,
    startOrEndCombat,
    stepTurn,
    applyDamageToCombatant,
    applyDamageToCharacter,
    updateSettings,
    recordDiceRoll,
    clearDiceLog,
    updateTokenAura,
    clearTokenStatuses,
    toggleTokenStatus,
    toggleTimeStop,
    focusTokenOnMap,
  };
}
