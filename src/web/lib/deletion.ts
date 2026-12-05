"use client";

import { useSyncExternalStore } from "react";

import { deleteAllSessions, deleteSession } from "@/lib/api";
import { clearCases, removeCase } from "@/lib/cases";

// Lives outside React so a pending delete survives moving between pages.
// Closing or reloading the tab within the undo window keeps the session.

export const UNDO_MS = 5000;

export type Toast = {
  id: string;
  message: string;
  undo?: () => void;
};

type State = {
  /** Sessions to leave out of every list: waiting for deletion or deleted. */
  hidden: ReadonlySet<string>;
  toasts: readonly Toast[];
  /** Grows after each server-side delete, so lists reload. */
  revision: number;
};

const INITIAL: State = { hidden: new Set(), toasts: [], revision: 0 };
let state = INITIAL;
const listeners = new Set<() => void>();
const timers = new Map<string, ReturnType<typeof setTimeout>>();

function update(change: Partial<State>) {
  state = { ...state, ...change };
  listeners.forEach((notify) => notify());
}

function setHidden(sessionId: string, hidden: boolean) {
  const next = new Set(state.hidden);
  if (hidden) next.add(sessionId);
  else next.delete(sessionId);
  update({ hidden: next });
}

function dropToast(id: string) {
  update({ toasts: state.toasts.filter((toast) => toast.id !== id) });
}

function showToast(toast: Toast) {
  update({ toasts: [...state.toasts.filter((other) => other.id !== toast.id), toast] });
}

function showError(message: string) {
  const id = `error-${Date.now()}`;
  showToast({ id, message });
  setTimeout(() => dropToast(id), UNDO_MS);
}

async function commit(sessionId: string) {
  timers.delete(sessionId);
  dropToast(sessionId);
  try {
    await deleteSession(sessionId);
    removeCase(sessionId);
    update({ revision: state.revision + 1 });
  } catch {
    setHidden(sessionId, false);
    showError("Không xoá được phiên. Bạn hãy thử lại.");
  }
}

function cancel(sessionId: string) {
  clearTimeout(timers.get(sessionId));
  timers.delete(sessionId);
  dropToast(sessionId);
}

export function scheduleDelete(sessionId: string) {
  cancel(sessionId);
  setHidden(sessionId, true);
  showToast({
    id: sessionId,
    message: "Đã xoá phiên",
    undo: () => {
      cancel(sessionId);
      setHidden(sessionId, false);
    },
  });
  timers.set(
    sessionId,
    setTimeout(() => void commit(sessionId), UNDO_MS),
  );
}

export async function deleteAll() {
  try {
    await deleteAllSessions();
  } catch {
    showError("Không xoá được lịch sử. Bạn hãy thử lại.");
    return false;
  }
  [...timers.keys()].forEach(cancel);
  clearCases();
  update({ revision: state.revision + 1 });
  return true;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useDeletion(): State {
  return useSyncExternalStore(
    subscribe,
    () => state,
    () => INITIAL,
  );
}
