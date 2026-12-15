import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import type { PillOption } from '../PillSelect';

// Click-to-open coloured pill (ClickUp-style property). `original` is the saved
// value; when `value` differs the pill gets an amber ring so unsaved changes
// are obvious until the page's Update button is pressed.
export default function PillDropdown({
  options,
  value,
  original,
  onChange,
  label,
}: {
  options: PillOption[];
  value: string;
  original: string;
  onChange: (value: string) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value) ?? options[0];
  const changed = value !== original;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative inline-block">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium ${current.selected} ${
          changed ? 'ring-2 ring-amber-300 ring-offset-1' : ''
        }`}
      >
        <span className={`h-2 w-2 rounded-full ${current.dot}`} />
        {current.label}
        <ChevronDown className="h-3 w-3 opacity-60" />
      </button>
      {open && (
        <ul role="listbox" className="absolute left-0 z-30 mt-1 min-w-[11rem] rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
          {options.map((o) => (
            <li key={o.value} role="option" aria-selected={o.value === value}>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  if (o.value !== value) onChange(o.value);
                }}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm text-gray-700 hover:bg-gray-50"
              >
                <span className={`h-2.5 w-2.5 rounded-full ${o.dot}`} />
                {o.label}
                {o.value === value && <Check className="ml-auto h-3.5 w-3.5 text-gray-400" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
