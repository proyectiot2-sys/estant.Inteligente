import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle, CheckCheck, Package, X,
} from 'lucide-react';
import { STATUS } from '../utils.js';

export function Brand({ settings, onClick, compact = false }) {
  const name = settings?.companyName || 'Stockia';
  const content = (
    <>
      <span className="brand-mark"><Package size={compact ? 19 : 22} strokeWidth={2.2} /></span>
      <span className="brand-copy">
        <strong>{name}<i>.</i></strong>
        {!compact && <small>Alertas de stock</small>}
      </span>
    </>
  );
  if (!onClick) return <div className="app-brand">{content}</div>;
  return <button type="button" className="app-brand" onClick={onClick}>{content}</button>;
}

export function StatusBadge({ status }) {
  const meta = STATUS[status] || STATUS.ok;
  return <span className={`status-badge ${meta.tone}`}><i />{meta.label}</span>;
}

export function Button({
  children, icon: Icon, variant = 'primary', size = 'md', className = '', ...props
}) {
  return (
    <button type="button" className={`app-button ${variant} ${size} ${className}`} {...props}>
      {Icon && <Icon size={size === 'sm' ? 15 : 17} strokeWidth={2} />}
      {children}
    </button>
  );
}

export function IconButton({ label, children, className = '', ...props }) {
  return <button type="button" className={`icon-button ${className}`} aria-label={label} title={label} {...props}>{children}</button>;
}

export function Field({ label, hint, children }) {
  return (
    <label className="app-field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function EmptyState({ icon: Icon = Package, title = 'Nada por aquí', description = '' }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon size={25} /></span>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
    </div>
  );
}

export function Modal({ title, subtitle, children, onClose, footer, size = 'md' }) {
  useEffect(() => {
    const onKeyDown = event => { if (event.key === 'Escape') onClose(); };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <section className={`app-modal ${size}`} role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-header">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <IconButton label="Cerrar" onClick={onClose}><X size={19} /></IconButton>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </section>
    </div>,
    document.body,
  );
}

export function ToastStack({ toasts }) {
  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map(toast => (
        <div key={toast.id} className={`app-toast ${toast.kind}`}>
          {toast.kind === 'error' ? <AlertTriangle size={17} /> : <CheckCheck size={17} />}
          <span>{toast.message}</span>
        </div>
      ))}
    </div>
  );
}

export function LoadingScreen({ message = 'Cargando alertas de stock…' }) {
  return (
    <div className="loading-screen">
      <span className="loading-logo"><Package size={30} /></span>
      <div className="loading-spinner" />
      <p>{message}</p>
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div className="error-state">
      <span><AlertTriangle size={26} /></span>
      <h2>No pudimos cargar la información</h2>
      <p>{message}</p>
      <Button onClick={onRetry}>Reintentar</Button>
    </div>
  );
}
