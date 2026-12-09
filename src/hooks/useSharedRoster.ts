import { useEffect, useRef, useState } from "react";
import OBR, { Player } from "@owlbear-rodeo/sdk";
import { RedCharacter } from "../types/red";
import {
  isPublicCharacter, PublicRosterMessage, publicRosterHost, sendRosterMessage, SHARED_ROSTER_CHANNEL,
} from "../services/sharedRoster";

type PendingEdit = { id: string; finish: (error?: string, warning?: string) => void };

export function useSharedRoster(active: boolean, isGm: boolean) {
  const [characters, setCharacters] = useState<RedCharacter[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [status, setStatus] = useState("正在连接角色库…");
  const host = useRef<string>();
  const pending = useRef<PendingEdit>();

  useEffect(() => {
    if (!active) return;
    let disposed = false;
    let self = "";
    let retry: number | undefined;
    let requestId = "";
    let count: number | undefined;
    const cards = new Map<number, RedCharacter>();

    function requestRoster(allowRetry = true) {
      if (!host.current || disposed) return;
      window.clearTimeout(retry);
      requestId = crypto.randomUUID();
      count = undefined;
      cards.clear();
      void sendRosterMessage({ kind: "request", requestId }).catch(() => {
        if (!disposed) setStatus("无法请求角色库。");
      });
      retry = window.setTimeout(() => {
        if (allowRetry) requestRoster(false);
        else setStatus("角色库同步超时，请重新打开工作台。");
      }, 5000);
    }

    function receiveParty(party: Player[]) {
      if (disposed) return;
      setPlayers(party.filter((player) => player.role === "PLAYER"));
      if (isGm) return;
      const nextHost = publicRosterHost(party)?.connectionId;
      if (nextHost === host.current && nextHost) return;
      host.current = nextHost;
      window.clearTimeout(retry);
      setCharacters([]);
      setStatus(nextHost ? "正在同步角色卡…" : "等待 GM 加入房间。");
      if (nextHost) requestRoster();
      else pending.current?.finish("GM 已离线，未收到保存确认。");
    }

    const unsubscribeRoster = isGm ? undefined : OBR.broadcast.onMessage(SHARED_ROSTER_CHANNEL, ({ data, connectionId }) => {
      if (disposed || !self || !host.current || connectionId !== host.current || !data || typeof data !== "object") return;
      const message = data as PublicRosterMessage;
      if (message.kind === "invalidate") {
        requestRoster();
        return;
      }
      if (!("target" in message) || message.target !== self) return;
      if (message.kind === "result") {
        if (pending.current?.id === message.requestId) {
          pending.current.finish(message.error, message.warning);
          if (!message.error) requestRoster();
        }
        return;
      }
      if (message.requestId !== requestId) return;
      if (message.kind === "begin") {
        if (!Number.isSafeInteger(message.count) || message.count < 0) return;
        count = message.count;
      }
      if (message.kind === "card" && Number.isSafeInteger(message.index) && message.index >= 0 &&
          message.character && isPublicCharacter(message.character)) {
        cards.set(message.index, message.character);
      }
      if (count !== undefined && cards.size === count) {
        window.clearTimeout(retry);
        setCharacters(Array.from(cards.entries()).sort(([a], [b]) => a - b).map(([, character]) => character));
        setStatus(count ? "" : "GM 暂无可公开的角色卡。");
      }
    });

    const unsubscribeParty = OBR.party.onChange((party) => {
      if (self) receiveParty(party);
    });
    void Promise.all([OBR.party.getPlayers(), OBR.player.getConnectionId()]).then(([party, connectionId]) => {
      if (disposed) return;
      self = connectionId;
      receiveParty(party);
    }).catch(() => {
      if (!disposed) setStatus("无法读取房间成员。");
    });

    return () => {
      disposed = true;
      window.clearTimeout(retry);
      unsubscribeRoster?.();
      unsubscribeParty();
      pending.current?.finish("工作台已关闭，未收到保存确认。");
      host.current = undefined;
      setCharacters([]);
    };
  }, [active, isGm]);

  function save(character: RedCharacter): Promise<string | undefined> {
    if (!host.current) return Promise.reject(new Error("当前没有在线 GM 可保存此角色卡。"));
    if (pending.current) return Promise.reject(new Error("正在保存，请稍候。"));
    return new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      const timeout = window.setTimeout(() => {
        pending.current?.finish("等待 GM 保存确认超时，请刷新角色卡后查看结果。");
      }, 10000);
      const finish: PendingEdit["finish"] = (error, warning) => {
        if (pending.current?.id !== id) return;
        window.clearTimeout(timeout);
        pending.current = undefined;
        if (error) reject(new Error(error));
        else resolve(warning);
      };
      pending.current = { id, finish };
      void sendRosterMessage({ kind: "edit", requestId: id, character }).catch(() => finish("无法发送角色卡修改。"));
    });
  }

  return { characters, players, status, save };
}
