import React, { useRef, useState } from "react";
import {
  FloatingHudKey,
  getPopoverOriginPos,
  moveFloatingPopover,
} from "../services/obrBridge";

/**
 * Smooth, jitter-free drag hook for Owlbear Rodeo floating popovers.
 * Uses screenX/screenY deltas so moving the parent iframe never causes feedback jitter.
 */
export function usePopoverDrag(
  key: FloatingHudKey,
  getSize: () => { width: number; height: number }
) {
  const [dragging, setDragging] = useState(false);
  const stateRef = useRef<{
    active: boolean;
    pointerId: number;
    startScreenX: number;
    startScreenY: number;
    originLeft: number;
    originTop: number;
    inFlight: boolean;
    pending: { left: number; top: number } | null;
  }>({
    active: false,
    pointerId: -1,
    startScreenX: 0,
    startScreenY: 0,
    originLeft: 0,
    originTop: 0,
    inFlight: false,
    pending: null,
  });

  const flushMove = async () => {
    const st = stateRef.current;
    if (st.inFlight || !st.pending) return;
    st.inFlight = true;
    const target = st.pending;
    st.pending = null;
    try {
      const { width, height } = getSize();
      await moveFloatingPopover(key, target.left, target.top, width, height);
    } finally {
      st.inFlight = false;
      if (st.pending) {
        flushMove();
      }
    }
  };

  const onPointerDown = async (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);

    const origin = await getPopoverOriginPos(key);
    stateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startScreenX: e.screenX,
      startScreenY: e.screenY,
      originLeft: origin.left,
      originTop: origin.top,
      inFlight: false,
      pending: null,
    };
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const st = stateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    e.preventDefault();
    const dx = e.screenX - st.startScreenX;
    const dy = e.screenY - st.startScreenY;
    st.pending = {
      left: st.originLeft + dx,
      top: st.originTop + dy,
    };
    flushMove();
  };

  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    const st = stateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    st.active = false;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  return {
    dragging,
    dragHandleProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
    },
  };
}
