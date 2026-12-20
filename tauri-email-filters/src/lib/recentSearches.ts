export const RECENT_SEARCHES_KEY = "tauri_email_filters_recent_searches";
export const MAX_RECENT_SEARCHES = 8;

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

export function loadRecentSearches(storage: Pick<Storage, "getItem"> = localStorage): string[] {
  try {
    const raw = storage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isNonEmptyString).map((item) => item.trim()).slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

export function saveRecentSearches(
  searches: string[],
  storage: Pick<Storage, "setItem"> = localStorage,
): void {
  storage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(searches.slice(0, MAX_RECENT_SEARCHES)));
}

export function addRecentSearch(
  term: string,
  existing: string[],
  max = MAX_RECENT_SEARCHES,
): string[] {
  const trimmed = term.trim();
  if (!trimmed) return existing;
  const needle = trimmed.toLowerCase();
  const withoutExact = existing.filter((item) => item.toLowerCase() !== needle);
  const newest = withoutExact[0];
  const rest =
    newest && (newest.toLowerCase().startsWith(needle) || needle.startsWith(newest.toLowerCase()))
      ? withoutExact.slice(1)
      : withoutExact;
  return [trimmed, ...rest].slice(0, max);
}

export function clearRecentSearches(storage: Pick<Storage, "removeItem"> = localStorage): string[] {
  storage.removeItem(RECENT_SEARCHES_KEY);
  return [];
}

export function filterRecentSearches(recents: string[], query: string): string[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return recents;
  return recents.filter((item) => item.toLowerCase().includes(needle));
}
