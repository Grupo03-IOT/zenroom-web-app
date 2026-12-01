import type { ReactNode } from 'react';
import type { MetricLevel, RoomStatus } from '../../contexts/monitoring/domain/models';
import { ArrowLeft, CircleAlert, CircleCheck, TriangleAlert } from 'lucide-react';
import { tr } from '../../shared/i18n/i18n';
import okShape from '../../shared/assets/status-shape-ok.svg';
import warnShape from '../../shared/assets/status-shape-warn.svg';
import offShape from '../../shared/assets/status-shape-off.svg';
export function Card({ children, className = '', id, 'data-testid': testId }: {
    children: ReactNode;
    className?: string;
    id?: string;
    'data-testid'?: string;
}) { return <section id={id} className={`card ${className}`} data-testid={testId}>{children}</section>; }
export function StatusBadge({ status }: {
    status: RoomStatus;
}) {
    const label = { optimal: 'Optimal', moderate: 'Moderate', bad: 'Not recommended', 'no-data': 'No data' }[status];
    return <span className={`status status-${status}`}>{status === 'bad' ? <i /> : <img src={status === 'optimal' ? okShape : status === 'moderate' ? warnShape : offShape} alt=""/>}{tr(label)}</span>;
}
const levelLabels: Record<MetricLevel, string> = { 'in-range': 'In range', near: 'Near the limit', out: 'Out of range' };
const levelIcons: Record<MetricLevel, ReactNode> = { 'in-range': <CircleCheck />, near: <TriangleAlert />, out: <CircleAlert /> };

export function Kpi({ icon, label, value, suffix, status, level }: {
    icon: ReactNode;
    label: string;
    value: string | number;
    suffix: string;
    status?: RoomStatus;
    /** Si la medida está en su rango, cerca del límite o fuera: colorea la tarjeta. */
    level?: MetricLevel;
}) {
    return <Card className={`kpi ${level ? `kpi-level kpi-${level}` : ''}`}><div className="kpi-label">{icon}<span>{tr(label)}</span></div><div className="kpi-value"><strong>{value}</strong><span>{tr(suffix)}</span></div>{status && <StatusBadge status={status}/>}{level && <span className="kpi-level-badge" data-testid={`level-${label}`}>{levelIcons[level]}{tr(levelLabels[level])}</span>}</Card>;
}
export function Empty({ title, detail, action, 'data-testid': testId }: {
    title: string;
    detail: string;
    action?: ReactNode;
    'data-testid'?: string;
}) { return <Card className="empty" data-testid={testId}><div className="empty-icon" aria-hidden="true">○</div><h3>{tr(title)}</h3><p>{tr(detail)}</p>{action}</Card>; }
export function Unavailable({ message }: {
    message: string;
}) { return <div className="inline-note">{tr(message)}</div>; }

/** Vuelve a la pantalla de origen (por ejemplo, de Diagnóstico a Dispositivos). */
export function BackButton({ label, onClick }: { label: string; onClick: () => void }) {
    return <button type="button" className="back-button" onClick={onClick}><ArrowLeft aria-hidden="true"/>{tr(label)}</button>;
}
