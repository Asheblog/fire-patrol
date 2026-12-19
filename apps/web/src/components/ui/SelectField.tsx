import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectFieldProps {
  id?: string;
  ariaLabel?: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<SelectOption>;
  placeholder?: string;
  required?: boolean;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
  variant?: 'light' | 'subtle' | 'dark';
  className?: string;
}

const VARIANT_TRIGGER_CLASS: Record<NonNullable<SelectFieldProps['variant']>, string> = {
  light:
    'w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 aria-invalid:border-red-500',
  subtle:
    'w-full h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-800 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 whitespace-nowrap',
  dark:
    'w-full py-0.5 bg-transparent text-[12px] font-medium text-white hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
};

export function SelectField({
  id,
  ariaLabel,
  value,
  onChange,
  options,
  placeholder = '请选择',
  required,
  invalid,
  describedBy,
  disabled,
  variant = 'light',
  className,
}: SelectFieldProps) {
  const autoId = useId();
  const triggerId = id || autoId;
  const listboxId = `${triggerId}-listbox`;
  const containerRef = useRef<HTMLDivElement>(null);
  const activeOptionRef = useRef<HTMLLIElement>(null);
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState<{ selected: string; active: string } | null>(null);

  const selectedOption = options.find((option) => option.value === value);
  const cursorIndex = cursor?.selected === value ? options.findIndex((option) => option.value === cursor.active) : -1;
  const activeOption = options[cursorIndex] ?? selectedOption ?? options[0];
  const activeIndex = options.indexOf(activeOption);
  const expanded = open && !disabled;
  const displayLabel = selectedOption?.label ?? placeholder;

  useEffect(() => {
    if (!expanded) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [expanded]);

  useEffect(() => {
    if (disabled && open) setOpen(false);
  }, [disabled, open]);

  useEffect(() => {
    if (expanded) activeOptionRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [expanded, activeIndex]);

  const moveTo = (option?: SelectOption) => {
    setCursor(option ? { selected: value, active: option.value } : null);
    setOpen(true);
  };

  const selectValue = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (event.key === 'Escape') {
      if (expanded) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!expanded) {
        moveTo(selectedOption ?? options[event.key === 'ArrowDown' ? 0 : options.length - 1]);
        return;
      }
      if (options.length === 0) return;
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      const next = (activeIndex + delta + options.length) % options.length;
      moveTo(options[next]);
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      moveTo(options[event.key === 'Home' ? 0 : options.length - 1]);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!expanded) {
        moveTo();
      } else if (activeOption) {
        selectValue(activeOption.value);
      } else {
        setOpen(false);
      }
      return;
    }
    if (event.key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const prefix = event.key.toLocaleLowerCase();
      const match = [...options.slice(activeIndex + 1), ...options.slice(0, activeIndex + 1)]
        .find((option) => option.label.toLocaleLowerCase().startsWith(prefix));
      if (match) {
        event.preventDefault();
        moveTo(match);
      }
    }
  };

  const isDark = variant === 'dark';

  return (
    <div ref={containerRef} className={`relative ${className || ''}`}>
      <button
        type="button"
        id={triggerId}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={expanded}
        aria-controls={expanded ? listboxId : undefined}
        aria-activedescendant={expanded && activeOption ? `${listboxId}-${activeIndex}` : undefined}
        aria-required={required || undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={(event) => {
          event.currentTarget.focus();
          if (expanded) setOpen(false);
          else moveTo();
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={handleKeyDown}
        className={`${VARIANT_TRIGGER_CLASS[variant]} inline-flex items-center justify-between gap-2 text-left cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed`}
      >
        <span className={`truncate leading-none ${!selectedOption && !isDark ? 'text-slate-400' : ''}`}>{displayLabel}</span>
        <ChevronDown
          aria-hidden="true"
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
            isDark ? 'text-slate-300' : 'text-slate-500'
          } ${expanded ? 'rotate-180' : ''}`}
        />
      </button>

      {expanded && (
        <ul
          id={listboxId}
          role="listbox"
          aria-labelledby={triggerId}
          className="absolute left-0 mt-1 z-50 w-full max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg text-xs text-slate-700"
        >
          {options.length === 0 ? (
            <li className="px-3 py-2 text-slate-400">暂无选项</li>
          ) : (
            options.map((option, index) => {
              const selected = option.value === value;
              const highlighted = index === activeIndex;
              return (
                <li
                  key={option.value}
                  id={`${listboxId}-${index}`}
                  ref={highlighted ? activeOptionRef : undefined}
                  role="option"
                  aria-selected={selected}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectValue(option.value)}
                  className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors hover:bg-slate-100 ${
                    highlighted ? 'bg-slate-100' : selected ? 'bg-blue-50/70' : ''
                  } ${selected ? 'fp-primary-text font-semibold' : 'text-slate-700'}`}
                >
                  <span className="break-words min-w-0">{option.label}</span>
                  {selected && <Check aria-hidden="true" className="w-3.5 h-3.5 shrink-0 fp-primary-text" />}
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
