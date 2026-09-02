'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

type OpenSelect = { element: HTMLSelectElement; left: number; top: number; width: number };

export default function SelectEnhancer() {
  const [open, setOpen] = useState<OpenSelect | null>(null);

  useEffect(() => {
    document.querySelectorAll('select.select-open').forEach((select) => select.classList.remove('select-open'));
    open?.element.classList.add('select-open');
    return () => open?.element.classList.remove('select-open');
  }, [open]);

  useEffect(() => {
    function show(select: HTMLSelectElement) {
      if (select.disabled) return;
      const rect = select.getBoundingClientRect();
      setOpen((current) => current?.element === select ? null : { element: select, left: rect.left, top: rect.bottom + 6, width: rect.width });
    }
    function pointerDown(event: PointerEvent) {
      const select = event.target instanceof HTMLSelectElement ? event.target : null;
      if (select) { event.preventDefault(); show(select); return; }
      setOpen((current) => current && event.target instanceof Node && !document.querySelector('.global-select-menu')?.contains(event.target) ? null : current);
    }
    function keyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') { setOpen(null); return; }
      if (event.target instanceof HTMLSelectElement && ['Enter', ' ', 'ArrowDown'].includes(event.key)) { event.preventDefault(); show(event.target); }
    }
    function close() { setOpen(null); }
    document.addEventListener('pointerdown', pointerDown, true);
    document.addEventListener('keydown', keyDown, true);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => { document.removeEventListener('pointerdown', pointerDown, true); document.removeEventListener('keydown', keyDown, true); window.removeEventListener('resize', close); window.removeEventListener('scroll', close, true); };
  }, []);

  if (!open) return null;
  const options = Array.from(open.element.options);
  return createPortal(<div className="global-select-menu" role="listbox" aria-label={open.element.getAttribute('aria-label') ?? undefined} style={{ left: open.left, top: open.top, width: open.width }}>{options.map((option) => <button className={option.value === open.element.value ? 'select-option selected' : 'select-option'} type="button" role="option" aria-selected={option.value === open.element.value} disabled={option.disabled} key={option.value} onClick={() => { open.element.value = option.value; open.element.dispatchEvent(new Event('change', { bubbles: true })); setOpen(null); }}>{option.label}{option.value === open.element.value && <span aria-hidden="true">✓</span>}</button>)}</div>, document.body);
}
