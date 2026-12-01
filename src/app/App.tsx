import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Session, Role } from '../contexts/identity/domain/session';
import { signIn, signUp, signUpAdmin } from '../contexts/identity/infrastructure/identityApi';
import { roomStatus } from '../contexts/monitoring/domain/models';
import type { Device, Gateway, Room, RoomStatus, RoomType, Site } from '../contexts/monitoring/domain/models';
import { ensureDefaultRoomType, monitoringApi } from '../contexts/monitoring/infrastructure/monitoringApi';
import type { Alert, Threshold } from '../contexts/alerting/domain/models';
import { alertingApi } from '../contexts/alerting/infrastructure/alertingApi';
import type { SessionExpiredDetail } from '../shared/api/http';
import { accountDisabledCode, sessionExpiredEvent } from '../shared/api/http';
import { AuthScreen } from './screens/AuthScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Shell } from './components/Shell';
import { Overview, AdminRooms, RoomDetail, Devices, Thresholds, Reports, Members, EdgeCredentials, Diagnostics } from './screens/AdminScreens';
import { Help } from './screens/HelpScreen';
import { Alerts } from './screens/AlertsScreen';
import { Insights } from './screens/InsightsScreen';
import { MemberRooms, MemberProfile } from './screens/MemberScreens';
import { MemberReport } from './screens/DiscomfortScreens';
import { Legal, PublicLegalPage } from './screens/LegalScreen';
import type { LegalKind } from '../shared/legal/legalDocuments';
import { useLanguage } from '../shared/i18n/i18n';
import { canVisit, defaultPage, legalPage, pathForPage, readRoute, safeNext } from './routing';
import type { AuthMode } from './routing';
export type Page = 'overview' | 'rooms' | 'room-detail' | 'devices' | 'alerts' | 'insights' | 'reports' | 'members' | 'thresholds' | 'edge-credentials' | 'diagnostics' | 'member-rooms' | 'member-detail' | 'member-report' | 'profile' | 'help' | 'terms' | 'privacy';
interface AppState {
    session: Session;
    page: Page;
    navigate: (page: Page, roomId?: string) => void;
    selectedRoom: Room | undefined;
    openRoom: (room: Room) => void;
    sites: Site[];
    selectedSite: Site | undefined;
    selectSite: (id: string) => void;
    refreshMs: number;
    setRefreshMs: (ms: number) => void;
    rooms: Room[];
    /** Salas de todos los locales (el buscador de coworkings cuenta las de cada uno). */
    allRooms: Room[];
    devices: Device[];
    gateways: Gateway[];
    statusFor: (room: Room) => RoomStatus;
    /** Umbrales del tipo de sala (vacío si no tiene): colorean las tarjetas del detalle. */
    thresholdsFor: (room: Room) => Threshold[];
    /** Alerta OPEN más grave de la sala, si la hay (reutiliza openAlerts; sin petición extra). */
    alertFor: (room: Room) => Alert | undefined;
    roomTypes: RoomType[];
    loading: boolean;
    error: string;
    notice: string;
    notify: (message: string) => void;
    refresh: () => Promise<void>;
    setRooms: React.Dispatch<React.SetStateAction<Room[]>>;
    setRoomTypes: React.Dispatch<React.SetStateAction<RoomType[]>>;
    setSites: React.Dispatch<React.SetStateAction<Site[]>>;
    signOut: () => void;
    // El nombre del token cambia en el próximo inicio de sesión; la sesión local se actualiza ya.
    renameSession: (name: string) => void;
    /** Alertas OPEN de las salas del local elegido; null si Cloud no respondió. */
    openAlerts: Alert[] | null;
    refreshAlerts: () => Promise<void>;
}
const Context = createContext<AppState | null>(null);
export function useApp() { const value = useContext(Context); if (!value)
    throw new Error('App context missing'); return value; }
const saved = (() => { try {
    const raw = sessionStorage.getItem('sensework-session');
    if (!raw)
        return null;
    const session = JSON.parse(raw) as Session;
    return session.expiresAt > Date.now() && session.token?.split('.').length === 3 ? session : null;
}
catch {
    return null;
} })();
export default function App() {
    useLanguage();
    const [session, setSession] = useState<Session | null>(saved);
    const [authNotice, setAuthNotice] = useState('');
    const [page, setPage] = useState<Page>(() => {
        const route = readRoute();
        return saved && route.page && canVisit(route.page, saved.role) ? route.page : defaultPage(saved?.role ?? 'ADMIN');
    });
    const [authMode, setAuthMode] = useState<AuthMode>(() => readRoute().authMode ?? 'login');
    // Terms and Privacy are also readable without a session.
    const [publicPage, setPublicPage] = useState(() => legalPage(readRoute().page));
    const [selectedRoomId, setSelectedRoomId] = useState<string | undefined>(() => readRoute().roomId);
    const [sites, setSites] = useState<Site[]>([]);
    const [selectedSiteId, setSelectedSiteId] = useState<string>('');
    const selectedSiteIdRef = useRef(selectedSiteId);
    selectedSiteIdRef.current = selectedSiteId;
    const [allRooms, setRooms] = useState<Room[]>([]);
    const [allDevices, setDevices] = useState<Device[]>([]);
    const [allGateways, setGateways] = useState<Gateway[]>([]);
    const [thresholdsByType, setThresholdsByType] = useState<Record<string, Threshold[]>>({});
    const [roomTypes, setRoomTypes] = useState<RoomType[]>([]);
    const [allOpenAlerts, setOpenAlerts] = useState<Alert[] | null>(null);
    // Alertas reconocidas: siguen activas hasta que la Edge las cierra, así que también cuentan para el semáforo.
    const [allAckAlerts, setAckAlerts] = useState<Alert[]>([]);
    const [loading, setLoading] = useState(false);
    // Tras la primera carga, los refrescos son silenciosos: se actualiza lo mostrado sin barra de carga.
    const hasData = useRef(false);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const activeToken = useRef(session?.token);
    activeToken.current = session?.token;
    const notify = (message: string) => { setNotice(message); window.setTimeout(() => setNotice(''), 5500); };
    const navigate = (next: Page, roomId?: string) => {
        const destination = pathForPage(next, roomId ?? selectedRoomId);
        if (`${window.location.pathname}${window.location.search}` !== destination)
            window.history.pushState(null, '', destination);
        if (roomId) setSelectedRoomId(roomId);
        setPage(next);
        window.scrollTo(0, 0);
    };
    const navigateAuth = (next: AuthMode) => {
        const requested = safeNext();
        const destination = `/${next}${requested ? `?next=${encodeURIComponent(pathForPage(requested.page, requested.roomId))}` : ''}`;
        window.history.pushState(null, '', destination);
        setPublicPage(undefined);
        setAuthMode(next);
        window.scrollTo(0, 0);
    };
    useEffect(() => {
        const syncRoute = () => {
            const route = readRoute();
            if (!session) {
                const legal = legalPage(route.page);
                setPublicPage(legal);
                if (legal) return;
                if (route.authMode) { setAuthMode(route.authMode); return; }
                const next = route.page ? `?next=${encodeURIComponent(pathForPage(route.page, route.roomId))}` : '';
                window.history.replaceState(null, '', `/login${next}`);
                setAuthMode('login');
                return;
            }
            const destination = route.page && canVisit(route.page, session.role) ? route.page : defaultPage(session.role);
            if (destination !== route.page)
                window.history.replaceState(null, '', pathForPage(destination));
            setPage(destination);
            setSelectedRoomId(route.roomId);
        };
        syncRoute();
        window.addEventListener('popstate', syncRoute);
        return () => window.removeEventListener('popstate', syncRoute);
    }, [session?.role]);
    const selectedSite = sites.find(site => site.id === selectedSiteId) || sites[0];
    // El selector de local filtra salas, dispositivos y gateways con sus identificadores reales.
    const rooms = allRooms.filter(room => room.siteId === selectedSite?.id);
    const devices = allDevices.filter(device => rooms.some(room => room.id === device.roomId));
    const gateways = allGateways.filter(gateway => gateway.siteId === selectedSite?.id);
    const selectedRoom = allRooms.find(room => room.id === selectedRoomId);
    const openAlerts = allOpenAlerts && allOpenAlerts.filter(alert => rooms.some(room => room.id === alert.roomId));
    const alertFor = (room: Room) => [...(openAlerts || []), ...allAckAlerts].filter(alert => alert.roomId === room.id && alert.status !== 'CLOSED')
        .sort((a, b) => Number(b.severity === 'critical') - Number(a.severity === 'critical'))[0];
    const thresholdsFor = (room: Room) => thresholdsByType[room.roomTypeId || ''] || [];
    const statusFor = (room: Room) => roomStatus(room, thresholdsByType[room.roomTypeId || ''] || [], alertFor(room));
    const openRoom = (room: Room) => navigate(session?.role === 'MEMBER' ? 'member-detail' : 'room-detail', room.id);
    const signOut = useCallback(() => {
        sessionStorage.removeItem('sensework-session');
        activeToken.current = undefined;
        window.history.pushState(null, '', '/login');
        setPublicPage(undefined);
        setAuthMode('login');
        setSession(null);
        setRooms([]);
        setSites([]);
        setRoomTypes([]);
        setDevices([]);
        setGateways([]);
        setThresholdsByType({});
        setOpenAlerts(null);
        setAckAlerts([]);
        setSelectedSiteId('');
        setSelectedRoomId(undefined);
        hasData.current = false;
        setLoading(false);
        setError('');
        setNotice('');
    }, []);
    useEffect(() => {
        const expire = (event: Event) => {
            const detail = (event as CustomEvent<SessionExpiredDetail>).detail;
            if (detail?.token !== activeToken.current) return;
            signOut();
            if (detail.code === accountDisabledCode) setAuthNotice('This account is deactivated. Contact an administrator.');
        };
        window.addEventListener(sessionExpiredEvent, expire);
        return () => window.removeEventListener(sessionExpiredEvent, expire);
    }, [signOut]);
    useEffect(() => {
        if (selectedRoom?.siteId) setSelectedSiteId(selectedRoom.siteId);
    }, [selectedRoom?.id, selectedRoom?.siteId]);
    const refresh = useCallback(async () => {
        if (!session)
            return;
        if (!hasData.current) {
            setLoading(true);
            setError('');
        }
        try {
            const results = await Promise.allSettled([
                monitoringApi.sites(session.token),
                monitoringApi.rooms(session.token),
                session.role === 'ADMIN' ? monitoringApi.devices(session.token) : Promise.resolve<Device[]>([]),
                session.role === 'ADMIN' ? monitoringApi.gateways(session.token) : Promise.resolve<Gateway[]>([]),
            ]);
            if (activeToken.current !== session.token) return;
            const [nextSites, nextRooms, nextDevices, nextGateways] = results;
            if (nextSites.status === 'fulfilled' && Array.isArray(nextSites.value)) {
                setSites(nextSites.value);
                // Sin una elección previa, el miembro empieza en un coworking al que se unió.
                const joined = session.role === 'ADMIN' || selectedSiteIdRef.current
                    ? [] : await monitoringApi.joinedSites(session.token).catch(() => [] as string[]);
                const preferred = nextSites.value.find(site => joined.includes(site.id)) ?? nextSites.value[0];
                setSelectedSiteId(id => nextSites.value.some(site => site.id === id) ? id : preferred?.id || '');
            }
            if (nextRooms.status === 'fulfilled' && Array.isArray(nextRooms.value)) {
                setRooms(nextRooms.value);
                hasData.current = true;
            }
            if (nextDevices.status === 'fulfilled' && Array.isArray(nextDevices.value)) setDevices(nextDevices.value);
            if (nextGateways.status === 'fulfilled' && Array.isArray(nextGateways.value)) setGateways(nextGateways.value);
            const failed = results.find(result => result.status === 'rejected');
            if (failed?.status === 'rejected') throw failed.reason;
            setError('');
        }
        catch (cause) {
            if (activeToken.current === session.token) setError(cause instanceof Error ? cause.message : 'Could not load data');
        }
        finally {
            if (activeToken.current === session.token) setLoading(false);
        }
    }, [session?.token, session?.role]);
    // El contador de alertas abiertas se consulta aparte: si falla, no bloquea el resto de los datos.
    const refreshAlerts = useCallback(async () => {
        if (!session || session.role !== 'ADMIN')
            return;
        try {
            const [alerts, acknowledged] = await Promise.all([
                alertingApi.alerts(session.token, { status: 'OPEN' }),
                alertingApi.alerts(session.token, { status: 'ACKNOWLEDGED' }),
            ]);
            if (activeToken.current === session.token) { setOpenAlerts(alerts); setAckAlerts(acknowledged); }
        }
        catch {
            if (activeToken.current === session.token) setOpenAlerts(null);
        }
    }, [session?.token, session?.role]);
    useEffect(() => { if (session) {
        void refresh();
        void refreshAlerts();
    } }, [session, refresh, refreshAlerts]);
    useEffect(() => {
        setRoomTypes([]);
        setThresholdsByType({});
    }, [session?.token, selectedSite?.id]);
    useEffect(() => {
        if (!session || !selectedSite) return;
        let cancelled = false;
        void monitoringApi.roomTypes(session.token, selectedSite.id).then(async types => {
            if (cancelled) return;
            setRoomTypes(types);
            const results = await Promise.allSettled(types.map(type => alertingApi.thresholds(session.token, type.id)));
            if (cancelled) return;
            setThresholdsByType(Object.fromEntries(types.map((type, index) => {
                const result = results[index];
                return [type.id, result.status === 'fulfilled' ? result.value : []];
            })));
            const failed = results.find(result => result.status === 'rejected');
            if (failed?.status === 'rejected') setError(failed.reason instanceof Error ? failed.reason.message : 'Could not load thresholds');
        }).catch(cause => {
            if (!cancelled) setError(cause instanceof Error ? cause.message : 'Could not load room types');
        });
        return () => { cancelled = true; };
    }, [session?.token, selectedSite?.id, allRooms]);
    // Las salas que Cloud registra solo (primer minuto del Edge) llegan sin tipo. Todas son salas de
    // coworking, así que se les asigna el tipo interno del local para que se les apliquen los umbrales.
    const classifying = useRef(new Set<string>());
    useEffect(() => {
        if (!session || session.role !== 'ADMIN' || !selectedSite) return;
        const pending = allRooms.filter(room => room.siteId === selectedSite.id && !room.classified && !classifying.current.has(room.id));
        if (!pending.length) return;
        pending.forEach(room => classifying.current.add(room.id));
        void (async () => {
            try {
                const type = await ensureDefaultRoomType(session.token, selectedSite.id);
                const updated = await Promise.all(pending.map(room => monitoringApi.classifyRoom(session.token, room.id, type.id)));
                if (activeToken.current !== session.token) return;
                setRooms(items => items.map(room => {
                    const next = updated.find(item => item.id === room.id);
                    return next ? { ...room, ...next, latest: next.latest ?? room.latest } : room;
                }));
            }
            catch { /* Sin permiso o sin conexión: la sala se intentará clasificar en la próxima sesión. */ }
        })();
    }, [session, selectedSite?.id, allRooms]);
    const [refreshMs, setRefreshMsState] = useState<number>(() => {
        const saved = Number(window.localStorage.getItem('zenroom.refreshMs'));
        return [10000, 30000, 60000, 300000].includes(saved) ? saved : 30000;
    });
    const setRefreshMs = useCallback((ms: number) => { window.localStorage.setItem('zenroom.refreshMs', String(ms)); setRefreshMsState(ms); }, []);
    useEffect(() => {
        if (!session)
            return;
        const timer = window.setInterval(() => { if (session.expiresAt <= Date.now()) {
            signOut();
            return;
        } void refresh(); void refreshAlerts(); }, refreshMs);
        return () => window.clearInterval(timer);
    }, [session, refresh, refreshAlerts, signOut, refreshMs]);
    function enterSession(next: Session) {
        const requested = safeNext();
        sessionStorage.setItem('sensework-session', JSON.stringify(next));
        setSession(next);
        navigate(requested && canVisit(requested.page, next.role) ? requested.page : defaultPage(next.role), requested?.roomId);
    }
    async function login(email: string, password: string) {
        setError('');
        setAuthNotice('');
        enterSession(await signIn(email, password));
    }
    async function register(email: string, password: string, name: string, role: Role) {
        if (role === 'ADMIN')
            await signUpAdmin(email, password, name);
        else
            await signUp(email, password, name);
        await login(email, password);
    }
    const renameSession = useCallback((name: string) => {
        setSession(current => {
            if (!current) return current;
            const next = { ...current, name };
            sessionStorage.setItem('sensework-session', JSON.stringify(next));
            return next;
        });
    }, []);
    const openPublicPage = (next: LegalKind) => {
        window.history.pushState(null, '', pathForPage(next));
        setPublicPage(next);
        window.scrollTo(0, 0);
    };
    const context = useMemo<AppState | null>(() => session ? ({
        session, page, navigate, selectedRoom, openRoom, sites, selectedSite, selectSite: setSelectedSiteId, refreshMs, setRefreshMs,
        rooms, allRooms, devices, gateways, statusFor, thresholdsFor, alertFor, roomTypes, loading, error, notice, notify, refresh,
        setRooms, setRoomTypes, setSites, signOut, renameSession, openAlerts, refreshAlerts,
    }) : null, [session, page, selectedRoomId, selectedRoom, sites, selectedSite, rooms, allRooms, devices, gateways, thresholdsByType, roomTypes, loading, error, notice, refresh, refreshMs, setRefreshMs, allOpenAlerts, refreshAlerts]);
    if (!session && publicPage)
        return <PublicLegalPage kind={publicPage} onOpen={openPublicPage} onBack={() => navigateAuth('login')}/>;
    if (!session)
        return <AuthScreen notice={authNotice} mode={authMode} onModeChange={navigateAuth} onLogin={login} onRegister={register}/>;
    return <Context.Provider value={context}><Shell><ErrorBoundary key={`${page}:${selectedRoomId ?? ''}`}>{renderPage(page, navigate)}</ErrorBoundary></Shell></Context.Provider>;
}
function renderPage(page: Page, navigate: AppState['navigate']): ReactNode {
    switch (page) {
        case 'overview': return <Overview />;
        case 'rooms': return <AdminRooms />;
        case 'room-detail': return <RoomDetail member={false}/>;
        case 'devices': return <Devices />;
        case 'alerts': return <Alerts />;
        case 'insights': return <Insights />;
        case 'reports': return <Reports />;
        case 'members': return <Members />;
        case 'thresholds': return <Thresholds />;
        case 'edge-credentials': return <EdgeCredentials />;
        case 'help': return <Help />;
        case 'diagnostics': return <Diagnostics />;
        case 'member-rooms': return <MemberRooms />;
        case 'member-detail': return <RoomDetail member/>;
        case 'member-report': return <MemberReport />;
        case 'profile': return <MemberProfile />;
        case 'terms':
        case 'privacy': return <Legal kind={page} onOpen={navigate}/>;
    }
}
