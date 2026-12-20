import { useRef, useState } from "react";
import {
  addRecentSearch,
  clearRecentSearches,
  loadRecentSearches,
  saveRecentSearches,
} from "../lib/recentSearches";

interface SearchBoxProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function SearchBox({
  value,
  onChange,
  placeholder = "🔍 Search filters (from, to, label)...",
}: SearchBoxProps) {
  const [recents, setRecents] = useState<string[]>(() => loadRecentSearches());
  const recentsRef = useRef(recents);
  recentsRef.current = recents;

  const persist = (term: string) => {
    const next = addRecentSearch(term, recentsRef.current);
    if (next.length === recentsRef.current.length && next[0] === recentsRef.current[0]) {
      return;
    }
    recentsRef.current = next;
    setRecents(next);
    saveRecentSearches(next);
  };

  const handleChange = (nextValue: string) => {
    onChange(nextValue);
    persist(nextValue);
  };

  const handlePick = (term: string) => {
    onChange(term);
    persist(term);
  };

  const handleClearRecents = () => {
    recentsRef.current = [];
    setRecents(clearRecentSearches());
  };

  const chips = addRecentSearch(value, recents);

  return (
    <div className="search-container">
      <div className="search-input-row">
        <input
          type="text"
          placeholder={placeholder}
          className="search-input"
          value={value}
          onChange={(e) => handleChange(e.target.value)}
          onBlur={() => persist(value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") persist(value);
          }}
        />
        {value && (
          <button
            type="button"
            className="search-clear-btn"
            onClick={() => onChange("")}
            title="Clear search"
          >
            ✕
          </button>
        )}
      </div>
      <div className="search-recents-bar" data-testid="recent-searches">
        <span className="search-recents-label">Recent searches</span>
        {chips.length === 0 ? (
          <span className="search-recents-empty">None yet</span>
        ) : (
          <>
            <div className="search-recents-chips">
              {chips.map((term) => (
                <button
                  key={term}
                  type="button"
                  className="search-recent-chip"
                  aria-label={`Recent search: ${term}`}
                  onClick={() => handlePick(term)}
                >
                  {term}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="search-recents-clear"
              onClick={handleClearRecents}
            >
              Clear recent searches
            </button>
          </>
        )}
      </div>
    </div>
  );
}
