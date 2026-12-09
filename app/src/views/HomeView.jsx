import React, { useMemo } from 'react';
import {
  AlertTriangle, ArrowRight, BellOff, BellRing, CheckCircle2, Clock3, PackageX, RefreshCw, ShieldCheck, Truck, Wifi,
} from 'lucide-react';
import StockCard from '../components/StockCard.jsx';
import { Button, EmptyState } from '../components/ui.jsx';
import { attentionCount, greeting } from '../utils.js';

const severityOrder = { empty: 0, anomaly: 1, low: 2, ok: 3 };

export default function HomeView({
  user, shelves, messages, notificationPermission, onEnableNotifications,
  onNotify, onAssignProvider, onGoStock, onRefresh, refreshing,
}) {
  const attention = useMemo(() => shelves
    .filter(shelf => shelf.status !== 'ok')
    .sort((a, b) => (severityOrder[a.status] - severityOrder[b.status])
      || ((a.quantity / Math.max(1, a.capacity)) - (b.quantity / Math.max(1, b.capacity)))), [shelves]);
  const lastMessageByShelf = useMemo(() => {
    const map = new Map();
    for (const message of messages) if (!map.has(message.shelfId)) map.set(message.shelfId, message);
    return map;
  }, [messages]);
  const emptyCount = shelves.filter(shelf => shelf.status === 'empty').length;
  const withoutSupplier = attention.filter(shelf => !shelf.supplier).length;
  const firstName = user.name.split(' ')[0];
  const time = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());

  return (
    <div className="view home-view">
      <header className="view-heading">
        <div>
          <span className="app-eyebrow">{greeting()}, {firstName}</span>
          <h1>Alertas de stock<span>.</span></h1>
          <p>Revisa lo que necesita reposición y avisa a tus proveedores sin salir de aquí.</p>
          <span className="date-line"><Clock3 size={14} />{time}</span>
        </div>
        <Button variant="secondary" icon={RefreshCw} onClick={onRefresh} disabled={refreshing}>
          {refreshing ? 'Actualizando…' : 'Actualizar'}
        </Button>
      </header>

      <NotificationBanner
        permission={notificationPermission}
        onEnable={onEnableNotifications}
        alerts={attentionCount(shelves)}
      />

      <section className="summary-grid" aria-label="Resumen de stock">
        <div className="summary-card warning">
          <span className="summary-icon"><BellRing size={19} /></span>
          <div><strong>{attentionCount(shelves)}</strong><span>por reponer</span></div>
          <small>Bajo mínimo o agotadas</small>
        </div>
        <div className="summary-card danger">
          <span className="summary-icon"><PackageX size={19} /></span>
          <div><strong>{emptyCount}</strong><span>agotadas</span></div>
          <small>No queda ninguna unidad</small>
        </div>
        <div className="summary-card neutral">
          <span className="summary-icon"><Truck size={19} /></span>
          <div><strong>{withoutSupplier}</strong><span>sin proveedor</span></div>
          <small>No se puede avisar todavía</small>
        </div>
      </section>

      <section className="home-alerts">
        <div className="section-heading">
          <div>
            <h2>Prioridad de reposición <span className="count-pill">{attention.length}</span></h2>
            <p>Ordenadas por gravedad y nivel de stock.</p>
          </div>
          <span className="live-indicator"><Wifi size={14} /><i />En vivo</span>
        </div>

        {attention.length > 0 ? (
          <div className="stock-grid">
            {attention.map(shelf => (
              <StockCard
                key={shelf.id}
                shelf={shelf}
                lastMessage={lastMessageByShelf.get(shelf.id)}
                onNotify={onNotify}
                onAssignProvider={onAssignProvider}
              />
            ))}
          </div>
        ) : (
          <div className="all-clear">
            <span><ShieldCheck size={30} /></span>
            <div>
              <h3>Todo tu stock está bajo control</h3>
              <p>No hay repisas por debajo del mínimo en este momento. Te avisaremos en cuanto cambie.</p>
            </div>
            <Button variant="secondary" icon={ArrowRight} onClick={onGoStock}>Ver todo el stock</Button>
          </div>
        )}
      </section>

      <div className="home-bottom-grid">
        <button type="button" className="home-link-card" onClick={onGoStock}>
          <span className="home-link-icon green"><Wifi size={20} /></span>
          <div>
            <strong>Monitoreo de repisas</strong>
            <p>{shelves.filter(shelf => shelf.online).length} de {shelves.length} sensores reportando.</p>
          </div>
          <ArrowRight size={17} />
        </button>
        <button type="button" className="home-link-card" onClick={() => onAssignProvider()}>
          <span className="home-link-icon amber"><Truck size={20} /></span>
          <div>
            <strong>Directorio de proveedores</strong>
            <p>{withoutSupplier ? `${withoutSupplier} productos necesitan proveedor.` : 'Todos los productos críticos tienen contacto.'}</p>
          </div>
          <ArrowRight size={17} />
        </button>
      </div>

      {!shelves.length && (
        <EmptyState
          title="Todavía no hay repisas"
          description="Crea una repisa desde el panel web para empezar a monitorear stock en la app."
        />
      )}
    </div>
  );
}

function NotificationBanner({ permission, onEnable, alerts }) {
  if (permission === 'unsupported') {
    return (
      <div className="notification-banner neutral">
        <BellOff size={19} />
        <div><strong>Este navegador no admite notificaciones</strong><p>Verás las alertas dentro de la app en tiempo real.</p></div>
      </div>
    );
  }
  if (permission === 'granted') {
    return (
      <div className="notification-banner success">
        <CheckCircle2 size={19} />
        <div>
          <strong>Avisos activados en este dispositivo</strong>
          <p>{alerts ? `Te avisaremos cuando cambie el stock de tus ${alerts} repisas críticas.` : 'Te avisaremos en cuanto una repisa llegue al mínimo.'}</p>
        </div>
      </div>
    );
  }
  if (permission === 'denied') {
    return (
      <div className="notification-banner warning">
        <BellOff size={19} />
        <div>
          <strong>Notificaciones bloqueadas</strong>
          <p>Habilítalas desde los ajustes del navegador para recibir avisos de stock fuera de la app.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="notification-banner warning">
      <BellRing size={19} />
      <div>
        <strong>Activa los avisos de stock</strong>
        <p>Recibe una notificación en este dispositivo cuando un producto baje del mínimo.</p>
      </div>
      <Button size="sm" icon={BellRing} onClick={onEnable}>Activar avisos</Button>
    </div>
  );
}
