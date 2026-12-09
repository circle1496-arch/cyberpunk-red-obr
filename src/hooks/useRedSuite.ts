import { useCallback, useEffect, useRef, useState } from "react";
import OBR from "@owlbear-rodeo/sdk";
import {
  Combatant,
  DamageLocation,
  DamageResult,
  DiceRollRecord,
  RedCharacter,
  RedSuiteRoomData,
  SceneTokenInfo,
  TokenAuraConfig,
  TokenStatusId,
} from "../types/red";
import {
  applyTimeStopOnScene,
  broadcastDiceRoll,
  buildCombatantFromCharacter,
  createDefaultRoomData,
  focusTokenOnMap,
  getSceneTokens,
  getSelectedSceneTokens,
  getUniqueCombatantName,
  isObrAvailable,
  loadRoomData,
  mergeRoomData,
  notifyUser,
  ROOM_META_KEY,
  saveRoomData,
  syncTokenOverlaysOnScene,
} from "../services/obrBridge";
import {
  applyRedDamage,
  calcMaxHp,
  rollRedInitiative,
  sortCombatants,
} from "../utils/redRules";

export function useRedSuite() {
  const [ready, setReady] = useState(false);
  const [isObr, setIsObr] = useState(false);
  const [playerRole, setPlayerRole] = useState<"GM" | "PLAYER">("GM");
  const [data, setData] = useState<RedSuiteRoomData>(createDefaultRoomData);
  const [sceneTokens, setSceneTokens] = useState<SceneTokenInfo[]>([]);
  const [lastLog, setLastLog] = useState<string>("");

  const dataRef = useRef<RedSuiteRoomData>(data);
  dataRef.current = data;

  const commitData = useCallback(async (updater: (prev: RedSuiteRoomData) => RedSuiteRoomData) => {
    const next = updater(dataRef.current);
    dataRef.current = next;
    setData(next);
    await saveRoomData(next);
    await syncTokenOverlaysOnScene(next);
  }, []);

  const refreshTokens = useCallback(async () => {
    const tokens = await getSceneTokens();
    setSceneTokens(tokens);
  }, []);

  useEffect(() => {
    let cleanupFns: Array<() => void> = [];

    const init = async () => {
      if (!isObrAvailable()) {
        setIsObr(false);
        setPlayerRole("GM");
        const initial = await loadRoomData();
        setData(initial);
        const tokens = await getSceneTokens();
        setSceneTokens(tokens);
        setReady(true);
        const onLocalSync = (e: Event) => {
          const detail = (e as CustomEvent<RedSuiteRoomData>).detail;
          if (detail) {
            dataRef.current = detail;
            setData(detail);
          }
        };
        window.addEventListener("red-suite-local-sync", onLocalSync);
        cleanupFns = [() => window.removeEventListener("red-suite-local-sync", onLocalSync)];
        return;
      }

      OBR.onReady(async () => {
        setIsObr(true);
        try {
          const role = await OBR.player.getRole();
          setPlayerRole(role);

          const initial = await loadRoomData();
          dataRef.current = initial;
          setData(initial);
          await refreshTokens();
          await syncTokenOverlaysOnScene(initial);

          const unsubRoom = OBR.room.onMetadataChange((meta) => {
            const incoming = meta[ROOM_META_KEY] as Partial<RedSuiteRoomData> | undefined;
            if (incoming) {
              const merged = mergeRoomData(incoming);
              dataRef.current = merged;
              setData(merged);
            }
          });

          const unsubPlayer = OBR.player.onChange((p) => {
            setPlayerRole(p.role);
          });

          const unsubSceneReady = OBR.scene.onReadyChange(async (sceneReady) => {
            if (sceneReady) {
              await refreshTokens();
              await syncTokenOverlaysOnScene(dataRef.current);
            } else {
              setSceneTokens([]);
            }
          });

          const unsubItems = OBR.scene.items.onChange(async () => {
            await refreshTokens();
          });

          cleanupFns = [unsubRoom, unsubPlayer, unsubSceneReady, unsubItems];
        } catch (err) {
          console.warn("[RED Suite] OBR init warning:", err);
        } finally {
          setReady(true);
        }
      });
    };

    init();

    return () => {
      cleanupFns.forEach((fn) => fn());
    };
  }, [commitData, refreshTokens]);

  // --- Character Operations ---
  const upsertCharacter = useCallback(
    async (char: RedCharacter) => {
      const updatedChar = { ...char, updatedAt: Date.now() };
      const maxHp = calcMaxHp(
        updatedChar.stats.BODY,
        updatedChar.stats.WILL,
        updatedChar.maxHpOverride
      );

      await commitData((prev) => {
        const exists = prev.characters.some((c) => c.id === updatedChar.id);
        const characters = exists
          ? prev.characters.map((c) => (c.id === updatedChar.id ? updatedChar : c))
          : [updatedChar, ...prev.characters];

        // Keep linked combatants in sync with character HP / SP / REF
        const combatants = prev.combat.combatants.map((comb) => {
          if (comb.characterId !== updatedChar.id) return comb;
          return {
            ...comb,
            ref: updatedChar.stats.REF,
            currentHp: updatedChar.currentHp,
            maxHp,
            headSp: updatedChar.armor.headSp,
            headMaxSp: updatedChar.armor.headMaxSp,
            bodySp: updatedChar.armor.bodySp,
            bodyMaxSp: updatedChar.armor.bodyMaxSp,
            isNpc: Boolean(updatedChar.isNpc),
          };
        });

        return {
          ...prev,
          characters,
          combat: { ...prev.combat, combatants },
        };
      });
    },
    [commitData]
  );

  const deleteCharacter = useCallback(
    async (charId: string) => {
      await commitData((prev) => {
        const nextLinks = { ...prev.tokenLinks };
        for (const [tid, cid] of Object.entries(nextLinks)) {
          if (cid === charId) delete nextLinks[tid];
        }
        return {
          ...prev,
          characters: prev.characters.filter((c) => c.id !== charId),
          tokenLinks: nextLinks,
          combat: {
            ...prev.combat,
            combatants: prev.combat.combatants.map((c) =>
              c.characterId === charId ? { ...c, characterId: undefined } : c
            ),
          },
        };
      });
    },
    [commitData]
  );

  const importCharacters = useCallback(
    async (incoming: RedCharacter[]) => {
      await commitData((prev) => ({
        ...prev,
        characters: [...incoming, ...prev.characters],
      }));
      setLastLog(`成功导入 ${incoming.length} 张赛博朋克红角色卡`);
      await notifyUser(`成功导入 ${incoming.length} 张角色卡`, "SUCCESS");
    },
    [commitData]
  );

  // --- Token Link Operations ---
  const linkTokenToCharacter = useCallback(
    async (tokenId: string, characterId: string | null) => {
      await commitData((prev) => {
        const tokenLinks = { ...prev.tokenLinks };
        if (characterId) {
          tokenLinks[tokenId] = characterId;
        } else {
          delete tokenLinks[tokenId];
        }

        // Also update combatant if this token is already in combat
        const char = characterId
          ? prev.characters.find((c) => c.id === characterId)
          : undefined;

        const combatants = prev.combat.combatants.map((comb) => {
          if (comb.tokenId !== tokenId) return comb;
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
    [commitData]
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
    await commitData((prev) => {
      const existingTokenIds = new Set(
        prev.combat.combatants.map((c) => c.tokenId).filter(Boolean)
      );
      const nextCombatants = [...prev.combat.combatants];

      for (const tok of selected) {
        if (existingTokenIds.has(tok.id)) continue;
        const charId = prev.tokenLinks[tok.id];
        const char = prev.characters.find((c) => c.id === charId);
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
            avatarUrl: tok.imageUrl,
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

    if (addedCount > 0) {
      setLastLog(`已将 ${addedCount} 个地图 Token 加入战斗并投掷 1d10+REF 先攻`);
    } else {
      setLastLog("选中的 Token 已在战斗列表中");
    }
  }, [commitData]);

  const addCharacterToCombat = useCallback(
    async (char: RedCharacter, specificToken?: SceneTokenInfo) => {
      await commitData((prev) => {
        let token = specificToken;
        if (!token) {
          // Prefer a linked token not yet in combat; otherwise don't overwrite an already-added token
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
        const uniqueName = getUniqueCombatantName(
          token ? token.name : char.handle,
          prev.combat.combatants.map((c) => c.name)
        );
        const comb = buildCombatantFromCharacter(
          char,
          token ? { ...token, name: uniqueName } : undefined,
          rolled
        );
        if (!token) comb.name = uniqueName;
        const filtered = token
          ? prev.combat.combatants.filter((c) => c.tokenId !== token!.id)
          : prev.combat.combatants;

        return {
          ...prev,
          combat: {
            ...prev.combat,
            combatants: sortCombatants([...filtered, comb]),
          },
        };
      });
      setLastLog(`${specificToken?.name || char.handle} 加入战斗 (1d10 + REF ${char.stats.REF})`);
    },
    [commitData, sceneTokens]
  );

  const addAllCharactersToCombat = useCallback(
    async (chars: RedCharacter[]) => {
      if (chars.length === 0) return;
      await commitData((prev) => {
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
          nextCombatants.push(buildCombatantFromCharacter(char, tok, rolled));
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
      setLastLog(`已批量将 ${chars.length} 名角色加入顶部先攻栏`);
    },
    [commitData, sceneTokens]
  );

  const addAllSceneTokensToCombat = useCallback(async () => {
    const tokens = await getSceneTokens();
    if (tokens.length === 0) return;
    await commitData((prev) => {
      const existingTokenIds = new Set(
        prev.combat.combatants.map((c) => c.tokenId).filter(Boolean)
      );
      const nextCombatants = [...prev.combat.combatants];
      for (const tok of tokens) {
        if (existingTokenIds.has(tok.id)) continue;
        const charId = prev.tokenLinks[tok.id];
        const char = prev.characters.find((c) => c.id === charId);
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
            avatarUrl: tok.imageUrl,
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
      }
      return {
        ...prev,
        combat: { ...prev.combat, combatants: sortCombatants(nextCombatants) },
      };
    });
    setLastLog(`已将场景全部 ${tokens.length} 个 Token 加入顶部先攻栏`);
  }, [commitData]);

  const rollAllInitiatives = useCallback(async () => {
    await commitData((prev) => {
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
    setLastLog("已为全员重新投掷赛博朋克红先攻 (1d10 + REF)");
    await notifyUser("全员自动先攻 (1d10+REF) 已更新", "INFO");
  }, [commitData]);

  const rollSingleInitiative = useCallback(
    async (combatantId: string) => {
      let summary = "";
      await commitData((prev) => {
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
      if (summary) setLastLog(summary);
    },
    [commitData]
  );

  const updateCombatant = useCallback(
    async (combatantId: string, patch: Partial<Combatant>, resort = false) => {
      await commitData((prev) => {
        const activeId = prev.combat.active
          ? prev.combat.combatants[prev.combat.turnIndex]?.id
          : undefined;
        let updatedCharId: string | undefined;
        let updatedComb: Combatant | undefined;

        let combatants = prev.combat.combatants.map((c) => {
          if (c.id !== combatantId) return c;
          updatedComb = { ...c, ...patch };
          updatedCharId = updatedComb.characterId;
          return updatedComb;
        });

        if (resort) {
          combatants = sortCombatants(combatants);
        }

        const nextTurnIndex = activeId
          ? Math.max(0, combatants.findIndex((c) => c.id === activeId))
          : prev.combat.turnIndex;

        // Sync HP / SP / REF back to linked Character Sheet (only for PCs so duplicate NPC tokens keep independent HP!)
        let characters = prev.characters;
        if (updatedCharId && updatedComb && !updatedComb.isNpc) {
          const u = updatedComb;
          characters = prev.characters.map((ch) => {
            if (ch.id !== updatedCharId) return ch;
            return {
              ...ch,
              currentHp: u.currentHp,
              stats: { ...ch.stats, REF: u.ref },
              armor: {
                ...ch.armor,
                headSp: u.headSp,
                bodySp: u.bodySp,
              },
              updatedAt: Date.now(),
            };
          });
        }

        return {
          ...prev,
          characters,
          combat: { ...prev.combat, turnIndex: nextTurnIndex, combatants },
        };
      });
    },
    [commitData]
  );

  const reorderCombatants = useCallback(
    async (fromId: string, toId: string) => {
      if (fromId === toId) return;
      await commitData((prev) => {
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
      });
    },
    [commitData]
  );

  const moveCombatantBy = useCallback(
    async (combatantId: string, delta: -1 | 1) => {
      await commitData((prev) => {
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
      });
    },
    [commitData]
  );

  const removeCombatant = useCallback(
    async (combatantId: string) => {
      await commitData((prev) => {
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
    [commitData]
  );

  const startOrEndCombat = useCallback(async () => {
    let focusId: string | undefined;
    await commitData((prev) => {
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
    });
    if (focusId && dataRef.current.settings.autoCenterCamera) {
      await focusTokenOnMap(focusId);
    }
  }, [commitData]);

  const stepTurn = useCallback(
    async (delta: 1 | -1) => {
      let focusId: string | undefined;
      await commitData((prev) => {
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
          ...prev,
          combat: {
            ...prev.combat,
            active: true,
            round: nextRound,
            turnIndex: nextTurn,
          },
        };
      });
      if (focusId && dataRef.current.settings.autoCenterCamera) {
        await focusTokenOnMap(focusId);
      }
    },
    [commitData]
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
      const target = dataRef.current.characters.find((c) => c.id === characterId);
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
    await commitData((prev) => ({
      ...prev,
      combat: {
        active: false,
        round: 1,
        turnIndex: 0,
        combatants: [],
      },
    }));
    setLastLog("已清空战斗先攻列表");
  }, [commitData]);

  const toggleTokenBarVisibility = useCallback(
    async (tokenId: string) => {
      await commitData((prev) => {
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
    [commitData]
  );

  const updateSettings = useCallback(
    async (patch: Partial<RedSuiteRoomData["settings"]>) => {
      await commitData((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
    },
    [commitData]
  );

  const updateMusic = useCallback(
    async (patch: Partial<RedSuiteRoomData["music"]>) => {
      await commitData((prev) => ({
        ...prev,
        music: {
          ...prev.music,
          ...patch,
          updatedAt: Date.now(),
        },
      }));
    },
    [commitData]
  );

  const recordDiceRoll = useCallback(
    async (record: DiceRollRecord) => {
      await commitData((prev) => ({
        ...prev,
        diceLog: [record, ...(prev.diceLog || [])].slice(0, 40),
      }));
      await broadcastDiceRoll(record);
      setLastLog(`${record.rollerName} · ${record.label}: ${record.detail}`);
    },
    [commitData]
  );

  const clearDiceLog = useCallback(async () => {
    await commitData((prev) => ({ ...prev, diceLog: [] }));
  }, [commitData]);

  const updateTokenAura = useCallback(
    async (tokenId: string, config: TokenAuraConfig | null) => {
      await commitData((prev) => {
        const nextAuras = { ...(prev.tokenAuras || {}) };
        if (!config || !config.enabled) {
          delete nextAuras[tokenId];
        } else {
          nextAuras[tokenId] = config;
        }
        return { ...prev, tokenAuras: nextAuras };
      });
    },
    [commitData]
  );

  const toggleTimeStop = useCallback(async () => {
    const nextActive = !dataRef.current.settings.timeStop;
    await commitData((prev) => ({
      ...prev,
      settings: { ...prev.settings, timeStop: nextActive },
    }));
    await applyTimeStopOnScene(nextActive);
    setLastLog(nextActive ? "已开启时停（锁定角色 Token）" : "已解除时停");
  }, [commitData]);

  const toggleTokenStatus = useCallback(
    async (tokenId: string, status: TokenStatusId) => {
      await commitData((prev) => {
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
        return { ...prev, tokenStatuses: nextStatuses };
      });
    },
    [commitData]
  );

  return {
    ready,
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
    addCharacterToCombat,
    addAllCharactersToCombat,
    addAllSceneTokensToCombat,
    rollAllInitiatives,
    rollSingleInitiative,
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
    updateMusic,
    recordDiceRoll,
    clearDiceLog,
    updateTokenAura,
    toggleTokenStatus,
    toggleTimeStop,
    focusTokenOnMap,
  };
}
