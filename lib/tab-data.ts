/**
 * What this tab keeps for the person using it, and how it is dropped when their session ends.
 * Kept apart from lib/api/state so that the session provider, which every page loads, does not
 * pull the preview's fixtures in with it.
 */
const resets = new Set<() => void>();

/** For a module that holds a copy in memory of what it saves: how to forget it. */
export function onTabDataCleared(reset: () => void): void {
  resets.add(reset);
}

/** Forget the copies in memory first, so nothing writes them back, then empty sessionStorage. */
export function clearTabData(): void {
  resets.forEach((reset) => reset());
  try {
    window.sessionStorage.clear();
  } catch {
    // Storage unavailable: nothing was kept there.
  }
}
