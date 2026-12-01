import { useEffect, useState } from 'react';
import { Select } from '../components/Select';
import { DatePicker } from '../components/DatePicker';
import { useJoinedRoom } from '../hooks/useJoinedRoom';
import { useLiveSample } from '../hooks/useLiveSample';
import { Activity, Bell, Check, CircleCheck, Download, Trash2, CloudOff, Copy, DoorOpen, Info, Plus, Radio, Settings2, Thermometer, TriangleAlert, Users, Volume2 } from 'lucide-react';
import { useApp } from '../App';
import { tr, useLanguage, localeTag } from '../../shared/i18n/i18n';
import { dateTime, decimal } from '../../shared/format/dates';
import { alertRoomName, ruleLabel } from './AlertsScreen';
import { DiscomfortReportsPanel } from './DiscomfortScreens';
import { BackButton, Card, Empty, Kpi, StatusBadge, Unavailable } from '../components/Ui';
import { SensorReadings } from '../components/SensorReadings';
import { defaultRoomType, hasRecentReading, metricLevel, noiseReading, occupancyPeople, roomStatus } from '../../contexts/monitoring/domain/models';
import type { Device, Room, RoomMembership, Reading } from '../../contexts/monitoring/domain/models';
import { ApiError } from '../../shared/api/http';
import { ensureDefaultRoomType, monitoringApi } from '../../contexts/monitoring/infrastructure/monitoringApi';
import { alertingApi } from '../../contexts/alerting/infrastructure/alertingApi';
import type { Threshold } from '../../contexts/alerting/domain/models';
import { createEdgeCredential, listEdgeCredentials, listUsers, revokeEdgeCredential, setUserActive } from '../../contexts/identity/infrastructure/identityApi';
import type { EdgeCredential, UserResource } from '../../contexts/identity/infrastructure/identityApi';
import roomKpiIcon from '../../shared/assets/icon-meeting-room1.svg';
import okKpiIcon from '../../shared/assets/icon-check-circle.svg';
import alertKpiIcon from '../../shared/assets/icon-notifications2.svg';
import occupiedKpiIcon from '../../shared/assets/icon-group1.svg';
const metricLabels: Record<string, [
    string,
    string
]> = { laeq: ['Noise (LAeq)', 'dB(A)'], l10: ['Peaks (L10)', 'dB(A)'], ppd: ['Discomfort (PPD)', '%'], temp_c: ['Temperature', '°C'], rh_pct: ['Humidity', '%'], occupied_pct: ['Occupied time', '%'] };
function fmt(value: number | null | undefined, suffix = '') { return value == null ? '—' : `${Number(value.toFixed(1))}${suffix}`; }
function peopleText(room: Room) { const people = occupancyPeople(room); return people == null ? tr('Occupancy not available') : `${people} ${tr(people === 1 ? 'person' : 'people')}`; }
function parseCapacity(text: string): number | null | undefined { const value = text.trim(); if (!value) return undefined; const number = Number(value); return Number.isInteger(number) && number >= 1 && number <= 500 ? number : null; }
function download(name: string, content: string, mime = 'text/csv') { const blob = new Blob([content], { type: mime }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url); }
export function Overview() {
    const { rooms, statusFor, alertFor, openRoom, navigate, openAlerts } = useApp();
    const { language } = useLanguage();
    const [floor, setFloor] = useState('all');
    const shown = rooms.filter(room => floor === 'all' || (room.floor || '') === floor);
    const optimal = rooms.filter(room => statusFor(room) === 'optimal').length;
    const occupied = rooms.filter(room => hasRecentReading(room) && (room.latest?.occupiedPct ?? 0) > 50).length;
    return <>
    <div className="kpi-grid four"><Kpi icon=<img src={roomKpiIcon} alt=""/> label="Rooms monitored" value={rooms.length} suffix="rooms"/><Kpi icon=<img src={okKpiIcon} alt=""/> label="Optimal rooms" value={optimal} suffix={`${tr('of')} ${rooms.length}`} status="optimal"/><Kpi icon=<img src={alertKpiIcon} alt=""/> label="Active alerts" value={openAlerts ? openAlerts.length : '—'} suffix={openAlerts ? 'open' : 'unavailable'}/><Kpi icon=<img src={occupiedKpiIcon} alt=""/> label="Rooms occupied" value={rooms.some(hasRecentReading) ? occupied : '—'} suffix={`${tr("of")} ${rooms.length}`}/></div>
    <div className="overview-grid"><Card className="heatmap"><div className="card-header"><h2>{tr("Heat map")}</h2><div className="button-group"><button className={`button small ${floor === 'all' ? 'primary' : 'outline'}`} onClick={() => setFloor('all')}>{tr("All floors")}</button>{[...new Set(rooms.map(room => room.floor || ''))].sort().map(item => <button className={`button small ${floor === item ? 'primary' : 'outline'}`} key={item} onClick={() => setFloor(item)}>{item ? <>{tr("Floor ")}{item}</> : tr("No floor assigned")}</button>)}</div></div><div className="heatmap-tiles">{shown.map(room => <button className={`room-tile tile-${statusFor(room)}`} key={room.id} onClick={() => openRoom(room)} title={alertFor(room) ? `${tr('Active alert')}: ${ruleLabel(alertFor(room)!.rule)}` : undefined}><strong>{room.displayName}</strong><span>{room.latest ? `${fmt(noiseReading(room.latest).value)} ${noiseReading(room.latest).unit} · ${fmt(room.latest.tempC)} °C · ${hasRecentReading(room) ? tr((room.latest.occupiedPct ?? 0) > 50 ? 'Occupied' : 'Free') : tr('No recent data')}` : tr('No recent reading')}</span><small>{room.latest ? new Date(room.latest.ts).toLocaleString(localeTag()) : '—'}</small>{alertFor(room) && <small>{tr('Active alert')}: {ruleLabel(alertFor(room)!.rule)}</small>}<StatusBadge status={statusFor(room)}/></button>)}</div><div className="legend"><StatusBadge status="optimal"/><StatusBadge status="moderate"/><StatusBadge status="bad"/><StatusBadge status="no-data"/></div></Card>
      <div className="overview-side"><Card data-testid="overview-open-alerts"><h2>{tr("Rooms needing attention")}</h2>{openAlerts == null ? <p className="muted" role="status">{tr("Could not load alerts from Cloud API.")}</p> : openAlerts.length === 0 ? <p className="muted">{tr("No open alerts.")}</p> : <ul className="plain-list">{openAlerts.slice(0, 4).map(alert => <li key={alert.id}><button className="attention-row" onClick={() => navigate('alerts')}><span><strong>{alertRoomName(alert, rooms)}</strong><small>{ruleLabel(alert.rule)} · {dateTime(alert.openedAt, language)}</small></span><span className="status status-bad"><i />{tr('Open')}</span></button></li>)}</ul>}<button className="button outline full" onClick={() => navigate('alerts')}><Bell />{tr(" View all alerts")}</button></Card><Card><h2>{tr("Occupancy · latest reading")}</h2>{rooms.map(room => <div className="progress-row" key={room.id} data-testid="room-occupancy"><div><span>{room.displayName}</span><strong>{peopleText(room)}</strong></div></div>)}</Card></div>
    </div>
  </>;
}
export function AdminRooms() {
    const { session, rooms, roomTypes, sites, selectedSite, selectSite, setRooms, setSites, notify, refresh } = useApp();
    const [editId, setEditId] = useState<string>('');
    const [addingSite, setAddingSite] = useState(false);
    const [newSite, setNewSite] = useState({ code: '', name: '', address: '', timezone: 'America/Lima' });
    const [addingRoom, setAddingRoom] = useState(false);
    const [newRoom, setNewRoom] = useState({ siteId: '', displayName: '', capacity: '' });
    const [capacityEdit, setCapacityEdit] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const chosen = rooms.find(room => room.id === editId) || rooms[0];
    const capacityText = capacityEdit ?? String(chosen?.capacity ?? '');
    useEffect(() => { setCapacityEdit(null); }, [chosen?.id]);
    function openAddRoom() {
        setNewRoom({ siteId: selectedSite?.id || sites[0]?.id || '', displayName: '', capacity: '' });
        setAddingRoom(true);
    }
    const newCapacity = parseCapacity(newRoom.capacity);
    async function addRoom(event: React.FormEvent) {
        event.preventDefault();
        if (newCapacity === null) { notify(tr('Enter a whole number between 1 and 500.')); return; }
        setBusy(true);
        try {
            // Cada sala nueva recibe el tipo interno del local para que se le apliquen los umbrales.
            const known = newRoom.siteId === selectedSite?.id && roomTypes.length ? roomTypes : undefined;
            const type = await ensureDefaultRoomType(session.token, newRoom.siteId, known);
            const created = await monitoringApi.createRoom(session.token, { siteId: newRoom.siteId, displayName: newRoom.displayName.trim(), roomTypeId: type.id, capacity: newCapacity });
            if (created.siteId === selectedSite?.id) setRooms(items => [...items.filter(room => room.id !== created.id), created]);
            else selectSite(created.siteId);
            setAddingRoom(false);
            setEditId(created.id);
            notify(tr('Room created.'));
            await refresh();
        }
        catch (cause) {
            notify(cause instanceof ApiError && cause.code === 'MONITORING_ROOM_NAME_DUPLICATED' ? tr('A room with this name already exists in this site.') : cause instanceof Error ? cause.message : tr('Could not create room'));
        }
        finally { setBusy(false); }
    }
    async function savePeople(event: React.FormEvent) {
        event.preventDefault();
        const capacity = parseCapacity(capacityText);
        if (!chosen || capacity == null) { notify(tr('Enter a whole number between 1 and 500.')); return; }
        setBusy(true);
        try {
            const updated = await monitoringApi.updateRoom(session.token, chosen.id, { capacity });
            setRooms(items => items.map(room => room.id === chosen.id ? { ...room, ...updated, latest: updated.latest ?? room.latest } : room));
            setCapacityEdit(null);
            notify(tr('People saved.'));
        }
        catch (cause) {
            notify(cause instanceof Error ? cause.message : tr('Could not save people'));
        }
        finally { setBusy(false); }
    }
    async function removeRoom() {
        if (!chosen) return;
        setBusy(true);
        try {
            await monitoringApi.deleteRoom(session.token, chosen.id);
            setRooms(items => items.filter(room => room.id !== chosen.id));
            setEditId('');
            setDeleting(false);
            notify(`${chosen.displayName}: ${tr('room deleted.')}`);
            await refresh();
        }
        catch (cause) { notify(cause instanceof Error ? cause.message : tr('Could not delete the room')); }
        finally { setBusy(false); }
    }
    async function addSite(event: React.FormEvent) {
        event.preventDefault();
        try {
            const created = await monitoringApi.createSite(session.token, newSite);
            setSites(items => [...items, created]);
            setAddingSite(false);
            setNewSite({ code: '', name: '', address: '', timezone: 'America/Lima' });
            notify('Site created.');
        }
        catch (cause) {
            notify(cause instanceof Error ? cause.message : 'Could not create site');
        }
    }
    return <><div className="toolbar"><div className="button-group">{sites.map(site => <button key={site.id} className={`button small ${selectedSite?.id === site.id ? 'primary' : 'outline'}`} onClick={() => selectSite(site.id)} disabled={selectedSite?.id === site.id}>{site.name}</button>)}</div><div className="toolbar-spacer"/><button className="button outline" onClick={() => setAddingSite(true)}><Plus />{tr("Add site")}</button><button className="button primary" onClick={openAddRoom} disabled={!sites.length}><Plus />{tr("Add room")}</button></div>
    <div className="content-with-aside"><Card className="table-card"><div className="table-scroll"><table><thead><tr><th>{tr("Room")}</th><th>{tr("Code")}</th><th>{tr("Floor")}</th><th>{tr("People when occupied")}</th></tr></thead><tbody>{rooms.map(room => <tr key={room.id} onClick={() => setEditId(room.id)} className={`clickable ${chosen?.id === room.id ? 'selected-row' : ''}`}><td>{room.displayName}</td><td>{room.code}</td><td>{room.floor || '—'}</td><td>{room.capacity ?? 1}</td></tr>)}</tbody></table>{!rooms.length && <p className="table-empty">{tr('This site has no rooms yet.')}</p>}</div></Card>
    <Card id="edit-room-card"><h2>{tr("Edit room")}</h2><p className="muted">{tr("Choose a room in the table or in the list.")}</p><form onSubmit={savePeople}><label>{tr("Room")}<Select value={chosen?.id || ''} onChange={setEditId} disabled={!rooms.length} placeholder={tr("No rooms")} options={rooms.map(room => ({ value: room.id, label: room.displayName }))}/></label><label>{tr("People when occupied (1-500)")}<input type="number" min="1" max="500" step="1" value={capacityText} onChange={event => setCapacityEdit(event.target.value)} disabled={!chosen} data-testid="room-capacity"/></label><p className="muted">{tr("Leave empty to use 1 person.")}</p><div className="button-row"><button type="button" className="button outline" onClick={() => setCapacityEdit(null)} disabled={capacityEdit == null}>{tr("Cancel")}</button><button className="button primary" disabled={busy || !chosen || parseCapacity(capacityText) == null}>{tr("Save")}</button></div></form><div className="danger-zone"><button type="button" className="button danger full" disabled={busy || !chosen} onClick={() => setDeleting(true)} data-testid="delete-room"><Trash2 />{tr("Delete room")}</button></div></Card></div>
    {deleting && chosen && <div className="modal-backdrop"><div className="card modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-room-title"><h2 id="delete-room-title">{tr("Delete room")} {chosen.displayName}?</h2><p className="muted">{tr("The room disappears from the site together with its devices. Its history of readings, alerts and reports is kept, and you can register the devices again in another room with the same code.")}</p><div className="inline-note">{tr("If a device keeps sending data with this room code, the room will be created again automatically.")}</div><div className="button-row"><button type="button" className="button outline" onClick={() => setDeleting(false)} autoFocus>{tr("Cancel")}</button><button type="button" className="button danger-solid" disabled={busy} onClick={() => void removeRoom()} data-testid="confirm-delete-room"><Trash2 />{tr("Delete room")}</button></div></div></div>}
    {addingRoom && <div className="modal-backdrop"><form className="card modal" onSubmit={addRoom}><h2>{tr("Add room")}</h2><label>{tr("Site")}<Select value={newRoom.siteId} onChange={siteId => setNewRoom({ ...newRoom, siteId })} options={sites.map(site => ({ value: site.id, label: site.name }))}/></label><label>{tr("Room name")}<input value={newRoom.displayName} onChange={e => setNewRoom({ ...newRoom, displayName: e.target.value })} maxLength={120} required/></label><label>{tr("People when occupied (1-500)")}<input type="number" min="1" max="500" step="1" value={newRoom.capacity} onChange={e => setNewRoom({ ...newRoom, capacity: e.target.value })}/></label><p className="muted">{tr("Leave empty to use 1 person.")}</p><div className="button-row"><button type="button" className="button outline" onClick={() => setAddingRoom(false)}>{tr("Cancel")}</button><button className="button primary" disabled={busy || !newRoom.siteId || !newRoom.displayName.trim() || newCapacity === null}>{tr("Add room")}</button></div></form></div>}
    {addingSite && <div className="modal-backdrop"><form className="card modal" onSubmit={addSite}><h2>{tr("Add site")}</h2><label>{tr("Name")}<input value={newSite.name} onChange={e => setNewSite({ ...newSite, name: e.target.value })} required/></label><label>{tr("Code")}<input value={newSite.code} onChange={e => setNewSite({ ...newSite, code: e.target.value })} required/></label><label>{tr("Address")}<input value={newSite.address} onChange={e => setNewSite({ ...newSite, address: e.target.value })}/></label><div className="button-row"><button type="button" className="button outline" onClick={() => setAddingSite(false)}>{tr("Cancel")}</button><button className="button primary">{tr("Add site")}</button></div></form></div>}
  </>;
}
type RangeKey = '1h' | '24h' | '7d' | 'custom';
const rangeHours: Record<Exclude<RangeKey, 'custom'>, number> = { '1h': 1, '24h': 24, '7d': 168 };
const rangeLabels: Record<RangeKey, string> = { '1h': 'Last available hour', '24h': 'Last 24 hours', '7d': 'Last 7 days', custom: 'Custom range' };
const rangeButtons: Record<RangeKey, string> = { '1h': '1 hour', '24h': '24 hours', '7d': '7 days', custom: 'Custom' };
const chartMetricLabels = { noise: 'Noise', temperature: 'Temperature', humidity: 'Humidity', occupancy: 'Occupancy' } as const;
export function RoomDetail({ member }: {
    member: boolean;
}) {
    const { selectedRoom: room, devices, session, statusFor, thresholdsFor, alertFor, navigate, notify } = useApp();
    const { membership, join, leave, busy: joining } = useJoinedRoom(session.token, member);
    const joinedHere = !!room && membership?.roomId === room.id;
    // Un miembro ocupa una sala a la vez: unirse a otra lo cambia de sala (y de coworking si es de otro).
    async function toggleJoin() {
        if (!room) return;
        try {
            if (joinedHere) { await leave(); notify(tr('You left this room and its coworking.')); }
            else { await join(room.id); notify(tr('You joined this room. The coworking administrators can now see you as a member.')); }
        }
        catch (cause) { notify(cause instanceof Error ? cause.message : tr('Could not update your membership')); }
    }
    const { language } = useLanguage();
    const [readings, setReadings] = useState<Reading[]>([]);
    const [metric, setMetric] = useState<'noise' | 'temperature' | 'humidity' | 'occupancy'>('noise');
    const [range, setRange] = useState<RangeKey>('1h');
    const [customFrom, setCustomFrom] = useState('');
    const [customTo, setCustomTo] = useState('');
    const [thresholds, setThresholds] = useState<Threshold[]>([]);
    const live = useLiveSample(session.token, room?.id);
    const rangeInvalid = range === 'custom' && (!customFrom || !customTo || customFrom >= customTo);
    // La serie solo se vacía al cambiar de sala o de rango; un minuto nuevo la actualiza sin parpadeo.
    useEffect(() => { setReadings([]); }, [room?.id, range, customFrom, customTo]);
    useEffect(() => {
        if (!room || rangeInvalid) return;

        let cancelled = false;
        // Conserva visible el último tramo registrado cuando el dispositivo está desconectado.
        const to = range === 'custom' ? new Date(customTo) : new Date(new Date(room.latest?.ts || Date.now()).getTime() + 60000);
        const from = range === 'custom' ? new Date(customFrom) : new Date(to.getTime() - rangeHours[range] * 3600000);
        void monitoringApi.readings(session.token, room.id, from.toISOString(), to.toISOString()).then(data => {
            if (!cancelled) setReadings(data);
        }).catch(cause => { if (!cancelled) notify(cause instanceof Error ? cause.message : 'Could not load readings'); });
        return () => { cancelled = true; };
    }, [room?.id, room?.latest?.ts, session.token, range, customFrom, customTo, rangeInvalid]);
    useEffect(() => {
        setThresholds([]);
        if (member || !room?.roomTypeId) return;
        let cancelled = false;
        void alertingApi.thresholds(session.token, room.roomTypeId).then(data => { if (!cancelled) setThresholds(data); }).catch(() => { });
        return () => { cancelled = true; };
    }, [room?.roomTypeId, session.token, member]);
    if (!room)
        return <Empty title="Select a room" detail="Open a room from the directory." action=<button className="button primary" onClick={() => navigate(member ? 'member-rooms' : 'rooms')}>{tr("View rooms")}</button>/>;
    // Con muestra en vivo, ruido, temperatura, humedad y sensores muestran el valor de hace pocos
    // segundos; la ocupación sigue siendo la del minuto. Sin ella, todo sale del minuto agregado.
    const shown: Room = live ? { ...room, latest: {
        ...(room.latest ?? { laeq: null, tempC: null, rhPct: null, ppd: null, thermalVerdict: null, occupiedPct: null, complete: false }),
        ts: new Date(Date.now() - live.ageS * 1000).toISOString(),
        laeq: live.laeq ?? room.latest?.laeq ?? null, tempC: live.tempC, rhPct: live.rhPct,
        sensors: { ...(room.latest?.sensors ?? { potentiometer: 0, button1: false, button2: false, button3: false }),
            sampledAt: live.sampledAt, movement: !!live.movement, distanceCm: live.distanceCm },
    } } : room;
    const status = live ? roomStatus(shown, thresholdsFor(room)) : statusFor(room);
    const noise = noiseReading(shown.latest);
    // Solo con lecturas recientes: marcar datos históricos como "en rango" confundiría.
    const levelOf = (metric: 'laeq' | 'temp_c' | 'rh_pct', value: number | null | undefined) => hasRecentReading(shown) ? metricLevel(metric, value, thresholdsFor(room)) : undefined;
    const values = readings.map(item => metric === 'noise' ? (noise.potentiometer ? item.sensors?.potentiometer : item.acoustic?.laeq) : metric === 'temperature' ? item.climate?.tempC : metric === 'humidity' ? item.climate?.rhPct : item.occupancy?.occupiedPct).filter((item): item is number => typeof item === 'number');
    const thresholdMetric = metric === 'noise' ? (noise.potentiometer ? undefined : 'laeq') : metric === 'temperature' ? 'temp_c' : metric === 'humidity' ? 'rh_pct' : metric === 'occupancy' ? 'occupied_pct' : undefined;
    const threshold = thresholdMetric ? thresholds.find(item => item.metric === thresholdMetric && item.enabled) : undefined;
    const high = Math.max(...values, threshold?.warnValue ?? 1, 1);
    const low = Math.min(...values, threshold?.warnValue ?? 0, 0);
    const spread = Math.max(1, high - low);
    const yOf = (value: number) => 90 - ((value - low) / spread) * 65;
    const points = values.map((value, i) => `${(i / Math.max(1, values.length - 1)) * 100},${yOf(value)}`).join(' ');
    return <><div className="detail-heading"><div><BackButton label="Rooms" onClick={() => navigate(member ? 'member-rooms' : 'rooms')}/><h2>{room.displayName}</h2><p>{tr("Rooms / Floor ")}{room.floor || '—'} / {room.displayName}{tr(" \u00B7 capacity ")}{room.capacity ?? '—'}</p></div>{member ? <div className="button-group"><button className={`button ${joinedHere ? 'outline' : 'primary'}`} disabled={joining} onClick={() => void toggleJoin()} data-testid="join-room">{joinedHere ? <><Check />{tr("You are in this room · Leave")}</> : <><Plus />{tr(membership ? "Move to this room" : "Join this room")}</>}</button><button className="button primary" onClick={() => navigate('member-report')}>{tr("Report discomfort")}</button></div> : <div className="button-group"><button className="button outline" onClick={() => navigate('thresholds')}>{tr("Edit thresholds")}</button><button className="button primary" onClick={() => navigate('reports')}>{tr("Report")}</button></div>}</div>
    <div className="status-line"><StatusBadge status={status}/>{live ? <span className="live-badge" data-testid="live-badge" title={new Date(live.sampledAt).toLocaleString(localeTag())}><i aria-hidden="true"/>{tr('Live')} · {live.ageS <= 1 ? tr('just now') : `${tr('ago')} ${live.ageS} s`}</span> : <span>{tr("Last reading ")}{room.latest ? new Date(room.latest.ts).toLocaleString(localeTag()) : tr('unavailable')}</span>}{alertFor(room) && <span>{tr('Active alert')}: {ruleLabel(alertFor(room)!.rule)}</span>}</div>
    {room.latest && !live && !hasRecentReading(room) && <Unavailable message="These are historical readings. The room has not reported in the last five minutes."/>}
    <div className="kpi-grid detail-kpis"><Kpi icon=<Volume2 /> label={noise.label} value={fmt(noise.value)} suffix={noise.unit} level={levelOf('laeq', noise.value)}/><Kpi icon=<Thermometer /> label="Temperature" value={fmt(shown.latest?.tempC)} suffix="°C" level={levelOf('temp_c', shown.latest?.tempC)}/><Kpi icon=<Activity /> label="Humidity" value={fmt(shown.latest?.rhPct)} suffix="%" level={levelOf('rh_pct', shown.latest?.rhPct)}/><Kpi icon=<Users /> label="Occupancy" value={occupancyPeople(room) ?? '\u2014'} suffix={occupancyPeople(room) == null ? 'Occupancy not available' : occupancyPeople(room) === 1 ? 'person' : 'people'}/></div>
    <SensorReadings sensors={shown.latest?.sensors}/>
    <div className="content-with-aside wide"><Card><div className="card-header"><h2>{metric === 'noise' ? `${tr(noise.label)} (${noise.unit})` : tr(chartMetricLabels[metric])} · {tr(rangeLabels[range])}</h2><div className="button-group">{!member && (['noise', 'temperature', 'humidity', 'occupancy'] as const).map(item => <button key={item} className={`button small ${metric === item ? 'primary' : 'outline'}`} onClick={() => setMetric(item)}>{tr(chartMetricLabels[item])}</button>)}</div></div>{!member && <div className="toolbar filters-bar range-bar" role="group" aria-label={tr('Time range')} data-testid="range-selector"><div className="button-group">{(Object.keys(rangeLabels) as RangeKey[]).map(item => <button key={item} type="button" className={`button small ${range === item ? 'primary' : 'outline'}`} aria-pressed={range === item} onClick={() => setRange(item)} data-testid={`range-${item}`}>{tr(rangeButtons[item])}</button>)}</div>{range === 'custom' && <><label>{tr('From')}<input type="datetime-local" value={customFrom} max={customTo || undefined} onChange={event => setCustomFrom(event.target.value)} data-testid="range-from"/></label><label>{tr('To')}<input type="datetime-local" value={customTo} min={customFrom || undefined} onChange={event => setCustomTo(event.target.value)} data-testid="range-to"/></label></>}</div>}{rangeInvalid && (customFrom && customTo ? <div className="warning-banner" role="alert" data-testid="range-invalid">{tr('The start must be before the end.')}</div> : <p className="muted" role="status">{tr('Choose the start and the end of the range.')}</p>)}{values.length ? <div className="chart"><div className="chart-grid"><span>{high.toFixed(0)}</span><span>{((high + low) / 2).toFixed(0)}</span><span>{low.toFixed(0)}</span></div><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-label={`${tr(metric)} ${tr('trend')}`}>{threshold && <line x1="0" x2="100" y1={yOf(threshold.warnValue)} y2={yOf(threshold.warnValue)} stroke="#c0392b" strokeWidth="1.5" strokeDasharray="4 3" vectorEffect="non-scaling-stroke"/>}<polyline points={points} fill="none" stroke="#2e86c1" strokeWidth="2" vectorEffect="non-scaling-stroke"/></svg></div> : rangeInvalid ? null : <Empty title="No recent data" detail="The room has not reported readings in this period."/>}{values.length > 0 && readings.length > 0 && <div className="chart-x"><span>{dateTime(readings[0].ts, language)}</span><span>{dateTime(readings[readings.length - 1].ts, language)}</span></div>}{threshold && values.length > 0 && <p className="muted threshold-legend" data-testid="threshold-legend"><span className="threshold-swatch" aria-hidden="true"/>{tr('Warning threshold')}: {fmt(threshold.warnValue)} {metricLabels[thresholdMetric!]?.[1]}</p>}</Card><div className="aside-stack">{!member && room.latest?.forecast && room.latest.forecast.probability >= 0.85 && <Card><div className="forecast-warning" role="status">{tr('Early temperature warning')}: {Math.round(room.latest.forecast.probability * 100)}% · {room.latest.forecast.horizonMin} {tr('min forecast')}</div></Card>}{!member && <Card><h2>{tr("Device connectivity")}</h2><>{devices.filter(device => device.roomId === room.id).map(device => <p key={device.id}>{device.code} · {tr(device.silent ? 'Disconnected' : 'Connected')} · {tr('Lost batches')}: {device.lostBatches}</p>)}{!devices.some(device => device.roomId === room.id) && <p className="muted">{tr('No devices registered for this room.')}</p>}</></Card>}</div></div>
  </>;
}
// El estado silent llega calculado por Cloud a partir del último lote del ESP32.
export function Devices() {
    const { devices, rooms, navigate, session, sites, notify, refresh } = useApp();
    const shown: Device[] = devices;
    const online = shown.filter(device => !device.silent).length;
    const [editing, setEditing] = useState<Device | null>(null);
    const [registering, setRegistering] = useState(false);
    return <><div className="kpi-grid four"><Kpi icon=<Radio /> label="Registered" value={shown.length} suffix="devices"/><Kpi icon=<CircleCheck /> label="Online" value={online} suffix="devices" status="optimal"/><Kpi icon=<CloudOff /> label="Offline" value={shown.length - online} suffix="devices"/><Kpi icon=<DoorOpen /> label="Unassigned" value={shown.filter(device => !rooms.some(room => room.id === device.roomId)).length} suffix="devices"/></div>
    <div className="toolbar end"><button className="button outline" onClick={() => setRegistering(true)} disabled={!sites.length}><Plus />{tr('Register device')}</button><button className="button outline" onClick={() => navigate('diagnostics')}><Activity />{tr('Diagnostics')}</button><button className="button outline" onClick={() => navigate('edge-credentials')}><ShieldIcon />{tr('Edge credentials')}</button></div>
    {shown.length ? <Card className="table-card"><div className="table-scroll"><table><thead><tr><th>{tr('Device')}</th><th>{tr('Room')}</th><th>{tr('Status')}</th><th>{tr('Last seen')}</th><th>{tr('Firmware')}</th><th>{tr('Lost batches')}</th><th>{tr('Action')}</th></tr></thead><tbody>{shown.map(device => <tr key={device.id}><td>{device.code}</td><td>{rooms.find(room => room.id === device.roomId)?.displayName || device.roomId}</td><td><span className={'status ' + (device.silent ? 'status-no-data' : 'status-optimal')}><i />{tr(device.silent ? 'Disconnected' : 'Connected')}</span></td><td>{device.lastSeen ? new Date(device.lastSeen).toLocaleString(localeTag()) : '—'}</td><td>{device.fwVersion || '—'}</td><td>{device.lostBatches}</td><td><button className="text-link" onClick={() => setEditing(device)}>{tr('Edit')}</button></td></tr>)}</tbody></table></div></Card> : <Empty title="No devices registered" detail="Devices appear after the Edge sends their readings."/>}
    {editing && <DeviceDialog device={editing} onClose={() => setEditing(null)} token={session.token} notify={notify} onDone={async () => { setEditing(null); await refresh(); }}/>}
    {registering && <DeviceDialog token={session.token} notify={notify} onClose={() => setRegistering(false)} onDone={async () => { setRegistering(false); await refresh(); }}/>}
    </>;
}
// Elegir local y sala; si el dispositivo ya está en otra sala, Cloud responde 409 y se pide confirmar la reasignación.
function DeviceDialog({ device, token, notify, onClose, onDone }: { device?: Device; token: string; notify: (message: string) => void; onClose: () => void; onDone: () => Promise<void> }) {
    const { sites, selectedSite } = useApp();
    const [allRooms, setAllRooms] = useState<Room[]>([]);
    const [siteId, setSiteId] = useState('');
    const [roomId, setRoomId] = useState('');
    const [code, setCode] = useState('');
    const [conflict, setConflict] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        let cancelled = false;
        void monitoringApi.rooms(token).then(items => {
            if (cancelled) return;
            setAllRooms(items);
            const current = items.find(room => room.id === device?.roomId);
            setSiteId(current?.siteId || selectedSite?.id || sites[0]?.id || '');
            setRoomId(current?.id || '');
        }).catch(cause => { if (!cancelled) notify(cause instanceof Error ? cause.message : 'Could not load rooms'); });
        return () => { cancelled = true; };
    }, [token]);
    const siteRooms = allRooms.filter(room => room.siteId === siteId);
    async function save(confirm: boolean) {
        if (!roomId) { notify(tr('Choose a room first.')); return; }
        setBusy(true);
        try {
            if (device) await monitoringApi.reassignDevice(token, device.id, roomId, confirm);
            else await monitoringApi.registerDevice(token, { code: code.trim(), roomId });
            notify(tr(device ? 'Device updated.' : 'Device registered.'));
            await onDone();
        }
        catch (cause) {
            if (cause instanceof ApiError && cause.code === 'MONITORING_DEVICE_ALREADY_LINKED') {
                const nested = cause.details?.details as Record<string, unknown> | undefined;
                const roomCode = cause.details?.currentRoomCode ?? nested?.currentRoomCode;
                const currentId = cause.details?.currentRoomId ?? nested?.currentRoomId;
                const name = allRooms.find(room => room.id === currentId)?.displayName || (typeof roomCode === 'string' ? roomCode : '');
                setConflict(name || '—');
            }
            else if (cause instanceof ApiError && cause.code === 'MONITORING_DEVICE_CODE_DUPLICATED') notify(tr('A device with this code already exists.'));
            else notify(cause instanceof Error ? cause.message : tr(device ? 'Could not update device' : 'Could not register device'));
        }
        finally { setBusy(false); }
    }
    return <div className="modal-backdrop"><form className="card modal" onSubmit={event => { event.preventDefault(); void save(false); }}><h2>{tr(device ? 'Edit device' : 'Register device')}</h2>
        {device ? <p className="muted">{device.code}</p> : <><label>{tr('Device code')}<input value={code} onChange={event => setCode(event.target.value)} required/></label><p className="muted">{tr('Use the code the device reports (DEVICE_ID in the firmware or --device in the USB bridge). Its readings will go to the room you choose.')}</p></>}
        <label>{tr('Site')}<Select value={siteId} onChange={value => { setSiteId(value); setRoomId(''); setConflict(null); }} options={sites.map(site => ({ value: site.id, label: site.name }))}/></label>
        <label>{tr('Room')}<Select value={roomId} onChange={value => { setRoomId(value); setConflict(null); }} placeholder={tr('Assign room')} options={siteRooms.map(room => ({ value: room.id, label: room.displayName }))}/></label>
        {conflict != null && <div className="warning-banner" role="alert"><TriangleAlert />{tr('This device is already linked to room')} {conflict}.</div>}
        <div className="button-row"><button type="button" className="button outline" onClick={onClose}>{tr('Cancel')}</button>{conflict != null ? <button type="button" className="button primary" disabled={busy} onClick={() => void save(true)}>{tr('Confirm reassignment')}</button> : <button className="button primary" disabled={busy || !roomId || (!device && !code.trim())}>{tr('Save')}</button>}</div></form></div>;
}
function ShieldIcon() { return <Settings2 />; }
export function Thresholds() {
    const { session, roomTypes, setRoomTypes, selectedSite, notify, refresh } = useApp();
    const [items, setItems] = useState<Threshold[]>([]);
    const [original, setOriginal] = useState<Threshold[]>([]);
    const [newMetric, setNewMetric] = useState('');
    const [busy, setBusy] = useState(false);
    // Todas las salas comparten el tipo interno del local: sus umbrales son los de todo el coworking.
    const current = defaultRoomType(roomTypes)?.id || '';
    useEffect(() => {
        setItems([]);
        setOriginal([]);
        setNewMetric('');
        if (!current) return;

        let cancelled = false;
        // Los umbrales ausentes se configuran explícitamente, sin completar con ejemplos.
        void alertingApi.thresholds(session.token, current).then(data => {
            if (!cancelled) { setItems(data); setOriginal(data.map(item => ({ ...item }))); }
        }).catch(cause => { if (!cancelled) notify(cause instanceof Error ? cause.message : 'Could not load thresholds'); });
        return () => { cancelled = true; };
    }, [current, session.token]);
    function update(index: number, field: 'warnValue' | 'criticalValue' | 'sustainedMinutes', value: number | null) { setItems(old => old.map((item, i) => i === index ? { ...item, [field]: value } : item)); }
    const invalid = items.some(item => !Number.isFinite(item.warnValue) || item.criticalValue != null && (!Number.isFinite(item.criticalValue) || item.warnValue >= item.criticalValue) || !Number.isInteger(item.sustainedMinutes) || item.sustainedMinutes < 0);
    async function save() { if (invalid) {
        notify('Warning must be below critical. Sustained minutes must be a non-negative integer.');
        return;
    } if (!selectedSite) {
        notify('Create a site before saving thresholds.');
        return;
    } setBusy(true); try {
        let typeId = current;
        if (!typeId) {
            const created = await ensureDefaultRoomType(session.token, selectedSite.id, roomTypes);
            setRoomTypes(types => [...types.filter(type => type.id !== created.id), created]);
            typeId = created.id;
        }
        const saved = await Promise.all(items.map(item => alertingApi.saveThreshold(session.token, typeId, item)));
        setItems(saved);
        setOriginal(saved.map(item => ({ ...item })));
        await refresh();
        notify('Thresholds saved.');
    }
    catch (cause) {
        notify(cause instanceof Error ? cause.message : 'Could not save thresholds');
    }
    finally {
        setBusy(false);
    } }
    return <><div className="toolbar filters-bar"><label>{tr("Metric")}<Select value={newMetric} onChange={setNewMetric} disabled={!selectedSite} placeholder={tr("Select a metric")} options={Object.entries(metricLabels).filter(([metric]) => !items.some(item => item.metric === metric)).map(([metric, labels]) => ({ value: metric, label: tr(labels[0]) }))}/></label><button className="button outline" disabled={!selectedSite || !newMetric} onClick={() => { setItems(old => [...old, { metric: newMetric, warnValue: 0, criticalValue: null, sustainedMinutes: 1, enabled: true }]); setNewMetric(''); }}>{tr("Add metric")}</button><div className="toolbar-spacer"/><button className="button outline" onClick={() => setItems(original.map(item => ({ ...item })))}>{tr("Discard")}</button><button className="button primary" disabled={!items.length || busy || invalid} onClick={save}>{tr("Save thresholds")}</button></div>{invalid && <div className="warning-banner"><TriangleAlert />{tr("Warning must be below critical. Sustained minutes must be a non-negative integer.")}</div>}{items.length ? <Card className="table-card"><div className="table-scroll"><table><thead><tr><th>{tr("Metric")}</th><th>{tr("Unit")}</th><th>{tr("Warning")}</th><th>{tr("Critical")}</th><th>{tr("Sustained (min)")}</th></tr></thead><tbody>{items.map((item, i) => <tr key={item.metric}><td><strong>{tr(metricLabels[item.metric]?.[0] || item.metric)}</strong></td><td>{metricLabels[item.metric]?.[1] || '—'}</td><td><input className="table-input" type="number" value={item.warnValue} onChange={event => update(i, 'warnValue', Number(event.target.value))}/></td><td><input className="table-input" type="number" value={item.criticalValue ?? ''} onChange={event => update(i, 'criticalValue', event.target.value === '' ? null : Number(event.target.value))}/></td><td><input className="table-input" type="number" min="0" step="1" value={item.sustainedMinutes} onChange={event => update(i, 'sustainedMinutes', Number(event.target.value))}/></td></tr>)}</tbody></table></div></Card> : <Empty title="No thresholds configured" detail="This site has no thresholds yet. Choose a metric and add it to start."/>}<Card className="help-card"><h2><Info />{tr(" How alerts work")}</h2><p>{tr("An alert opens when a value stays above its threshold for the sustained minutes, and closes when the room returns to normal. Edge devices download the new values, so alerts keep working without internet. The temperature, humidity and noise levels are also sent to the device of each room, which uses them for its traffic light and its buzzer.")}</p></Card></>;
}
interface ThresholdComparison { roomId: string; name: string; noiseLimit?: number; noiseMinutes: number; noisePct: number | null; tempLimit?: number; tempMinutes: number; tempPct: number | null }
function ThresholdComparisonTable({ items }: { items: ThresholdComparison[] }) {
    const { language } = useLanguage();
    const cell = (limit: number | undefined, minutes: number, pct: number | null) => limit == null || pct == null ? '—' : `${Math.round(minutes)} min · ${decimal(pct, language)} %`;
    return <section aria-labelledby="threshold-comparison-title" className="threshold-comparison" data-testid="threshold-comparison"><h3 id="threshold-comparison-title">{tr('Comparison with thresholds')}</h3><div className="table-scroll"><table>
        <caption className="sr-only">{tr('Comparison with thresholds')}</caption>
        <thead><tr><th scope="col">{tr('Room')}</th><th scope="col">{tr('Noise above threshold')}</th><th scope="col">{tr('Temperature above threshold')}</th></tr></thead>
        <tbody>{items.map(item => <tr key={item.roomId}><td><strong>{item.name}</strong></td><td>{cell(item.noiseLimit, item.noiseMinutes, item.noisePct)}{item.noiseLimit != null && <small className="cell-note">{tr('Threshold')}: {decimal(item.noiseLimit, language)} dB(A)</small>}</td><td>{cell(item.tempLimit, item.tempMinutes, item.tempPct)}{item.tempLimit != null && <small className="cell-note">{tr('Threshold')}: {decimal(item.tempLimit, language)} °C</small>}</td></tr>)}</tbody>
    </table></div></section>;
}
export function Reports() {
    const { session, rooms, notify, selectedSite } = useApp();
    const [format, setFormat] = useState<'CSV' | 'XLSX' | 'PDF'>('PDF');
    const [generating, setGenerating] = useState(false);
    const [tab, setTab] = useState<'discomfort' | 'historical'>('historical');
    const [roomId, setRoomId] = useState('all');
    const [from, setFrom] = useState(new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
    const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
    const [comparison, setComparison] = useState<ThresholdComparison[] | null>(null);
    useEffect(() => { setComparison(null); }, [roomId, from, to]);
    async function generate() {
        const chosen = roomId === 'all' ? rooms : rooms.filter(room => room.id === roomId);
        setGenerating(true);
        try {
            const typeIds = [...new Set(chosen.map(room => room.roomTypeId).filter((id): id is string => !!id))];
            const byType = new Map(await Promise.all(typeIds.map(async (id) => [id, await alertingApi.thresholds(session.token, id).catch(() => [] as Threshold[])] as const)));
            const series = await Promise.all(chosen.map(async (room) => ({ room, readings: await monitoringApi.readings(session.token, room.id, new Date(`${from}T00:00:00Z`).toISOString(), new Date(`${to}T23:59:59Z`).toISOString()) })));
            if (format !== 'CSV') {
                const [{ historicalReport }, { downloadReport }] = await Promise.all([import('../reports/historicalReport'), import('../../shared/reports/download')]);
                const report = await historicalReport({ series, thresholds: byType, from, to, siteName: selectedSite?.name ?? '—', timezone: selectedSite?.timezone || 'UTC' });
                await downloadReport(report, format === 'PDF' ? 'pdf' : 'xlsx', localeTag());
                notify(format === 'PDF' ? 'PDF report downloaded.' : 'Excel report downloaded.');
                return;
            }
            const summary: ThresholdComparison[] = [];
            const rows = series.flatMap(({ room, readings }) => {
                const limits = byType.get(room.roomTypeId ?? '') ?? [];
                const noiseLimit = limits.find(item => item.metric === 'laeq' && item.enabled)?.warnValue;
                const tempLimit = limits.find(item => item.metric === 'temp_c' && item.enabled)?.warnValue;
                const above = (value: number | undefined, limit: number | undefined) => value == null || limit == null ? '' : value > limit ? 1 : 0;
                let noiseMinutes = 0, noiseSamples = 0, tempMinutes = 0, tempSamples = 0;
                const lines = readings.map(reading => {
                    const minutes = (reading.periodS || 60) / 60;
                    const noiseAbove = above(reading.acoustic?.laeq, noiseLimit);
                    const tempAbove = above(reading.climate?.tempC, tempLimit);
                    if (noiseAbove !== '') { noiseSamples += minutes; if (noiseAbove === 1) noiseMinutes += minutes; }
                    if (tempAbove !== '') { tempSamples += minutes; if (tempAbove === 1) tempMinutes += minutes; }
                    return [room.displayName, room.code, reading.ts, reading.acoustic?.laeq ?? '', reading.sensors?.potentiometer ?? '', reading.climate?.tempC ?? '', reading.climate?.rhPct ?? '', reading.occupancy?.occupiedPct ?? '', noiseLimit ?? '', noiseAbove, tempLimit ?? '', tempAbove].join(',');
                });
                summary.push({ roomId: room.id, name: room.displayName, noiseLimit, noiseMinutes, noisePct: noiseSamples ? 100 * noiseMinutes / noiseSamples : null, tempLimit, tempMinutes, tempPct: tempSamples ? 100 * tempMinutes / tempSamples : null });
                return lines;
            });
            const pct = (value: number | null) => value == null ? '' : value.toFixed(1);
            const trailer = ['', 'summary_room,noise_warn_threshold_dba,noise_minutes_above,noise_pct_above,temp_warn_threshold_c,temp_minutes_above,temp_pct_above', ...summary.map(item => [item.name, item.noiseLimit ?? '', item.noiseLimit == null ? '' : Math.round(item.noiseMinutes), item.noiseLimit == null ? '' : pct(item.noisePct), item.tempLimit ?? '', item.tempLimit == null ? '' : Math.round(item.tempMinutes), item.tempLimit == null ? '' : pct(item.tempPct)].join(','))];
            const lines = ['room,room_code,timestamp,noise_dba,potentiometer_adc,temperature_c,humidity_pct,occupied_pct,noise_warn_threshold_dba,noise_above_threshold,temp_warn_threshold_c,temp_above_threshold', ...rows, ...trailer];
            download('sensework-historical-report.csv', lines.join('\n'));
            setComparison(summary);
            notify('Historical CSV generated.');
        }
        catch (cause) {
            notify(cause instanceof Error ? cause.message : 'Could not generate report');
        }
        finally { setGenerating(false); }
    }
    return <><div className="toolbar"><div className="button-group"><button className={`button ${tab === 'discomfort' ? 'primary' : 'outline'}`} aria-pressed={tab === 'discomfort'} onClick={() => setTab('discomfort')} data-testid="reports-tab-discomfort">{tr("Discomfort reports")}</button><button className={`button ${tab === 'historical' ? 'primary' : 'outline'}`} aria-pressed={tab === 'historical'} onClick={() => setTab('historical')} data-testid="reports-tab-historical">{tr("Historical reports")}</button></div></div>{tab === 'discomfort' ? <DiscomfortReportsPanel /> : <Card className="report-form"><h2>{tr("Generate historical report")}</h2><div className="form-grid"><label>{tr("Room")}<Select value={roomId} onChange={setRoomId} options={[{ value: 'all', label: tr("All rooms") }, ...rooms.map(room => ({ value: room.id, label: room.displayName }))]}/></label><label>{tr("From")}<DatePicker value={from} onChange={setFrom} max={to || undefined}/></label><label>{tr("To")}<DatePicker value={to} onChange={setTo} min={from || undefined}/></label><label>{tr("Format")}<Select value={format} onChange={value => setFormat(value as 'CSV' | 'XLSX' | 'PDF')} testId="report-format" options={[{ value: 'PDF', label: tr('PDF with charts') }, { value: 'XLSX', label: tr('Excel with charts') }, { value: 'CSV', label: tr('CSV (data only)') }]}/></label></div><p className="muted">{tr(format === 'CSV' ? 'The CSV has every reading and compares each room against its warning thresholds.' : 'The report summarizes each room with charts of temperature, humidity and noise, and the time above each threshold.')}</p><button className="button primary" disabled={from > to || generating} onClick={generate} data-testid="generate-report"><Download />{tr(generating ? 'Generating…' : 'Download report')}</button>{comparison && <ThresholdComparisonTable items={comparison}/>}</Card>}</>;
}
export function Members() {
    const { session, notify, allRooms, sites } = useApp();
    const [search, setSearch] = useState('');
    const [members, setMembers] = useState<UserResource[]>([]);
    const [roomOf, setRoomOf] = useState<ReadonlyMap<string, RoomMembership>>(new Map());
    const [tick, setTick] = useState(0);
    async function toggle(member: UserResource) { try {
        await setUserActive(session.token, member.id, !member.active);
        notify(member.active ? 'Account deactivated.' : 'Account reactivated.');
        setTick(value => value + 1);
    }
    catch (cause) {
        notify(cause instanceof Error ? cause.message : 'Could not update the account');
    } }
    useEffect(() => {
        let cancelled = false;
        // El directorio muestra exclusivamente las cuentas registradas en Cloud.
        void listUsers(session.token).then(users => {
            if (!cancelled) setMembers(users);
        }).catch(cause => { if (!cancelled) notify(cause instanceof Error ? cause.message : 'Could not load members'); });
        void monitoringApi.roomMembers(session.token).then(items => {
            if (!cancelled && Array.isArray(items)) setRoomOf(new Map(items.map(item => [item.userId, item])));
        }).catch(() => { /* Sin el dato, la columna Sala queda vacía. */ });
        return () => { cancelled = true; };
    }, [session.token, tick]);
    const roomLabel = (userId: string) => {
        const membership = roomOf.get(userId);
        if (!membership) return '—';
        const room = allRooms.find(item => item.id === membership.roomId);
        const site = sites.length > 1 ? sites.find(item => item.id === membership.siteId)?.name : undefined;
        return [room?.displayName ?? tr('Room unavailable'), site].filter(Boolean).join(' · ');
    };
    const filtered = members.filter(member => (member.displayName + ' ' + member.email).toLowerCase().includes(search.toLowerCase()));
    return <><div className="toolbar"><label className="search-field">{tr('Search')}<input placeholder={tr('Name or email')} value={search} onChange={event => setSearch(event.target.value)}/></label></div>
    <Card className="table-card"><div className="table-scroll"><table><thead><tr><th>{tr('Name')}</th><th>{tr('Email')}</th><th>{tr('Role')}</th><th>{tr('Room')}</th><th>{tr('Status')}</th><th>{tr('Action')}</th></tr></thead><tbody>{filtered.map(member => <tr key={member.id}><td>{member.displayName}</td><td>{member.email}</td><td>{tr(member.roles.includes('PLATFORM_ADMIN') ? 'Platform administrator' : member.roles.includes('ADMIN') ? 'Coworking administrator' : 'Member')}</td><td data-testid="member-room">{member.roles.includes('ADMIN') ? '—' : roomLabel(member.id)}</td><td><span className={'status ' + (member.active ? 'status-optimal' : 'status-no-data')}><i />{tr(member.active ? 'Active' : 'Deactivated')}</span></td><td>{member.roles.includes('ADMIN') ? '—' : <button className="text-link" onClick={() => toggle(member)}>{tr(member.active ? 'Deactivate' : 'Reactivate')}</button>}</td></tr>)}</tbody></table></div>{!filtered.length && <p className="table-empty">{tr(search ? 'No members match your search.' : 'No members yet.')}</p>}</Card>{!session.platform && <p className="muted bottom-note members-note">{tr('Members appear here when they press "Join this room" in one of your rooms. A member occupies one room at a time.')}</p>}</>;
}
// Las claves solo aparecen al crearlas; la lista nunca solicita ni conserva claves antiguas.
export function EdgeCredentials() {
    const { session, notify, navigate, sites, selectedSite } = useApp();
    const [code, setCode] = useState('');
    // La credencial queda atada a un local: solo puede enviar datos de ese local.
    const [siteCode, setSiteCode] = useState('');
    const chosenSite = sites.some(site => site.code === siteCode) ? siteCode : selectedSite?.code || sites[0]?.code || '';
    const [key, setKey] = useState('');
    const [keyId, setKeyId] = useState('');
    const [busy, setBusy] = useState(false);
    const [credentials, setCredentials] = useState<EdgeCredential[]>([]);
    useEffect(() => {

        let cancelled = false;
        void listEdgeCredentials(session.token).then(data => { if (!cancelled) setCredentials(data); }).catch(cause => { if (!cancelled) notify(cause instanceof Error ? cause.message : 'Could not load credentials'); });
        return () => { cancelled = true; };
    }, [session.token]);
    async function create(event: React.FormEvent) {
        event.preventDefault();
        if (!code.trim()) return;
        setBusy(true);
        setKey('');
        try {
            const created = await createEdgeCredential(session.token, code.trim(), chosenSite);
            setKey(created.apiKey);
            setKeyId(created.id);
            setCredentials(old => [...old, { id: created.id, code: created.code, active: created.active, scopes: created.scopes, siteCode: created.siteCode }]);
            setCode('');
            notify('Credential created. Copy the key now; the API returns it only once.');
        } catch (cause) { notify(cause instanceof Error ? cause.message : 'Could not create credential'); }
        finally { setBusy(false); }
    }
    async function revoke(credential: EdgeCredential) {
        setBusy(true);
        try {
            await revokeEdgeCredential(session.token, credential.id);
            setCredentials(old => old.map(item => item.id === credential.id ? { ...item, active: false } : item));
            if (keyId === credential.id) setKey('');
            notify('Credential revoked.');
        } catch (cause) { notify(cause instanceof Error ? cause.message : 'Could not revoke credential'); }
        finally { setBusy(false); }
    }
    return <><BackToDevices navigate={navigate}/><div className="content-with-aside wide"><Card className="table-card"><div className="table-scroll"><table><thead><tr><th>{tr('Node')}</th><th>{tr('Site')}</th><th>{tr('Permissions')}</th><th>{tr('Status')}</th><th>{tr('Action')}</th></tr></thead><tbody>{credentials.map(item => <tr key={item.id}><td>{item.code}</td><td>{sites.find(site => site.code.toLowerCase() === item.siteCode?.toLowerCase())?.name || item.siteCode || tr('Any site (previous key)')}</td><td>{item.scopes.join(', ')}{item.active && !item.scopes.includes('alerts:write') && <small className="cell-note is-warning">{tr('Cannot upload alerts. Create a new key for this node.')}</small>}</td><td>{tr(item.active ? 'Active' : 'Revoked')}</td><td>{item.active && <button className="text-link" disabled={busy} onClick={() => void revoke(item)}>{tr('Revoke')}</button>}</td></tr>)}</tbody></table>{!credentials.length && <p className="table-empty">{tr('No credentials registered.')}</p>}</div></Card>
    <Card><h2>{tr('New credential')}</h2><p className="muted">{tr('Create one key per edge node. It can send readings, download thresholds, report its heartbeat and upload alerts.')}</p><form onSubmit={create}><label>{tr('Node name')}<input value={code} onChange={event => setCode(event.target.value)} required/></label><label>{tr('Site')}<Select value={chosenSite} onChange={setSiteCode} options={sites.map(site => ({ value: site.code, label: site.name }))} placeholder={tr('Create a site first')} disabled={!sites.length}/></label><p className="muted">{tr('The Edge must use this site code')}: <code>{chosenSite || '—'}</code></p><button className="button primary full" disabled={busy || !code.trim() || !chosenSite}>{tr('Generate key')}</button></form>{key && <div className="generated-key"><strong>{tr('Copy this key now')}</strong><code>{key}</code><button className="button outline" onClick={() => { void navigator.clipboard.writeText(key).then(() => notify('Key copied.')).catch(() => notify('Could not copy the key. Select and copy it manually.')); }}><Copy />{tr('Copy key')}</button></div>}</Card></div></>;
}
// Diagnóstico y credenciales se abren desde Dispositivos: este enlace devuelve a esa pantalla.
function BackToDevices({ navigate }: { navigate: (page: 'devices') => void }) {
    return <BackButton label="Devices" onClick={() => navigate('devices')}/>;
}
// Cloud determina online/stale/offline con el latido recibido de cada gateway.
export function Diagnostics() {
    const { gateways, devices, session, navigate } = useApp();

    if (session.role !== 'ADMIN') return <Empty title="Administrator access required" detail="Only administrators can view Edge diagnostics."/>;
    return <><BackToDevices navigate={navigate}/><div className="kpi-grid four"><Kpi icon=<Radio /> label="Edge nodes" value={gateways.length} suffix="nodes"/><Kpi icon=<CircleCheck /> label="Online" value={gateways.filter(gateway => gateway.status === 'online').length} suffix="nodes"/><Kpi icon=<Activity /> label="Pending upload" value={gateways.reduce((total, gateway) => total + gateway.pendingUpload, 0)} suffix="minutes"/><Kpi icon=<Radio /> label="Devices" value={devices.length} suffix="devices"/></div>
    {gateways.length ? <Card className="table-card"><div className="table-scroll"><table><thead><tr><th>{tr('Node')}</th><th>{tr('Status')}</th><th>{tr('Last seen')}</th><th>{tr('Version')}</th><th>{tr('Pending upload')}</th><th>{tr('Rooms')}</th></tr></thead><tbody>{gateways.map(gateway => <tr key={gateway.id}><td>{gateway.code}</td><td>{tr(gateway.status === 'online' ? 'Connected' : gateway.status === 'stale' ? 'Delayed heartbeat' : 'Disconnected')}</td><td>{gateway.lastSeen ? new Date(gateway.lastSeen).toLocaleString(localeTag()) : '—'}</td><td>{gateway.version || '—'}</td><td>{gateway.pendingUpload}</td><td>{gateway.roomsReported}</td></tr>)}</tbody></table></div></Card> : <Empty title="No Edge nodes registered" detail="Edge nodes appear after their first heartbeat."/>}</>;
}
