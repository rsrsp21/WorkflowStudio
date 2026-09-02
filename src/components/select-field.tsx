'use client';

import { useEffect, useId, useRef, useState } from 'react';

export interface SelectOption { value: string; label: string }

export default function SelectField({ id, ariaLabel, value, options, onChange }: { id?: string; ariaLabel?: string; value: string; options: SelectOption[]; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value) ?? options[0];
  useEffect(() => {
    function closeOutside(event: PointerEvent) { if (open && !rootRef.current?.contains(event.target as Node)) setOpen(false); }
    function closeOnEscape(event: KeyboardEvent) { if (event.key === 'Escape') setOpen(false); }
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeOnEscape); };
  }, [open]);
  return <div className="custom-select" ref={rootRef}><button className="select-trigger" id={id} type="button" role="combobox" aria-label={ariaLabel} aria-haspopup="listbox" aria-controls={menuId} aria-expanded={open} onClick={() => setOpen((current) => !current)}><span>{selected?.label ?? value}</span><span className="select-chevron" aria-hidden="true" /></button>{open && <div className="select-menu" id={menuId} role="listbox" aria-label={ariaLabel}>{options.map((option) => <button className={option.value === value ? 'select-option selected' : 'select-option'} key={option.value} type="button" role="option" aria-selected={option.value === value} onClick={() => { onChange(option.value); setOpen(false); }}>{option.label}{option.value === value && <span aria-hidden="true">✓</span>}</button>)}</div>}</div>;
}
