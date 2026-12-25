import { afterEach, describe, expect, test, vi } from "vitest";
import {
  allowLogoutNavigation,
  checkLogoutGuard,
  clearEditorLogoutGuard,
  confirmManualLogout,
  getLogoutGuardState,
  isLogoutNavigationAllowed,
  isLogoutPending,
  LOGOUT_BUSY_MESSAGE,
  LOGOUT_DISCARD_MESSAGE,
  resetLogoutNavigation,
  setEditorLogoutGuard,
  setLogoutPending,
  subscribeLogoutPending,
} from "../../src/app/admin/logout-guard";

const ownerA = {};
const ownerB = {};

afterEach(() => {
  clearEditorLogoutGuard(ownerA);
  clearEditorLogoutGuard(ownerB);
  resetLogoutNavigation();
  setLogoutPending(false);
});

describe("checkLogoutGuard", () => {
  test("allows logout immediately when clean without confirming", () => {
    const confirm = vi.fn(() => false);
    const decision = checkLogoutGuard({ dirty: false, mediaDirty: false, busy: false }, confirm);
    expect(decision).toEqual({ allowed: true });
    expect(confirm).not.toHaveBeenCalled();
  });

  test("blocks logout when busy (saving or uploading) without confirming", () => {
    const confirm = vi.fn(() => true);
    const decision = checkLogoutGuard({ dirty: true, mediaDirty: true, busy: true }, confirm);
    expect(decision).toEqual({ allowed: false, reason: "busy", message: LOGOUT_BUSY_MESSAGE });
    expect(confirm).not.toHaveBeenCalled();
  });

  test("cancels logout when dirty or mediaDirty and user declines", () => {
    const confirm = vi.fn(() => false);

    expect(checkLogoutGuard({ dirty: true, mediaDirty: false, busy: false }, confirm)).toEqual({
      allowed: false,
      reason: "cancelled",
    });
    expect(confirm).toHaveBeenCalledWith(LOGOUT_DISCARD_MESSAGE);

    expect(checkLogoutGuard({ dirty: false, mediaDirty: true, busy: false }, confirm)).toEqual({
      allowed: false,
      reason: "cancelled",
    });
    expect(confirm).toHaveBeenCalledTimes(2);
  });

  test("allows logout when dirty or mediaDirty and user confirms", () => {
    const confirm = vi.fn(() => true);
    expect(checkLogoutGuard({ dirty: true, mediaDirty: false, busy: false }, confirm)).toEqual({
      allowed: true,
    });
    expect(checkLogoutGuard({ dirty: false, mediaDirty: true, busy: false }, confirm)).toEqual({
      allowed: true,
    });
    expect(confirm).toHaveBeenCalledTimes(2);
  });
});

describe("editor logout guard registry", () => {
  test("tracks active editor state and ignores stale owner cleanup", () => {
    setEditorLogoutGuard(ownerA, { dirty: true, mediaDirty: false, busy: false });
    expect(getLogoutGuardState()).toEqual({ dirty: true, mediaDirty: false, busy: false });
    expect(confirmManualLogout(() => false)).toEqual({ allowed: false, reason: "cancelled" });

    setEditorLogoutGuard(ownerB, { dirty: false, mediaDirty: true, busy: false });
    clearEditorLogoutGuard(ownerA);
    expect(getLogoutGuardState()).toEqual({ dirty: false, mediaDirty: true, busy: false });

    clearEditorLogoutGuard(ownerB);
    expect(getLogoutGuardState()).toEqual({ dirty: false, mediaDirty: false, busy: false });
  });

  test("tracks logout navigation approval flag independently of draft state", () => {
    expect(isLogoutNavigationAllowed()).toBe(false);
    allowLogoutNavigation();
    expect(isLogoutNavigationAllowed()).toBe(true);
    resetLogoutNavigation();
    expect(isLogoutNavigationAllowed()).toBe(false);
  });

  test("notifies subscribers only when logoutPending changes and supports unsubscribe", () => {
    const listener = vi.fn();
    const unsubscribe = subscribeLogoutPending(listener);

    expect(isLogoutPending()).toBe(false);
    setLogoutPending(false);
    expect(listener).not.toHaveBeenCalled();

    setLogoutPending(true);
    expect(isLogoutPending()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);

    setLogoutPending(true);
    expect(listener).toHaveBeenCalledTimes(1);

    setLogoutPending(false);
    expect(isLogoutPending()).toBe(false);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    setLogoutPending(true);
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
