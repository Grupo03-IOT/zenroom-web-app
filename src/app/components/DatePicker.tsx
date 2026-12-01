import { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { localeTag, tr, useLanguage } from '../../shared/i18n/i18n';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const isoMonth = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
const parseIso = (value: string) => {
    const [y, m, d] = value.slice(0, 10).split('-').map(Number);
    return y && m ? new Date(y, m - 1, d || 1) : null;
};

/** 'date' = yyyy-mm-dd, 'month' = yyyy-mm, 'datetime' = yyyy-mm-ddTHH:mm. */
export type DatePickerMode = 'date' | 'month' | 'datetime';

interface DatePickerProps {
    /** Valor en el formato del modo; cadena vacía = sin elegir. */
    value: string;
    onChange: (value: string) => void;
    min?: string;
    max?: string;
    disabled?: boolean;
    mode?: DatePickerMode;
    /** Muestra "Borrar" para volver a dejar el campo vacío (filtros opcionales). */
    clearable?: boolean;
    placeholder?: string;
    testId?: string;
}

// Calendario propio: el panel nativo del navegador no sigue el estilo de la página.
// Mismo patrón de apertura/cierre que components/Select.tsx.
export function DatePicker({ value, onChange, min, max, disabled, mode = 'date', clearable, placeholder, testId }: DatePickerProps) {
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
    function move(delta: number) {
        setCursor(c => mode === 'month' ? new Date(c.getFullYear() + delta, c.getMonth(), 1) : new Date(c.getFullYear(), c.getMonth() + delta, 1));
    }

    const time = mode === 'datetime' ? (value.slice(11, 16) || '') : '';
    const [hour, minute] = (time || '00:00').split(':');
    function setTime(nextHour: string, nextMinute: string) {
        const day = value.slice(0, 10) || iso(new Date());
        const h = Math.min(23, Math.max(0, Number(nextHour) || 0));
        const m = Math.min(59, Math.max(0, Number(nextMinute) || 0));
        onChange(`${day}T${pad(h)}:${pad(m)}`);
    }
    function pickDay(day: string) {
        if (mode === 'datetime') onChange(`${day}T${time || '00:00'}`);
        else { onChange(day); setOpen(false); }
    }

    const startOfWeek = language === 'es' ? 1 : 0; // En español la semana empieza el lunes.
    const firstOfMonth = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const offset = (firstOfMonth.getDay() - startOfWeek + 7) % 7;
    const days = Array.from({ length: 42 }, (_, i) => new Date(cursor.getFullYear(), cursor.getMonth(), 1 - offset + i));
    const weekdays = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: 'narrow' }).format(new Date(2024, 0, 7 + ((startOfWeek + i) % 7))));
    const months = Array.from({ length: 12 }, (_, i) => new Date(cursor.getFullYear(), i, 1));
    const headLabel = mode === 'month' ? String(cursor.getFullYear()) : new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(firstOfMonth);
    const today = iso(new Date());
    // Para mes y fecha con hora se compara la parte que muestra el calendario.
    const size = mode === 'month' ? 7 : 10;
    const lower = min?.slice(0, size);
    const upper = max?.slice(0, size);
    const outOfRange = (item: string) => Boolean((lower && item < lower) || (upper && item > upper));
    const shown = value ? parseIso(value) : null;
    const label = !shown ? (placeholder ?? tr(mode === 'month' ? 'Select a month' : 'Select a date'))
        : mode === 'month' ? new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(shown)
        : new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', year: 'numeric' }).format(shown) + (mode === 'datetime' && time ? ` · ${time}` : '');
    const selectedKey = value.slice(0, size);

    return <div ref={root} className={`date-picker ${open ? 'is-open' : ''}`} onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>
        <button type="button" className={`date-trigger ${value ? '' : 'is-placeholder'}`} disabled={disabled} aria-haspopup="dialog" aria-expanded={open} data-testid={testId}
            onClick={event => { event.preventDefault(); if (open) setOpen(false); else show(); }}>
            <Calendar className="date-trigger-icon" aria-hidden="true"/>
            <span className="select-value">{label}</span>
            <ChevronDown className="select-chevron" aria-hidden="true"/>
        </button>
        {open && <div className="date-pop" role="dialog" aria-label={tr(mode === 'month' ? 'Select a month' : 'Select a date')}>
            <div className="date-pop-head">
                <button type="button" className="date-nav" aria-label={tr(mode === 'month' ? 'Previous year' : 'Previous month')} onClick={() => move(-1)}><ChevronLeft aria-hidden="true"/></button>
                <strong>{headLabel}</strong>
                <button type="button" className="date-nav" aria-label={tr(mode === 'month' ? 'Next year' : 'Next month')} onClick={() => move(1)}><ChevronRight aria-hidden="true"/></button>
            </div>
            {mode === 'month'
                ? <div className="date-months">{months.map(month => {
                    const key = isoMonth(month);
                    return <button key={key} type="button" className={`date-month ${key === selectedKey ? 'is-selected' : ''} ${key === today.slice(0, 7) ? 'is-today' : ''}`} disabled={outOfRange(key)}
                        onClick={() => { onChange(key); setOpen(false); }}>{new Intl.DateTimeFormat(locale, { month: 'short' }).format(month)}</button>;
                })}</div>
                : <>
                    <div className="date-week">{weekdays.map((day, i) => <span key={i}>{day}</span>)}</div>
                    <div className="date-days">{days.map(day => {
                        const dayIso = iso(day);
                        return <button key={dayIso} type="button" className={`date-day ${dayIso === selectedKey ? 'is-selected' : ''} ${dayIso === today ? 'is-today' : ''} ${day.getMonth() !== cursor.getMonth() ? 'is-outside' : ''}`} disabled={outOfRange(dayIso)}
                            onClick={() => pickDay(dayIso)}>{day.getDate()}</button>;
                    })}</div>
                </>}
            {(mode === 'datetime' || (clearable && value)) && <div className="date-pop-foot">
                {mode === 'datetime' && <div className="date-time" role="group" aria-label={tr('Time')}>
                    <input type="number" min={0} max={23} inputMode="numeric" aria-label={tr('Hour')} value={hour} onChange={event => setTime(event.target.value, minute)} onBlur={event => setTime(event.target.value, minute)}/>
                    <span>:</span>
                    <input type="number" min={0} max={59} step={5} inputMode="numeric" aria-label={tr('Minute')} value={minute} onChange={event => setTime(hour, event.target.value)} onBlur={event => setTime(hour, event.target.value)}/>
                </div>}
                {clearable && value && <button type="button" className="date-clear" onClick={() => { onChange(''); setOpen(false); }}>{tr('Clear')}</button>}
                {mode === 'datetime' && <button type="button" className="button primary date-done" onClick={() => setOpen(false)}>{tr('Done')}</button>}
            </div>}
        </div>}
    </div>;
}
