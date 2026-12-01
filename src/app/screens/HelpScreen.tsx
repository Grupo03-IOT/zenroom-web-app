import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { useApp } from '../App';
import { tr } from '../../shared/i18n/i18n';
import { Card } from '../components/Ui';

type Faq = { question: string; answer: string };

// Preguntas comunes a todas las cuentas.
const common: Faq[] = [
    { question: 'What does the color of each room mean?', answer: 'The color compares the latest reading with the comfort thresholds of the site. Green (optimal): every value is below its warning level. Yellow (moderate): a value reached its warning level or the room has an open warning alert. Red (not recommended): a value reached its critical level or the room has an open critical alert. Grey (no data): the room has not reported in the last five minutes.' },
    { question: 'How often is the data updated?', answer: 'Each device measures every few seconds and the cloud keeps one record per minute. A new reading can take up to two minutes to appear. You can change how often the page refreshes in the selector at the top.' },
    { question: 'How is occupancy calculated?', answer: 'The device detects presence with a motion sensor and a distance sensor. A room counts as occupied when presence was detected during most of the minute; the number of people shown is the capacity configured for that room.' },
    { question: 'Can I change the language?', answer: 'Yes. Use the ES / EN switch at the top of the page. Your choice is kept on this browser.' },
];

const admin: Faq[] = [
    { question: 'How do I add a room?', answer: 'Go to Rooms, press "Add room", choose the site and write its name. You can also set how many people use it when it is occupied. Rooms that a device reports for the first time are added automatically.' },
    { question: 'When does an alert open and close?', answer: 'An alert opens when a value stays above its threshold for the sustained minutes set in Thresholds. It closes automatically when the room returns to normal. You can acknowledge it and record the corrective action from Alerts.' },
    { question: 'How do I change the comfort thresholds?', answer: 'Open Thresholds, edit the warning and critical values or add a metric, and press "Save thresholds". The local edge node downloads the new values, so alerts keep working even without internet.' },
    { question: 'A device appears as offline. What should I check?', answer: 'Check that the device is powered and connected, and that the local edge node is running. In Devices → Diagnostics you can see the last connection of each edge node and how many minutes are pending upload.' },
    { question: 'How do I connect a new edge node?', answer: 'In Devices → Edge credentials, create a key for the node and copy it into its configuration. The key is shown only once.' },
    { question: 'How do I give someone access?', answer: 'Each person creates an account from the sign-up page. You can see every account in Members and deactivate or reactivate member accounts there.' },
];

const member: Faq[] = [
    { question: 'How do I choose a room?', answer: 'In Rooms, compare the noise, temperature and occupancy of each room and open it to see its recent trend. Rooms in green offer the best conditions right now.' },
    { question: 'How do I report a problem in a room?', answer: 'Use "Report discomfort", choose the room and describe what bothers you. The site team receives your report and can follow it up.' },
];

// Anima la altura entre 0 y la medida real del contenido, igual al abrir y al cerrar.
// Abierta queda en "auto" para adaptarse si cambia el ancho; cerrada sale del foco y del lector.
function Collapsible({ open, id, labelledBy, children }: { open: boolean; id: string; labelledBy: string; children: ReactNode }) {
    const ref = useRef<HTMLDivElement>(null);
    const [height, setHeight] = useState(open ? 'auto' : '0px');
    const mounted = useRef(false);
    useLayoutEffect(() => {
        if (!mounted.current) { mounted.current = true; return; }
        const element = ref.current;
        if (!element) return;
        // Sin animaciones no llega transitionend: se abre o cierra directamente.
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setHeight(open ? 'auto' : '0px'); return; }
        const full = `${element.scrollHeight}px`;
        if (open) { setHeight(full); return; }
        // Desde "auto" no hay transición: se fija la altura actual y en el siguiente cuadro se lleva a 0.
        setHeight(full);
        const frame = requestAnimationFrame(() => requestAnimationFrame(() => setHeight('0px')));
        return () => cancelAnimationFrame(frame);
    }, [open]);
    return <div ref={ref} className="faq-answer" id={id} role="region" aria-labelledby={labelledBy} inert={!open} style={{ height }}
        onTransitionEnd={event => { if (event.propertyName === 'height' && open) setHeight('auto'); }}>{children}</div>;
}

export function Help() {
    const { session } = useApp();
    const items = [...common, ...(session.role === 'ADMIN' ? admin : member)];
    const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
    const toggle = (index: number) => setOpen(current => {
        const next = new Set(current);
        if (!next.delete(index)) next.add(index);
        return next;
    });
    return <Card className="faq-card">
        <h2>{tr('Frequently asked questions')}</h2>
        <div className="faq-list">{items.map((item, index) => {
            const expanded = open.has(index);
            return <div key={item.question} className={`faq-item ${expanded ? 'open' : ''}`}>
                <h3 className="faq-heading"><button type="button" className="faq-question" id={`faq-q-${index}`} aria-expanded={expanded} aria-controls={`faq-a-${index}`} onClick={() => toggle(index)}>
                    <span>{tr(item.question)}</span><ChevronDown aria-hidden="true" />
                </button></h3>
                <Collapsible open={expanded} id={`faq-a-${index}`} labelledBy={`faq-q-${index}`}><p>{tr(item.answer)}</p></Collapsible>
            </div>;
        })}</div>
        <p className="muted faq-foot">{tr('Did not find your answer? Contact the administrator of your coworking space.')}</p>
    </Card>;
}
