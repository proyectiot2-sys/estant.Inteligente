import React from 'react';
import {
  AlertTriangle, BellRing, Package, Plus, Scale, Send, Truck, WifiOff,
} from 'lucide-react';
import { Button, StatusBadge } from './ui.jsx';
import {
  relativeTime, STATUS, stockFill, suggestedRestock, weight,
} from '../utils.js';

export default function StockCard({ shelf, lastMessage, onNotify, onAssignProvider }) {
  const meta = STATUS[shelf.status] || STATUS.ok;
  const fill = stockFill(shelf);
  const icon = shelf.status === 'empty' || shelf.status === 'anomaly'
    ? AlertTriangle
    : shelf.status === 'low' ? BellRing : Package;
  const Icon = icon;
  const needsAttention = shelf.status !== 'ok';

  return (
    <article className={`stock-card tone-${meta.tone} ${needsAttention ? 'needs-attention' : ''}`}>
      <header className="stock-card-head">
        <span className={`product-icon ${meta.tone}`}><Icon size={21} /></span>
        <div className="stock-card-title">
          <h3>{shelf.productName}</h3>
          <p>{shelf.name} <span>·</span> {shelf.sensorId}</p>
        </div>
        <StatusBadge status={shelf.status} />
      </header>

      <div className="stock-quantities">
        <div className="quantity-main">
          <strong>{shelf.quantity}</strong>
          <span>unidades</span>
        </div>
        <div className="stock-progress">
          <div className="progress-track">
            <div className={`progress-fill ${meta.tone}`} style={{ width: `${fill}%` }} />
          </div>
          <small>{fill}% de {shelf.capacity} de capacidad</small>
        </div>
        <div className="quantity-min">
          <strong>{shelf.minStock}</strong>
          <span>mínimo</span>
        </div>
      </div>

      <div className="stock-tags">
        <span><Scale size={14} />{weight(shelf.weight)}</span>
        <span>SKU {shelf.sku}</span>
        {!shelf.online && <span className="offline"><WifiOff size={13} />Sensor sin señal</span>}
      </div>

      <div className={`supplier-line ${shelf.supplier ? '' : 'missing'}`}>
        <Truck size={16} />
        {shelf.supplier ? (
          <div>
            <strong>{shelf.supplier.name}</strong>
            <small>
              {shelf.supplier.contactName || 'Sin contacto'}
              {shelf.supplier.phone ? ` · ${shelf.supplier.phone}` : ''}
            </small>
          </div>
        ) : (
          <div>
            <strong>Sin proveedor asignado</strong>
            <small>Asígnalo para poder enviar el aviso de reposición.</small>
          </div>
        )}
      </div>

      {lastMessage && (
        <p className="last-notice">
          Último aviso {relativeTime(lastMessage.createdAt)} · {lastMessage.channel === 'email' ? 'correo' : lastMessage.channel === 'whatsapp' ? 'WhatsApp' : 'registro'}
        </p>
      )}

      <footer className="stock-card-footer">
        {shelf.supplier ? (
          <Button size="sm" icon={Send} onClick={() => onNotify(shelf)}>
            Avisar al proveedor
          </Button>
        ) : (
          <Button size="sm" variant="secondary" icon={Plus} onClick={() => onAssignProvider(shelf)}>
            Asignar proveedor
          </Button>
        )}
        {needsAttention && <span className="restock-hint">Pedir ~{suggestedRestock(shelf)} u.</span>}
      </footer>
    </article>
  );
}
