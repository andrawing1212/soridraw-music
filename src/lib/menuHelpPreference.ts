export const MENU_HELP_TIPS_STORAGE_KEY = 'soridraw.menuHelpTips.v1';
export const MENU_HELP_TIPS_EVENT = 'soridraw:menu-help-tips-changed';

let sessionEnabled = true;
let unsavedPreference = false;

export function readMenuHelpTipsEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    if (!unsavedPreference) sessionEnabled = window.localStorage.getItem(MENU_HELP_TIPS_STORAGE_KEY) !== '0';
  } catch {
    // Keep the last known preference when storage cannot be read.
  }
  return sessionEnabled;
}

export function writeMenuHelpTipsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  sessionEnabled = enabled;
  unsavedPreference = true;
  try {
    window.localStorage.setItem(MENU_HELP_TIPS_STORAGE_KEY, enabled ? '1' : '0');
    unsavedPreference = false;
  } catch {
    // Keep the in-session behavior even when storage is unavailable.
  }
  window.dispatchEvent(new CustomEvent(MENU_HELP_TIPS_EVENT, { detail: { enabled } }));
}
