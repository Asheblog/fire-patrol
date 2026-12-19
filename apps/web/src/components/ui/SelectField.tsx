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
  disabled?: boolean;
  variant?: 'light' | 'subtle' | 'dark';
  className?: string;
}

const VARIANT_TRIGGER_CLASS: Record<NonNullable<SelectFieldProps['variant']>, string> = {
  light:
    'w-full h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500',
  subtle:
    'h-9 px-3 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-800 hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 whitespace-nowrap',
  dark:
    'w-full py-0.5 bg-transparent text-[12px] font-medium text-white hover:text-slate-100 focus:outline-none',
};

export function SelectField({
  id,
  ariaLabel,
  value,
  onChange,
  options,
  placeholder = '请选择',
  required,
  disabled,
  variant = 'light',
  className,
}: SelectFieldProps) {
  const autoId = useId();
  const triggerId = id || autoId;
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);

  const selectedIndex = options.findIndex((opt) => opt.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;
  const displayLabel = selectedOption?.label ?? placeholder;

  useEffect(() => {
    if (!open) return;
    const handleMouseDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    return () => document.removeEventListener('mousedown', handleMouseDown);
  }, [open]);

  useEffect(() => {
    if (disabled && open) setOpen(false);
  }, [disabled, open]);

  const openMenu = () => {
    if (disabled) return;
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  };

  const selectValue = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (event.key === 'Escape') {
      if (open) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
      }
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        openMenu();
        return;
      }
      if (options.length === 0) return;
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      const current = activeIndex >= 0 ? activeIndex : selectedIndex >= 0 ? selectedIndex : 0;
      const next = (current + delta + options.length) % options.length;
      setActiveIndex(next);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else if (activeIndex >= 0 && options[activeIndex]) {
        selectValue(options[activeIndex].value);
      } else {
        setOpen(false);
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
        aria-expanded={open}
        aria-required={required || undefined}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
        className={`${VARIANT_TRIGGER_CLASS[variant]} inline-flex items-center justify-between gap-2 text-left cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed`}
      >
        <span className={`truncate leading-none ${!selectedOption && !isDark ? 'text-slate-400' : ''}`}>{displayLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
            isDark ? 'text-slate-300' : 'text-slate-500'
          } ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-labelledby={triggerId}
          className="absolute left-0 mt-1 z-50 w-full min-w-[150px] max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg text-xs text-slate-700"
        >
          {options.length === 0 ? (
            <li className="px-3 py-2 text-slate-400">暂无选项</li>
          ) : (
            options.map((option, index) => {
              const selected = option.value === value;
              const highlighted = index === activeIndex;
              return (
                <li key={option.value || '__empty__'} role="option" aria-selected={selected}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => selectValue(option.value)}
                    className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                      selected ? 'fp-primary-text font-semibold bg-blue-50/70' : highlighted ? 'bg-slate-50 text-slate-900' : 'text-slate-700'
                    }`}
                  >
                    <span className="truncate">{option.label}</span>
                    {selected && <Check className="w-3.5 h-3.5 shrink-0 fp-primary-text" />}
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
