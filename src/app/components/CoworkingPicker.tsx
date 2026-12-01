import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, MapPin, Search, SearchX, Star, X } from 'lucide-react';
import type { Room, Site } from '../../contexts/monitoring/domain/models';
import { monitoringApi } from '../../contexts/monitoring/infrastructure/monitoringApi';
import { tr } from '../../shared/i18n/i18n';

/** Sin mayúsculas ni tildes, para buscar "cafe" y encontrar "Café". */
function plain(value: string) {
    return value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Cada palabra buscada debe aparecer en el nombre, la dirección o el código. */
export function siteMatches(site: Site, query: string) {
    const haystack = plain(`${site.name} ${site.address} ${site.code}`);
    return plain(query).split(/\s+/).filter(Boolean).every(word => haystack.includes(word));
}

interface CoworkingPickerProps {
    token: string;
    sites: Site[];
    rooms: Room[];
    selectedSite: Site | undefined;
    onSelect: (siteId: string) => void;
}

// Buscador de coworkings para miembros: primero los que se unieron y luego todos,
// con su dirección y sus salas. El teclado no se abre hasta tocar el buscador.
export function CoworkingPicker({ token, sites, rooms, selectedSite, onSelect }: CoworkingPickerProps) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [joined, setJoined] = useState<ReadonlySet<string>>(new Set());
    const root = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const id = useId();

    // La lista de coworkings del miembro se consulta al abrir: puede haber cambiado en otra pantalla.
    useEffect(() => {
        if (!open) return;
        let cancelled = false;
        void monitoringApi.joinedSites(token)
            .then(ids => { if (!cancelled) setJoined(new Set(ids)); })
            .catch(() => { /* Sin la lista, todos aparecen juntos. */ });
        return () => { cancelled = true; };
    }, [open, token]);
    useEffect(() => {
        if (!open) return;
        const outside = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) close(); };
        const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { close(); trigger.current?.focus(); } };
        document.addEventListener('mousedown', outside);
        document.addEventListener('keydown', escape);
        return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', escape); };
    }, [open]);

    const roomCount = useMemo(() => {
        const counts = new Map<string, number>();
        for (const room of rooms) counts.set(room.siteId, (counts.get(room.siteId) ?? 0) + 1);
        return counts;
    }, [rooms]);
    const matches = sites.filter(site => siteMatches(site, query)).sort((a, b) => (a.name ?? '').localeCompare(b.name ?? ''));
    const mine = matches.filter(site => joined.has(site.id));
    const others = matches.filter(site => !joined.has(site.id));

    function close() { setOpen(false); setQuery(''); }
    function choose(site: Site) { onSelect(site.id); close(); trigger.current?.focus(); }

    const item = (site: Site) => {
        const count = roomCount.get(site.id) ?? 0;
        const selected = site.id === selectedSite?.id;
        const details = [(site.address ?? '').trim(), count === 1 ? tr('1 room') : `${count} ${tr('rooms')}`].filter(Boolean).join(' · ');
        return <li key={site.id}>
            <button type="button" className={`coworking-option ${selected ? 'is-selected' : ''}`} onClick={() => choose(site)} aria-current={selected || undefined} data-testid={`coworking-${site.code}`}>
                <span className={`coworking-badge ${joined.has(site.id) ? 'is-joined' : ''}`}>{joined.has(site.id) ? <Star /> : <MapPin />}</span>
                <span className="coworking-text"><strong>{site.name}</strong><small>{details}</small></span>
                {selected ? <Check className="coworking-check" aria-label={tr('Selected')}/> : <ChevronRight className="coworking-arrow" aria-hidden="true"/>}
            </button>
        </li>;
    };

    return <div ref={root} className={`coworking-picker ${open ? 'is-open' : ''}`}>
        <button ref={trigger} type="button" className="coworking-trigger" aria-haspopup="dialog" aria-expanded={open} aria-controls={`${id}-panel`}
            aria-label={`${tr('Select site')}: ${selectedSite?.name ?? ''}`} onClick={() => (open ? close() : setOpen(true))} data-testid="coworking-picker">
            <MapPin className="coworking-trigger-icon" aria-hidden="true"/>
            <span>{selectedSite?.name ?? tr('Select site')}</span>
            <ChevronDown className="coworking-trigger-chevron" aria-hidden="true"/>
        </button>
        {open && <>
            <button type="button" className="coworking-backdrop" aria-label={tr('Close')} onClick={close}/>
            <div id={`${id}-panel`} className="coworking-panel" role="dialog" aria-labelledby={`${id}-title`}>
                <div className="coworking-head">
                    <span className="coworking-head-icon"><MapPin /></span>
                    <div><h2 id={`${id}-title`}>{tr('Choose a coworking')}</h2><p>{sites.length} {tr('coworkings')}</p></div>
                    <button type="button" className="icon-button coworking-close" onClick={close} aria-label={tr('Close')}><X /></button>
                </div>
                <label className="coworking-search">
                    <Search aria-hidden="true"/>
                    <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={tr('Search by name or address')} aria-label={tr('Search by name or address')} data-testid="coworking-search"/>
                    {query && <button type="button" onClick={() => setQuery('')} aria-label={tr('Clear search')}><X /></button>}
                </label>
                <div className="coworking-results">
                    {matches.length === 0 && <p className="coworking-empty"><SearchX aria-hidden="true"/>{tr('No coworking matches your search.')}</p>}
                    {mine.length > 0 && <><h3>{tr('Your coworkings')}</h3><ul>{mine.map(item)}</ul></>}
                    {others.length > 0 && <>{mine.length > 0 || joined.size > 0 ? <h3>{tr('All coworkings')}</h3> : null}<ul>{others.map(item)}</ul></>}
                </div>
            </div>
        </>}
    </div>;
}
