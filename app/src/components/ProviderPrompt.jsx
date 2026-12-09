import React, { useState } from 'react';
import {
  AlertTriangle, History, Mail, MessageCircle, Send, Truck,
} from 'lucide-react';
import { api } from '../api.js';
import { supplierDraft } from '../utils.js';
import { Button, Modal } from './ui.jsx';

export default function ProviderPrompt({ shelf, settings, onClose, onSent, notify }) {
  const [message, setMessage] = useState(() => supplierDraft(shelf, settings));
  const [sending, setSending] = useState('');
  const [error, setError] = useState('');
  const supplier = shelf.supplier;
  const hasPhone = Boolean(supplier?.phone);
  const hasEmail = Boolean(supplier?.email);

  const send = async channel => {
    setError('');
    setSending(channel);
    let popup = null;
    if (channel === 'whatsapp') {
      popup = window.open('', '_blank');
      if (popup) popup.opener = null;
    }
    try {
      const result = await api(`/shelves/${shelf.id}/supplier-message`, {
        method: 'POST',
        body: { channel, message },
      });
      onSent?.(result);
      if (channel === 'whatsapp' && result.links?.whatsapp) {
        if (popup) popup.location.href = result.links.whatsapp;
        else window.location.href = result.links.whatsapp;
        notify('Aviso registrado. Abriendo WhatsApp…');
      } else if (channel === 'email' && result.links?.email) {
        window.location.href = result.links.email;
        notify('Aviso registrado. Abriendo tu correo…');
      } else {
        notify('Aviso registrado en el historial.');
      }
      onClose();
    } catch (err) {
      popup?.close();
      setError(err.message);
    } finally {
      setSending('');
    }
  };

  return (
    <Modal
      title="¿Deseas enviar el mensaje al proveedor?"
      subtitle={`${shelf.productName} · ${shelf.name}`}
      onClose={onClose}
      footer={(
        <div className="prompt-actions">
          <Button variant="ghost" onClick={onClose} disabled={Boolean(sending)}>Cancelar</Button>
          <div className="prompt-send-actions">
            <Button
              variant="secondary"
              icon={History}
              onClick={() => send('record')}
              disabled={Boolean(sending)}
            >
              {sending === 'record' ? 'Guardando…' : 'Solo registrar'}
            </Button>
            {hasEmail && (
              <Button
                variant="secondary"
                icon={Mail}
                onClick={() => send('email')}
                disabled={Boolean(sending)}
              >
                {sending === 'email' ? 'Enviando…' : 'Correo'}
              </Button>
            )}
            {hasPhone && (
              <Button
                className="whatsapp-button"
                icon={MessageCircle}
                onClick={() => send('whatsapp')}
                disabled={Boolean(sending)}
              >
                {sending === 'whatsapp' ? 'Enviando…' : 'WhatsApp'}
              </Button>
            )}
          </div>
        </div>
      )}
    >
      <div className="prompt-supplier">
        <span className="prompt-supplier-icon"><Truck size={20} /></span>
        <div>
          <strong>{supplier?.name || 'Proveedor sin asignar'}</strong>
          <p>
            {supplier?.contactName || 'Sin contacto'}
            {supplier?.phone ? ` · ${supplier.phone}` : ''}
            {supplier?.email ? ` · ${supplier.email}` : ''}
          </p>
        </div>
      </div>

      <div className="prompt-stock">
        <div><span>Stock actual</span><strong>{shelf.quantity} u.</strong></div>
        <div><span>Mínimo</span><strong>{shelf.minStock} u.</strong></div>
        <div><span>Repisa</span><strong>{shelf.name}</strong></div>
      </div>

      <label className="prompt-message">
        <span>Mensaje para el proveedor</span>
        <textarea
          rows={7}
          maxLength={1000}
          value={message}
          onChange={event => setMessage(event.target.value)}
        />
        <small>{message.length} / 1000 caracteres · puedes editarlo antes de enviarlo.</small>
      </label>

      {!hasPhone && !hasEmail && (
        <div className="inline-warning">
          <AlertTriangle size={17} />
          <p>Este proveedor no tiene teléfono ni correo. Puedes registrar el aviso y completar sus datos en Proveedores.</p>
        </div>
      )}

      {error && (
        <div className="inline-error">
          <AlertTriangle size={17} />
          <span>{error}</span>
        </div>
      )}

      <p className="prompt-note">
        El aviso quedará guardado en el historial. Para WhatsApp o correo se abrirá la aplicación correspondiente
        con el mensaje listo para enviar.
      </p>
    </Modal>
  );
}
