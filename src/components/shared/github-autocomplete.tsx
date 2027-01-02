'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';

export interface GitHubSuggestion {
  value: string;
  label: string;
  description?: string | null;
}

export interface GitHubAutocompleteProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  searchType: 'users' | 'repos';
  placeholder?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  className?: string;
  debounceMs?: number;
  minLength?: number;
  spellCheck?: boolean;
  'aria-invalid'?: boolean | 'true' | 'false';
}

const DEFAULT_INPUT_CLASS =
  'bg-transparent border-none outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 focus-visible:outline-offset-2 w-full text-foreground placeholder-muted-foreground text-sm';

/**
 * Debounced GitHub autocomplete combobox.
 *
 * Typing schedules a single request to `/api/github/search` after
 * `debounceMs`; a newer keystroke aborts the in-flight request via
 * `AbortController`, so a slow earlier response can never overwrite
 * suggestions for the current query. Selecting a suggestion only fills
 * the input — form submission stays with the parent form, and Enter
 * submits as usual unless a suggestion is highlighted.
 */
export function GitHubAutocomplete({
  id,
  value,
  onChange,
  searchType,
  placeholder,
  inputRef,
  className = DEFAULT_INPUT_CLASS,
  debounceMs = 300,
  minLength = 2,
  spellCheck = false,
  'aria-invalid': ariaInvalid,
}: GitHubAutocompleteProps) {
  const [suggestions, setSuggestions] = useState<GitHubSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  // Only values the user actually typed trigger a lookup: pre-filled,
  // swapped, cleared, or just-selected values must not pop the dropdown open.
  const lastTypedRef = useRef<string | null>(null);
  const listboxId = `${id}-listbox`;

  useEffect(() => {
    const query = value.trim();
    if (lastTypedRef.current !== value || query.length < minLength) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch(
            `/api/github/search?type=${searchType}&q=${encodeURIComponent(query)}`,
            { signal: controller.signal },
          );
          if (!res.ok) throw new Error(`Search failed: ${res.status}`);
          const data: { items?: GitHubSuggestion[] } = await res.json();
          if (controller.signal.aborted) return;
          const items = Array.isArray(data.items) ? data.items : [];
          setSuggestions(items);
          setHighlighted(-1);
          setOpen(items.length > 0);
        } catch {
          // Autocomplete is an enhancement: on error/abort, close quietly
          // and leave the typed value submittable as before.
          if (!controller.signal.aborted) {
            setSuggestions([]);
            setOpen(false);
            setHighlighted(-1);
          }
        }
      })();
    }, debounceMs);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [value, searchType, debounceMs, minLength]);

  const close = () => {
    setOpen(false);
    setHighlighted(-1);
  };

  const select = (suggestion: GitHubSuggestion) => {
    lastTypedRef.current = null;
    setSuggestions([]);
    close();
    onChange(suggestion.value);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (suggestions.length === 0) return;
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      setOpen(true);
      setHighlighted((current) => {
        if (current === -1) return delta === 1 ? 0 : suggestions.length - 1;
        return (current + delta + suggestions.length) % suggestions.length;
      });
    } else if (event.key === 'Enter') {
      if (open && highlighted >= 0 && suggestions[highlighted]) {
        event.preventDefault();
        select(suggestions[highlighted]);
      }
    } else if (event.key === 'Escape') {
      if (open) {
        event.preventDefault();
        close();
      }
    } else if (event.key === 'Tab') {
      close();
    }
  };

  return (
    <div className="relative flex-1 min-w-0">
      <input
        id={id}
        ref={inputRef}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={
          open && highlighted >= 0 ? `${id}-option-${highlighted}` : undefined
        }
        aria-autocomplete="list"
        aria-invalid={ariaInvalid}
        autoComplete="off"
        spellCheck={spellCheck}
        value={value}
        onChange={(event) => {
          lastTypedRef.current = event.target.value;
          if (event.target.value.trim().length < minLength) {
            setSuggestions([]);
            close();
          }
          onChange(event.target.value);
        }}
        onKeyDown={handleKeyDown}
        onFocus={() => {
          if (suggestions.length > 0 && lastTypedRef.current === value) {
            setOpen(true);
          }
        }}
        onBlur={close}
        placeholder={placeholder}
        className={className}
      />
      {open && suggestions.length > 0 && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-50 mt-2 max-h-64 overflow-auto rounded-xl border border-border dark:border-white/10 bg-popover text-popover-foreground shadow-lg py-1"
        >
          {suggestions.map((suggestion, index) => (
            <li
              key={suggestion.value}
              id={`${id}-option-${index}`}
              role="option"
              aria-selected={index === highlighted}
              onMouseEnter={() => setHighlighted(index)}
              onMouseDown={(event) => {
                event.preventDefault();
                select(suggestion);
              }}
              className={`cursor-pointer px-4 py-2 text-sm ${
                index === highlighted ? 'bg-muted dark:bg-white/10' : ''
              }`}
            >
              <span className="block truncate font-medium">{suggestion.label}</span>
              {suggestion.description && (
                <span className="block truncate text-xs text-muted-foreground">
                  {suggestion.description}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
