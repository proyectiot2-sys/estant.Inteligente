import React, { useState } from 'react';
import {
  AlertTriangle, Bell, CheckCheck, History, Mail, MessageCircle, RefreshCw, Send, ShieldCheck,
} from 'lucide-react';
import { api } from '../api.js';
import { Button, EmptyState } from '../components/ui.jsx';
import { dateTime, relativeTime } from '../utils.js';

const channelMeta = {
  whatsapp: { label: 'WhatsApp', icon: MessageCircle },
  email: { label: 'Correo', icon: Mail },
  record: { label: 'Registrado', icon: History },
};

const alertMeta = {
  low_stock: { label: 'Stock bajo', icon: AlertTriangle },
  empty: { label: 'Repisa vacía', icon: AlertTriangle },
  unknown_weight: { label: 'Peso irregular', icon: ShieldCheck },
  out_of_hours: { label: 'Fuera de horario', icon: Bell },
};

export default function ActivityView({
  alerts, messages, onRefresh, notify,
}) {
  const [tab, setTab] = useState('messages');
  const [busy, setBusy] = useState(false);
  const unread = alerts.filter(alert => !alert.read).length;

  const markAll = async () => {
    setBusy(true);
    try {
      await api('/alerts/read-all', { method: 'POST' });
      notify('Todas las alertas fueron marcadas como revisadas.');
      await onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="view">
      <header className="view-heading">
        <div>
          <span className="app-eyebrow">TRAZABILIDAD</span>
          <h1>Actividad<span>.</span></h1>
          <p>Historial de avisos enviados y alertas detectadas por tus sensores.</p>
        </div>
        <Button variant="secondary" icon={RefreshCw} onClick={onRefresh}>Actualizar</Button>
      </header>

      <div className="activity-tabs panel">
        <button type="button" className={tab === 'messages' ? 'active' : ''} onClick={() => setTab('messages')}>
          <Send size={16} /> Avisos a proveedores <span>{messages.length}</span>
        </button>
        <button type="button" className={tab === 'alerts' ? 'active' : ''} onClick={() => setTab('alerts')}>
          <Bell size={16} /> Alertas del sistema <span>{alerts.length}</span>
          {unread > 0 && <i className="unread-dot" />}
        </button>
      </div>

      {tab === 'messages' ? (
        <section className="activity-list">
          {messages.length ? messages.map(message => {
            const channel = channelMeta[message.channel] || channelMeta.record;
            const ChannelIcon = channel.icon;
            return (
              <article className="activity-card message-card" key={message.id}>
                <span className="activity-icon"><ChannelIcon size={18} /></span>
                <div className="activity-content">
                  <header>
                    <strong>{message.supplierName}</strong>
                    <span className={`channel-badge ${message.channel}`}>{channel.label}</span>
                    <small title={dateTime(message.createdAt)}>{relativeTime(message.createdAt)}</small>
                  </header>
                  <p className="activity-product">{message.productName} · {message.shelfName}</p>
                  <p className="activity-message">{message.message}</p>
                  <footer>
                    <span>{dateTime(message.createdAt)}</span>
                    {message.createdByName && <span>Por {message.createdByName}</span>}
                  </footer>
                </div>
              </article>
            );
          }) : (
            <EmptyState
              icon={Send}
              title="Aún no hay avisos enviados"
              description="Cuando avises a un proveedor desde una alerta de stock, quedará registrado aquí."
            />
          )}
        </section>
      ) : (
        <section className="activity-list">
          <div className="activity-actions">
            <span>{unread ? `${unread} alertas sin revisar` : 'Todas las alertas están revisadas'}</span>
            <Button size="sm" variant="secondary" icon={CheckCheck} disabled={!unread || busy} onClick={markAll}>
              {busy ? 'Guardando…' : 'Marcar todas como leídas'}
            </Button>
          </div>
          {alerts.length ? alerts.map(alert => {
            const meta = alertMeta[alert.type] || alertMeta.low_stock;
            const AlertIcon = meta.icon;
            return (
              <article className={`activity-card alert-activity ${alert.severity} ${alert.read ? 'is-read' : ''}`} key={alert.id}>
                <span className="activity-icon"><AlertIcon size={18} /></span>
                <div className="activity-content">
                  <header>
                    <strong>{alert.title}</strong>
                    <span className={`channel-badge ${alert.severity}`}>{alert.severity === 'critical' ? 'Crítica' : 'Aviso'}</span>
                    {!alert.read && <i className="unread-label">Nueva</i>}
                    <small title={dateTime(alert.createdAt)}>{relativeTime(alert.createdAt)}</small>
                  </header>
                  <p className="activity-message">{alert.message}</p>
                  <footer>
                    <span>{alert.productName} · {alert.shelfName}</span>
                    <span>{dateTime(alert.createdAt)}</span>
                  </footer>
                </div>
              </article>
            );
          }) : (
            <EmptyState
              icon={ShieldCheck}
              title="Sin alertas registradas"
              description="Las alertas de stock, peso irregular o actividad fuera de horario aparecerán aquí."
            />
          )}
        </section>
      )}
    </div>
  );
}
