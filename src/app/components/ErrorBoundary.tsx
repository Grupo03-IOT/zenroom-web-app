import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { RotateCw } from 'lucide-react';
import { tr } from '../../shared/i18n/i18n';

/**
 * Si una pantalla falla al dibujarse (por ejemplo, con una respuesta inesperada del Cloud),
 * muestra un aviso con la opción de recargar en vez de dejar la página en blanco.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; fullPage?: boolean }, { failed: boolean; message: string }> {
    state = { failed: false, message: '' };
    static getDerivedStateFromError(error: unknown) { return { failed: true, message: error instanceof Error ? error.message : String(error) }; }
    componentDidCatch(error: Error, info: ErrorInfo) { console.error('Screen failed to render', error, info.componentStack); }
    render() {
        if (!this.state.failed) return this.props.children;
        const card = <section className="card empty" role="alert" data-testid="screen-error">
            <div className="empty-icon" aria-hidden="true">!</div>
            <h3>{tr('This screen could not be shown')}</h3>
            <p>{tr('The data may have arrived incomplete. Reload to try again.')}</p>
            {this.state.message && <small className="screen-error-detail">{this.state.message}</small>}
            <button type="button" className="button primary" onClick={() => window.location.reload()}><RotateCw aria-hidden="true"/>{tr('Reload')}</button>
        </section>;
        return this.props.fullPage ? <div className="screen-error-page">{card}</div> : card;
    }
}
