export type LogoutGuardState = {
  dirty: boolean;
  mediaDirty: boolean;
  busy: boolean;
};

export type LogoutGuardDecision =
  | { allowed: true }
  | { allowed: false; reason: "busy" | "cancelled"; message?: string };

export const LOGOUT_BUSY_MESSAGE =
  "Đang lưu hoặc tải tư liệu lên. Vui lòng chờ hoàn tất trước khi đăng xuất.";

export const LOGOUT_DISCARD_MESSAGE =
  "Bạn có thay đổi chưa lưu của di tích, chuyên đề hoặc tư liệu. Đăng xuất sẽ làm mất các thay đổi này. Tiếp tục đăng xuất?";

const CLEAN_STATE: LogoutGuardState = {
  dirty: false,
  mediaDirty: false,
  busy: false,
};

let activeOwner: object | null = null;
let currentState: LogoutGuardState = CLEAN_STATE;
let logoutNavigationAllowed = false;
let logoutPending = false;
const logoutPendingListeners = new Set<() => void>();

export function setEditorLogoutGuard(owner: object, state: LogoutGuardState) {
  activeOwner = owner;
  currentState = {
    dirty: state.dirty,
    mediaDirty: state.mediaDirty,
    busy: state.busy,
  };
}

export function clearEditorLogoutGuard(owner: object) {
  if (activeOwner !== owner) return;
  activeOwner = null;
  currentState = CLEAN_STATE;
}

export function getLogoutGuardState(): LogoutGuardState {
  return currentState;
}

export function checkLogoutGuard(
  state: LogoutGuardState,
  confirmDiscard: (message: string) => boolean,
): LogoutGuardDecision {
  if (state.busy) {
    return { allowed: false, reason: "busy", message: LOGOUT_BUSY_MESSAGE };
  }
  if (state.dirty || state.mediaDirty) {
    if (!confirmDiscard(LOGOUT_DISCARD_MESSAGE)) {
      return { allowed: false, reason: "cancelled" };
    }
  }
  return { allowed: true };
}

export function confirmManualLogout(
  confirmDiscard: (message: string) => boolean,
): LogoutGuardDecision {
  return checkLogoutGuard(currentState, confirmDiscard);
}

export function allowLogoutNavigation() {
  logoutNavigationAllowed = true;
}

export function resetLogoutNavigation() {
  logoutNavigationAllowed = false;
}

export function isLogoutNavigationAllowed(): boolean {
  return logoutNavigationAllowed;
}

export function isLogoutPending(): boolean {
  return logoutPending;
}

export function setLogoutPending(next: boolean) {
  if (logoutPending === next) return;
  logoutPending = next;
  for (const listener of logoutPendingListeners) {
    listener();
  }
}

export function subscribeLogoutPending(listener: () => void): () => void {
  logoutPendingListeners.add(listener);
  return () => {
    logoutPendingListeners.delete(listener);
  };
}
