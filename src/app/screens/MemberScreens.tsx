import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Check, ChevronRight, FileText, Languages, LogOut, MapPin, ShieldCheck, UserRound, X } from 'lucide-react';
import { useApp } from '../App';
import { useJoinedRoom } from '../hooks/useJoinedRoom';
import { tr, useLanguage, localeTag } from '../../shared/i18n/i18n';
import { Card, Empty, StatusBadge } from '../components/Ui';
import { hasRecentReading, metricLevel, noiseReading } from '../../contexts/monitoring/domain/models';
import type { LevelMetric, MetricLevel, Room } from '../../contexts/monitoring/domain/models';
import { changePassword, updateMe } from '../../contexts/identity/infrastructure/identityApi';
import { ApiError } from '../../shared/api/http';
import searchIcon from '../../shared/assets/member-icon-search.svg';
import noiseIcon from '../../shared/assets/member-icon-volume-up.svg';
import tempIcon from '../../shared/assets/member-icon-thermostat.svg';
import groupIcon from '../../shared/assets/member-icon-group.svg';
export function MemberRooms() {
    const { rooms, statusFor, openRoom, session, thresholdsFor } = useApp();
    // Solo con lecturas recientes: una lectura vieja marcada "en rango" confundiría.
    const levelOf = (room: Room, metric: LevelMetric, value: number | null | undefined) => hasRecentReading(room) ? metricLevel(metric, value, thresholdsFor(room)) : undefined;
    const { membership } = useJoinedRoom(session.token, true);
    const [search, setSearch] = useState('');
    const [filters, setFilters] = useState<string[]>([]);
    const filtered = useMemo(() => rooms.filter(room => {
        if (!room.displayName.toLowerCase().includes(search.toLowerCase()))
            return false;
        if (filters.includes('Quiet') && (room.latest?.laeq ?? 100) >= 50)
            return false;
        if (filters.includes('Cool') && (room.latest?.tempC ?? 100) >= 24)
            return false;
        if (filters.includes('Free now') && (!hasRecentReading(room) || (room.latest?.occupiedPct ?? 100) > 50))
            return false;
        if (filters.includes('Floor 2') && room.floor !== '2')
            return false;
        return true;
    }), [rooms, search, filters]);
    function toggle(filter: string) { setFilters(old => old.includes(filter) ? old.filter(item => item !== filter) : [...old, filter]); }
    return <><div className="member-filter-row"><label className="room-search"><span className="room-search-label">{tr("Search")}</span><span className="room-search-box"><img src={searchIcon} alt=""/><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder={tr("Search a room")} data-testid="room-search"/>{search && <button type="button" onClick={() => setSearch('')} aria-label={tr('Clear search')}><X aria-hidden="true"/></button>}</span></label><div className="button-group">{['Quiet', 'Cool', 'Free now', ...(rooms.some(room => room.floor === '2') ? ['Floor 2'] : [])].map(filter => <button key={filter} className={`button small ${filters.includes(filter) ? 'selected' : 'outline'}`} onClick={() => toggle(filter)}>{tr(filter)}</button>)}</div></div><div className="legend"><StatusBadge status="optimal"/><StatusBadge status="moderate"/><StatusBadge status="bad"/></div>{filtered.length ? <div className="member-room-grid">{filtered.map(room => <button key={room.id} className="card member-room-card" onClick={() => openRoom(room)}><div className="card-heading"><div><strong>{room.displayName}</strong>{membership?.roomId === room.id && <span className="joined-badge" data-testid="your-room"><Check aria-hidden="true"/>{tr('Your room')}</span>}<small>{tr("Floor ")}{room.floor || '—'} · {room.capacity ?? 1} {tr((room.capacity ?? 1) === 1 ? 'person' : 'people')}</small></div><StatusBadge status={statusFor(room)}/></div><div className="mini-metrics"><MiniMetric level={levelOf(room, 'laeq', noiseReading(room.latest).value)}><span><img src={noiseIcon} alt=""/>{tr(noiseReading(room.latest).label)}</span><strong>{noiseReading(room.latest).value?.toFixed(0) ?? '—'} {noiseReading(room.latest).unit}</strong></MiniMetric><MiniMetric level={levelOf(room, 'temp_c', room.latest?.tempC)}><span><img src={tempIcon} alt=""/>{tr("Temp.")}</span><strong>{room.latest?.tempC?.toFixed(1) ?? '—'}{tr(" \u00B0C")}</strong></MiniMetric><div><span><img src={groupIcon} alt=""/>{tr("Presence")}</span><strong>{!hasRecentReading(room) ? '—' : (room.latest?.occupiedPct ?? 0) > 50 ? tr('Occupied') : tr('Free')}</strong></div></div>{room.latest?.forecast && room.latest.forecast.probability >= 0.85 && <div className="forecast-warning" role="status">{tr('Early temperature warning')}: {Math.round(room.latest.forecast.probability * 100)}% · {room.latest.forecast.horizonMin} {tr('min forecast')}</div>}<small>{tr('Last reading')} {room.latest ? new Date(room.latest.ts).toLocaleString(localeTag()) : '—'}</small></button>)}</div> : <Empty title="No rooms match" detail="Try another search or remove a filter." action=<button className="button outline" onClick={() => { setSearch(''); setFilters([]); }}>{tr("Clear filters")}</button>/>}</>;
}
const miniLevelLabels: Record<MetricLevel, string> = { 'in-range': 'In range', near: 'Near the limit', out: 'Out of range' };
/** Medida de la tarjeta de sala; con lectura reciente se colorea según esté en su rango, cerca del límite o fuera. */
function MiniMetric({ level, children }: { level?: MetricLevel; children: ReactNode }) {
    return <div className={level ? `mini-level mini-${level}` : undefined}>{children}{level && <em className="mini-level-tag">{tr(miniLevelLabels[level])}</em>}</div>;
}
/** Iniciales para el avatar: primera letra del nombre y del apellido. */
function initials(name: string) {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    return ((parts[0]?.[0] ?? 'S') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}
export function MemberProfile() {
    const { session, selectedSite, signOut, navigate, notify, renameSession } = useApp();
    const { language } = useLanguage();
    const [name, setName] = useState(session.name);
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [confirm, setConfirm] = useState('');
    const [busy, setBusy] = useState<'name' | 'password' | null>(null);
    const roleLabel = session.platform ? 'Platform administrator' : session.role === 'ADMIN' ? 'Coworking administrator' : 'Member';
    const passwordProblem = next && next.length < 8 ? 'Use at least 8 characters.' : confirm && next !== confirm ? 'The passwords do not match.' : '';
    async function saveName(event: React.FormEvent) {
        event.preventDefault();
        setBusy('name');
        try {
            const updated = await updateMe(session.token, name.trim());
            renameSession(updated.displayName);
            notify(tr('Profile updated.'));
        }
        catch (cause) { notify(cause instanceof Error ? cause.message : tr('Could not update the profile')); }
        finally { setBusy(null); }
    }
    async function savePassword(event: React.FormEvent) {
        event.preventDefault();
        if (passwordProblem) return;
        setBusy('password');
        try {
            await changePassword(session.token, current, next);
            setCurrent(''); setNext(''); setConfirm('');
            notify(tr('Password changed.'));
        }
        catch (cause) {
            notify(cause instanceof ApiError && cause.code === 'IAM_CURRENT_PASSWORD_INCORRECT' ? tr('The current password is not correct.') : cause instanceof Error ? cause.message : tr('Could not change the password'));
        }
        finally { setBusy(null); }
    }
    return <div className="content-with-aside wide">
        <div className="aside-stack">
            <Card className="profile-card"><div className="profile-head"><div className="profile-avatar" aria-hidden="true">{initials(session.name)}</div><div className="profile-identity"><h2>{session.name}</h2><p>{session.email}</p></div></div><ul className="profile-facts" aria-label={tr('Account details')}><li><span className="profile-fact-icon">{session.role === 'ADMIN' ? <ShieldCheck /> : <UserRound />}</span><span><small>{tr("Role")}</small><strong>{tr(roleLabel)}</strong></span></li>{session.role === 'ADMIN' && <li><span className="profile-fact-icon"><MapPin /></span><span><small>{tr("Site")}</small><strong>{selectedSite?.name || '—'}</strong></span></li>}<li><span className="profile-fact-icon"><Languages /></span><span><small>{tr("Language")}</small><strong>{language === 'es' ? 'Español' : 'English'}</strong></span></li></ul></Card>
            <Card><h2>{tr('Edit profile')}</h2><form onSubmit={saveName}><label>{tr('Name')}<input value={name} onChange={event => setName(event.target.value)} maxLength={128} required/></label><label>{tr('Email')}<input value={session.email} disabled/></label><p className="muted">{tr('The email is your sign-in and cannot be changed.')}</p><div className="button-row"><button type="button" className="button outline" disabled={name === session.name} onClick={() => setName(session.name)}>{tr('Cancel')}</button><button className="button primary" disabled={busy !== null || !name.trim() || name.trim() === session.name}>{tr('Save')}</button></div></form></Card>
            <Card><h2>{tr('Change password')}</h2><form onSubmit={savePassword}><label>{tr('Current password')}<input type="password" autoComplete="current-password" value={current} onChange={event => setCurrent(event.target.value)} required/></label><label>{tr('New password')}<input type="password" autoComplete="new-password" minLength={8} maxLength={72} value={next} onChange={event => setNext(event.target.value)} required/></label><label>{tr('Confirm new password')}<input type="password" autoComplete="new-password" value={confirm} onChange={event => setConfirm(event.target.value)} required/></label>{passwordProblem && <p className="form-error" role="alert">{tr(passwordProblem)}</p>}<div className="button-row"><button className="button primary" disabled={busy !== null || !current || !next || !confirm || !!passwordProblem}>{tr('Change password')}</button></div></form></Card>
        </div>
        <Card className="profile-links-card"><h2>{tr("Account links")}</h2><nav className="profile-links" aria-label={tr("Account links")}><button type="button" className="profile-link-row" onClick={() => navigate('terms')}><span className="profile-fact-icon"><FileText /></span><span>{tr("Terms of Service")}</span><ChevronRight className="profile-link-arrow" aria-hidden="true"/></button><button type="button" className="profile-link-row" onClick={() => navigate('privacy')}><span className="profile-fact-icon"><ShieldCheck /></span><span>{tr("Privacy Policy")}</span><ChevronRight className="profile-link-arrow" aria-hidden="true"/></button></nav><button type="button" className="profile-signout" onClick={signOut}><LogOut aria-hidden="true"/>{tr("Sign out")}</button></Card>
    </div>;
}

