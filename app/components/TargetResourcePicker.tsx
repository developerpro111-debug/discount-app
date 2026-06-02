import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useFetcher } from "react-router";
import type { TierTarget } from "../lib/tier-discount.types";

type SearchResult = TierTarget & {
  tierCount?: number;
};

type SearchLoaderData = {
  results: SearchResult[];
  error?: string;
};

type Props = {
  targetType: "product" | "collection";
  selected: TierTarget[];
  onChange: (targets: TierTarget[]) => void;
  searchPath: string;
  placeholder: string;
};

export function TargetResourcePicker({
  targetType,
  selected,
  onChange,
  searchPath,
  placeholder,
}: Props) {
  const listboxId = useId();
  const searchFetcher = useFetcher<SearchLoaderData>();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);

  const runSearch = useCallback(
    (term: string) => {
      if (term.length < 2) {
        return;
      }
      searchFetcher.load(`${searchPath}?q=${encodeURIComponent(term)}`);
    },
    [searchFetcher, searchPath],
  );

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      return;
    }
    const timer = window.setTimeout(() => runSearch(term), 300);
    return () => window.clearTimeout(timer);
  }, [query, runSearch]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectedIds = new Set(selected.map((t) => t.id));
  const results = (searchFetcher.data?.results ?? []).filter(
    (r) => !selectedIds.has(r.id),
  );

  const addTarget = (item: SearchResult) => {
    onChange([
      ...selected,
      { id: item.id, title: item.title, handle: item.handle },
    ]);
    setQuery("");
    setIsOpen(false);
  };

  const removeTarget = (id: string) => {
    onChange(selected.filter((t) => t.id !== id));
  };

  return (
    <s-stack direction="block" gap="base">
      <div ref={wrapperRef} style={{ position: "relative" }}>
        <label htmlFor={`${listboxId}-search`}>
          Search {targetType === "product" ? "products" : "collections"}
          <input
            id={`${listboxId}-search`}
            type="search"
            autoComplete="off"
            role="combobox"
            aria-expanded={isOpen}
            aria-controls={listboxId}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setIsOpen(true);
            }}
            onFocus={() => {
              if (query.trim().length >= 2) {
                setIsOpen(true);
                runSearch(query.trim());
              }
            }}
            placeholder={placeholder}
            style={{
              display: "block",
              width: "100%",
              marginTop: "4px",
              padding: "8px 10px",
            }}
          />
        </label>

        {isOpen && query.trim().length >= 2 && (
          <ul
            id={listboxId}
            role="listbox"
            style={{
              position: "absolute",
              zIndex: 20,
              top: "100%",
              left: 0,
              right: 0,
              margin: "4px 0 0",
              padding: 0,
              listStyle: "none",
              background: "#fff",
              border: "1px solid #c9cccf",
              borderRadius: "8px",
              boxShadow: "0 4px 12px rgba(0,0,0,0.12)",
              maxHeight: "240px",
              overflowY: "auto",
            }}
          >
            {searchFetcher.state === "loading" && (
              <li style={{ padding: "10px 12px", color: "#6d7175" }}>
                Searching…
              </li>
            )}
            {searchFetcher.state !== "loading" && results.length === 0 && (
              <li style={{ padding: "10px 12px", color: "#6d7175" }}>
                No matches
              </li>
            )}
            {results.map((item) => (
              <li key={item.id} role="option">
                <button
                  type="button"
                  onClick={() => addTarget(item)}
                  style={{
                    display: "block",
                    width: "100%",
                    padding: "10px 12px",
                    textAlign: "left",
                    border: "none",
                    background: "transparent",
                    cursor: "pointer",
                  }}
                >
                  <strong>{item.title}</strong>
                  {item.handle && (
                    <>
                      <br />
                      <span style={{ fontSize: "13px", color: "#6d7175" }}>
                        {item.handle}
                      </span>
                    </>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {selected.length > 0 && (
        <s-stack direction="block" gap="base">
          <s-text>Selected ({selected.length})</s-text>
          <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
            {selected.map((item) => (
              <li
                key={item.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "12px",
                  padding: "8px 0",
                  borderBottom: "1px solid #e3e3e3",
                }}
              >
                <span>
                  {item.title}
                  {item.handle ? ` · ${item.handle}` : ""}
                </span>
                <s-button type="button" onClick={() => removeTarget(item.id)}>
                  Remove
                </s-button>
              </li>
            ))}
          </ul>
        </s-stack>
      )}
    </s-stack>
  );
}
