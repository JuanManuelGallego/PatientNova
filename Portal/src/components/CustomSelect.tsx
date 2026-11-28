"use client";
import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useCallback,
  useId,
} from "react";
import { createPortal } from "react-dom";
import { SELECT_ICONS } from "@/src/config/icons";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  triggerLabel?: string;
}

const TYPEAHEAD_RESET_MS = 700;

const searchable = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The option a typed search lands on, or -1. Repeating one letter cycles through its matches. */
function findTyped(options: SelectOption[], search: string, from: number): number {
  const find = (prefix: string, start: number) => {
    for (let n = 0; n < options.length; n++) {
      const i = (start + n) % options.length;
      if (!options[i].disabled && searchable(options[i].label).startsWith(prefix)) return i;
    }
    return -1;
  };
  const current = Math.max(from, 0);
  const match = find(search, search.length === 1 ? current + 1 : current);
  const repeated = search.length > 1 && [...search].every((c) => c === search[0]);
  return match === -1 && repeated ? find(search[0], current + 1) : match;
}

interface CustomSelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "data-testid"?: string;
}

export function CustomSelect({
  value,
  options,
  onChange,
  placeholder,
  className,
  disabled,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedBy,
  "data-testid": testId,
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(-1);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({});
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const listId = useId();
  const optionId = (i: number) => `${listId}-${i}`;

  const selected = options.find((o) => o.value === value);
  const displayLabel =
    selected?.triggerLabel ?? selected?.label ?? placeholder ?? "";
  const isPlaceholder = !selected;

  const updateDropdownPosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const dropdownMaxHeight = 240;

    if (
      spaceBelow >= Math.min(dropdownMaxHeight, 120) ||
      spaceBelow >= spaceAbove
    ) {
      setDropdownStyle({
        position: "fixed",
        top: rect.bottom + 4,
        left: rect.left,
        width: rect.width,
        right: "auto",
        zIndex: 9999,
      });
    } else {
      setDropdownStyle({
        position: "fixed",
        bottom: window.innerHeight - rect.top + 4,
        top: "auto",
        left: rect.left,
        width: rect.width,
        right: "auto",
        zIndex: 9999,
      });
    }
  }, []);

  const openWithHighlight = useCallback(() => {
    if (disabled) return;
    const idx = options.findIndex((o) => o.value === value);
    setHighlightIdx(idx >= 0 ? idx : 0);
    setOpen(true);
  }, [options, value, disabled]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      const target = e.target as Node;
      const insideTrigger = ref.current?.contains(target);
      const insideDropdown = dropdownRef.current?.contains(target);
      if (!insideTrigger && !insideDropdown) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useLayoutEffect(() => {
    if (open) updateDropdownPosition();
  }, [open, updateDropdownPosition]);

  useEffect(() => {
    if (!open) return;
    dropdownRef.current
      ?.querySelector('[data-highlighted="true"]')
      ?.scrollIntoView?.({ block: "nearest" });
  }, [open, highlightIdx, dropdownStyle]);

  useEffect(() => {
    if (!open) return;

    function handleScroll(e: Event) {
      if (dropdownRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    }
    function handleResize() {
      setOpen(false);
    }

    window.addEventListener("scroll", handleScroll, true);
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("scroll", handleScroll, true);
      window.removeEventListener("resize", handleResize);
    };
  }, [open]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (disabled) return;
      if (e.key.length === 1 && e.key !== " " && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        const now = Date.now();
        const previous = now - typed.current.at < TYPEAHEAD_RESET_MS ? typed.current.text : "";
        typed.current = { text: previous + searchable(e.key), at: now };
        const from = open ? highlightIdx : options.findIndex((o) => o.value === value);
        const match = findTyped(options, typed.current.text, from);
        if (!open) openWithHighlight();
        if (match >= 0) setHighlightIdx(match);
        return;
      }
      if (!open) {
        if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
          e.preventDefault();
          openWithHighlight();
        }
        return;
      }
      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          setHighlightIdx((i) => Math.min(i + 1, options.length - 1));
          break;
        case "ArrowUp":
          e.preventDefault();
          setHighlightIdx((i) => Math.max(i - 1, 0));
          break;
        case "Home":
        case "End": {
          e.preventDefault();
          const enabled = options.flatMap((o, i) => (o.disabled ? [] : [i]));
          const edge = e.key === "Home" ? enabled[0] : enabled.at(-1);
          if (edge !== undefined) setHighlightIdx(edge);
          break;
        }
        case "Tab":
          setOpen(false);
          break;
        case "Enter":
        case " ":
          e.preventDefault();
          if (highlightIdx >= 0 && !options[highlightIdx]?.disabled) {
            onChange(options[highlightIdx].value);
            setOpen(false);
          }
          break;
        case "Escape":
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);
          break;
      }
    },
    [open, highlightIdx, options, value, onChange, openWithHighlight, disabled],
  );

  const dropdown = open ? (
    <div
      className="custom-select__dropdown"
      role="listbox"
      id={listId}
      style={dropdownStyle}
      ref={dropdownRef}
    >
      {options.map((o, i) => (
        <div
          key={o.value}
          id={optionId(i)}
          role="option"
          aria-disabled={o.disabled || undefined}
          data-highlighted={i === highlightIdx}
          onMouseDown={(e) => e.preventDefault()}
          aria-selected={o.value === value}
          className={`custom-select__option${o.value === value ? " custom-select__option--selected" : ""}${o.disabled ? " custom-select__option--disabled" : ""}${i === highlightIdx ? " custom-select__option--highlighted" : ""}`}
          onClick={(e) => {
            e.preventDefault();
            if (o.disabled) return;
            onChange(o.value);
            setOpen(false);
          }}
        >
          {o.label}
          {o.value === value && (
            <span className="custom-select__check">
              <SELECT_ICONS.check size={14} />
            </span>
          )}
        </div>
      ))}
    </div>
  ) : null;

  return (
    <div
      className={`custom-select${disabled ? " custom-select--disabled" : ""} ${className ?? ""}`}
      ref={ref}
      onKeyDown={handleKeyDown}
      style={disabled ? { opacity: 0.45, userSelect: "none" } : undefined}
      data-testid={testId}
    >
      <button
        type="button"
        role="combobox"
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && highlightIdx >= 0 ? optionId(highlightIdx) : undefined}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-disabled={disabled}
        disabled={disabled}
        ref={triggerRef}
        className={`custom-select__trigger${isPlaceholder ? " custom-select__trigger--placeholder" : ""}`}
        style={
          disabled
            ? { cursor: "not-allowed", filter: "grayscale(0.3)" }
            : undefined
        }
        onClick={(e) => {
          e.stopPropagation();
          if (disabled) return;
          if (open) setOpen(false);
          else openWithHighlight();
        }}
      >
        <span className="custom-select__label">{displayLabel}</span>
        <svg
          className={`custom-select__chevron${open ? " custom-select__chevron--open" : ""}`}
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
        >
          <path
            d="M4 6l4 4 4-4"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {dropdown && createPortal(dropdown, document.body)}
    </div>
  );
}
