import {
  addRecentSearch,
  clearRecentSearches,
  filterRecentSearches,
  loadRecentSearches,
  MAX_RECENT_SEARCHES,
  RECENT_SEARCHES_KEY,
  saveRecentSearches,
} from "./recentSearches";

describe("recentSearches helpers", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("loads an empty list when nothing is stored or JSON is invalid", () => {
    expect(loadRecentSearches()).toEqual([]);
    localStorage.setItem(RECENT_SEARCHES_KEY, "{not-json");
    expect(loadRecentSearches()).toEqual([]);
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify({ nope: true }));
    expect(loadRecentSearches()).toEqual([]);
  });

  it("loads trimmed string entries and ignores junk values", () => {
    localStorage.setItem(
      RECENT_SEARCHES_KEY,
      JSON.stringify([" invoice ", "", 12, "alice", null, "  "]),
    );
    expect(loadRecentSearches()).toEqual(["invoice", "alice"]);
  });

  it("adds unique searches most-recent first, preserving new casing and capping length", () => {
    expect(addRecentSearch("  ", ["alice"])).toEqual(["alice"]);
    expect(addRecentSearch(" Invoice ", ["alice", "work"])).toEqual(["Invoice", "alice", "work"]);
    expect(addRecentSearch("ALICE", ["alice", "work"])).toEqual(["ALICE", "work"]);
    expect(addRecentSearch("inv", ["in", "alice"])).toEqual(["inv", "alice"]);
    expect(addRecentSearch("in", ["invoice", "alice"])).toEqual(["in", "alice"]);

    const many = Array.from({ length: 12 }, (_, i) => `q${i}`);
    const next = addRecentSearch("newest", many);
    expect(next).toHaveLength(MAX_RECENT_SEARCHES);
    expect(next[0]).toBe("newest");
    expect(next[next.length - 1]).toBe("q6");
  });

  it("persists, reloads, and clears searches", () => {
    saveRecentSearches(["one", "two", ...Array.from({ length: 10 }, (_, i) => `x${i}`)]);
    const stored = JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) || "[]");
    expect(stored).toHaveLength(MAX_RECENT_SEARCHES);
    expect(loadRecentSearches()[0]).toBe("one");

    expect(clearRecentSearches()).toEqual([]);
    expect(localStorage.getItem(RECENT_SEARCHES_KEY)).toBeNull();
    expect(loadRecentSearches()).toEqual([]);
  });

  it("filters recents by a case-insensitive query", () => {
    const recents = ["Invoice 2026", "alice", "Work"];
    expect(filterRecentSearches(recents, "  ")).toEqual(recents);
    expect(filterRecentSearches(recents, "INV")).toEqual(["Invoice 2026"]);
    expect(filterRecentSearches(recents, "z")).toEqual([]);
  });
});
