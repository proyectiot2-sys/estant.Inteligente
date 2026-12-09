import React, { useState } from 'react';
import {
  AlertTriangle, Check, Trash2,
} from 'lucide-react';
import { api } from '../api.js';
import { Button, Field, Modal } from './ui.jsx';

const emptyForm = {
  name: '',
  contactName: '',
  email: '',
  phone: '',
  notes: '',
};

export default function ProviderModal({ supplier, onClose, onSaved, notify }) {
  const [form, setForm] = useState(() => supplier ? {
    name: supplier.name || '',
    contactName: supplier.contactName || '',
    email: supplier.email || '',
    phone: supplier.phone || '',
    notes: supplier.notes || '',
  } : emptyForm);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState('');
  const update = (key, value) => setForm(previous => ({ ...previous, [key]: value }));

  const save = async event => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const result = await api(supplier ? `/suppliers/${supplier.id}` : '/suppliers', {
        method: supplier ? 'PUT' : 'POST',
        body: form,
      });
      await onSaved?.(result.supplier);
      notify(supplier ? 'Proveedor actualizado.' : 'Proveedor creado.');
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    setError('');
    try {
      await api(`/suppliers/${supplier.id}`, { method: 'DELETE' });
      await onSaved?.(null);
      notify('Proveedor eliminado. Sus productos quedaron sin proveedor.');
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Modal
      title={supplier ? 'Editar proveedor' : 'Nuevo proveedor'}
      subtitle="Los datos de contacto se usan para preparar el mensaje de reposición."
      onClose={onClose}
      footer={(
        <div className="modal-actions">
          {supplier && !confirmDelete && (
            <Button variant="ghost-danger" icon={Trash2} onClick={() => setConfirmDelete(true)}>
              Eliminar
            </Button>
          )}
          <div className="push-right">
            <Button variant="ghost" onClick={onClose} disabled={saving || deleting}>Cancelar</Button>
            <Button type="submit" form="provider-form" icon={Check} disabled={saving || deleting}>
              {saving ? 'Guardando…' : 'Guardar proveedor'}
            </Button>
          </div>
        </div>
      )}
    >
      {confirmDelete && (
        <div className="delete-confirm">
          <AlertTriangle size={19} />
          <div>
            <strong>¿Eliminar a {supplier.name}?</strong>
            <p>Los productos asignados quedarán sin proveedor, pero el historial de avisos se conserva.</p>
          </div>
          <div className="delete-confirm-actions">
            <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)} disabled={deleting}>No</Button>
            <Button size="sm" variant="danger" onClick={remove} disabled={deleting}>
              {deleting ? 'Eliminando…' : 'Sí, eliminar'}
            </Button>
          </div>
        </div>
      )}

      <form id="provider-form" className="app-form" onSubmit={save}>
        <Field label="Nombre del proveedor">
          <input
            required
            maxLength={120}
            placeholder="Distribuidora Andina"
            value={form.name}
            onChange={event => update('name', event.target.value)}
          />
        </Field>
        <div className="form-grid">
          <Field label="Persona de contacto">
            <input
              maxLength={120}
              placeholder="María Quispe"
              value={form.contactName}
              onChange={event => update('contactName', event.target.value)}
            />
          </Field>
          <Field label="Teléfono / WhatsApp">
            <input
              type="tel"
              maxLength={40}
              placeholder="+51 987 654 321"
              value={form.phone}
              onChange={event => update('phone', event.target.value)}
            />
          </Field>
        </div>
        <Field label="Correo electrónico">
          <input
            type="email"
            maxLength={254}
            placeholder="ventas@proveedor.com"
            value={form.email}
            onChange={event => update('email', event.target.value)}
          />
        </Field>
        <Field label="Notas" hint="Horarios de atención, tiempos de entrega, pedido mínimo…">
          <textarea
            rows={3}
            maxLength={500}
            placeholder="Entrega en 48 horas."
            value={form.notes}
            onChange={event => update('notes', event.target.value)}
          />
        </Field>
        {error && (
          <div className="inline-error">
            <AlertTriangle size={17} />
            <span>{error}</span>
          </div>
        )}
      </form>
    </Modal>
  );
}
