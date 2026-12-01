import { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { localeTag, tr, useLanguage } from '../../shared/i18n/i18n';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const parseIso = (value: string) => {
    const [y, m, d] = value.split('-').map(Number);
    return y && m && d ? new Date(y, m - 1, d) : null;
};

interface DatePickerProps {
    /** Fecha en formato yyyy-mm-dd; cadena vacía = sin elegir. */
    value: string;
    onChange: (value: string) => void;
    min?: string;
    max?: string;
    disabled?: boolean;
}

// Calendario propio: el panel nativo del navegador no sigue el estilo de la página.
// Mismo patrón de apertura/cierre que components/Select.tsx.
export function DatePicker({ value, onChange, min, max, disabled }: DatePickerProps) {
    const { language } = useLanguage();
    const locale = localeTag();
    const [open, setOpen] = useState(false);
    const [cursor, setCursor] = useState(() => parseIso(value) ?? new Date());
    const root = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        const close = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, [open]);

    function show() {
        if (disabled) return;
        setCursor(parseIso(value) ?? new Date());
        setOpen(true);
    }
    function moveMonths(delta: number) {
        setCursor(c => new Date(c.getFullYear(), c.getMonth() + delta, 1));
    }

    const startOfWeek = language === 'es' ? 1 : 0; // En español la semana empieza el lunes.
    const firstOfMonth = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const offset = (firstOfMonth.getDay() - startOfWeek + 7) % 7;
    const days = Array.from({ length: 42 }, (_, i) => new Date(cursor.getFullYear(), cursor.getMonth(), 1 - offset + i));
    const weekdays = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: 'narrow' }).format(new Date(2024, 0, 7 + ((startOfWeek + i) % 7))));
    const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(firstOfMonth);
    const today = iso(new Date());
    const outOfRange = (day: string) => Boolean((min && day < min) || (max && day > max));
    const shown = value ? parseIso(value) : null;

    return <div ref={root} className={`date-picker ${open ? 'is-open' : ''}`} onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>
        <button type="button" className={`date-trigger ${value ? '' : 'is-placeholder'}`} disabled={disabled} aria-haspopup="dialog" aria-expanded={open}
            onClick={event => { event.preventDefault(); if (open) setOpen(false); else show(); }}>
            <Calendar className="date-trigger-icon" aria-hidden="true"/>
            <span className="select-value">{shown ? new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric' }).format(shown) : tr('Select a date')}</span>
            <ChevronDown className="select-chevron" aria-hidden="true"/>
        </button>
        {open && <div className="date-pop" role="dialog" aria-label={tr('Select a date')}>
            <div className="date-pop-head">
                <button type="button" className="date-nav" aria-label={tr('Previous month')} onClick={() => moveMonths(-1)}><ChevronLeft aria-hidden="true"/></button>
                <strong>{monthLabel}</strong>
                <button type="button" className="date-nav" aria-label={tr('Next month')} onClick={() => moveMonths(1)}><ChevronRight aria-hidden="true"/></button>
            </div>
            <div className="date-week">{weekdays.map((day, i) => <span key={i}>{day}</span>)}</div>
            <div className="date-days">{days.map(day => {
                const dayIso = iso(day);
                const blocked = outOfRange(dayIso);
                return <button key={dayIso} type="button" className={`date-day ${dayIso === value ? 'is-selected' : ''} ${dayIso === today ? 'is-today' : ''}`} disabled={blocked}
                    onClick={() => { onChange(dayIso); setOpen(false); }}>{day.getDate()}</button>;
            })}</div>
        </div>}
    </div>;
}
