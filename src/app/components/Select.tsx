import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface SelectOption { value: string; label: string }

interface SelectProps {
    value: string;
    onChange: (value: string) => void;
    options: SelectOption[];
    placeholder?: string;
    disabled?: boolean;
    ariaLabel?: string;
    /** "field" para formularios; "pill" para la barra superior. */
    variant?: 'field' | 'pill';
    icon?: ReactNode;
    testId?: string;
    className?: string;
}

// Desplegable propio: la lista nativa del navegador no sigue el estilo de la página.
// Teclado: Enter/Espacio/flechas abren y recorren, Enter elige, Escape o Tab cierran.
// preventDefault en el clic: dentro de un <label>, el navegador repetiría el clic y lo cerraría.
export function Select({ value, onChange, options, placeholder, disabled, ariaLabel, variant = 'field', icon, testId, className }: SelectProps) {
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(-1);
    const root = useRef<HTMLDivElement>(null);
    const list = useRef<HTMLUListElement>(null);
    const id = useId();
    const selected = options.find(option => option.value === value);

    useEffect(() => {
        if (!open) return;
        const close = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, [open]);
    useEffect(() => {
        if (open && active >= 0) list.current?.children[active]?.scrollIntoView({ block: 'nearest' });
    }, [open, active]);

    function show() {
        if (disabled) return;
        setActive(Math.max(0, options.findIndex(option => option.value === value)));
        setOpen(true);
    }
    function choose(index: number) {
        const option = options[index];
        if (option) onChange(option.value);
        setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
        if (!open) {
            if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) { event.preventDefault(); show(); }
            return;
        }
        if (event.key === 'ArrowDown') { event.preventDefault(); setActive(index => Math.min(options.length - 1, index + 1)); }
        else if (event.key === 'ArrowUp') { event.preventDefault(); setActive(index => Math.max(0, index - 1)); }
        else if (event.key === 'Home') { event.preventDefault(); setActive(0); }
        else if (event.key === 'End') { event.preventDefault(); setActive(options.length - 1); }
        else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(active); }
        else if (event.key === 'Escape') { event.preventDefault(); setOpen(false); }
        else if (event.key === 'Tab') setOpen(false);
    }

    return <div ref={root} className={`select select-${variant} ${className ?? ''} ${open ? 'is-open' : ''} ${disabled ? 'is-disabled' : ''}`}>
        <button type="button" className="select-trigger" aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`}
            aria-label={ariaLabel} aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
            disabled={disabled} data-testid={testId} onClick={event => { event.preventDefault(); if (open) setOpen(false); else show(); }} onKeyDown={onKeyDown}>
            {icon}<span className={`select-value ${selected ? '' : 'is-placeholder'}`}>{selected?.label ?? placeholder ?? ''}</span><ChevronDown className="select-chevron" aria-hidden="true"/>
        </button>
        {open && <ul ref={list} id={`${id}-list`} className="select-list" role="listbox" aria-label={ariaLabel}>
            {options.map((option, index) => <li key={option.value} id={`${id}-${index}`} role="option" aria-selected={option.value === value}
                className={`select-option ${index === active ? 'is-active' : ''} ${option.value === value ? 'is-selected' : ''}`}
                onMouseEnter={() => setActive(index)} onMouseDown={event => event.preventDefault()} onClick={() => choose(index)}>
                <span>{option.label}</span>{option.value === value && <Check aria-hidden="true"/>}
            </li>)}
            {options.length === 0 && <li className="select-empty">{placeholder ?? '—'}</li>}
        </ul>}
    </div>;
}
