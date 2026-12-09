import React, { useMemo, useState } from 'react';
import {
  AlertTriangle, Mail, Package, Pencil, Phone, Plus, Search, Truck, Users,
} from 'lucide-react';
import { api } from '../api.js';
import ProviderModal from '../components/ProviderModal.jsx';
import { Button, EmptyState } from '../components/ui.jsx';
import { number } from '../utils.js';

export default function ProvidersView({
  suppliers, products, shelves, onRefresh, notify,
}) {
  const [query, setQuery] = useState('');
  const [modal, setModal] = useState(undefined);
  const [savingProduct, setSavingProduct] = useState('');

  const attentionBySupplier = useMemo(() => {
    const map = new Map();
    for (const shelf of shelves) {
      if (shelf.status === 'ok' || !shelf.supplier?.id) continue;
      map.set(shelf.supplier.id, (map.get(shelf.supplier.id) || 0) + 1);
    }
    return map;
  }, [shelves]);

  const productStock = useMemo(() => {
    const map = new Map();
    for (const shelf of shelves) {
      const current = map.get(shelf.productId) || { units: 0, attention: false };
      current.units += shelf.quantity;
      current.attention ||= shelf.status !== 'ok';
      map.set(shelf.productId, current);
    }
    return map;
  }, [shelves]);

  const term = query.trim().toLowerCase();
  const filteredSuppliers = suppliers.filter(supplier => !term
    || `${supplier.name} ${supplier.contactName} ${supplier.email} ${supplier.phone}`.toLowerCase().includes(term));
  const filteredProducts = products.filter(product => !term
    || `${product.name} ${product.sku} ${product.category} ${product.supplier?.name || ''}`.toLowerCase().includes(term));
  const assigned = products.filter(product => product.supplierId).length;

  const assign = async (product, supplierId) => {
    setSavingProduct(product.id);
    try {
      await api(`/products/${product.id}`, {
        method: 'PUT',
        body: {
          name: product.name,
          sku: product.sku,
          category: product.category,
          unitWeight: product.unitWeight,
          description: product.description || '',
          supplierId: supplierId || null,
        },
      });
      notify(supplierId ? 'Proveedor asignado al producto.' : 'Producto sin proveedor.');
      await onRefresh();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSavingProduct('');
    }
  };

  return (
    <div className="view">
      <header className="view-heading">
        <div>
          <span className="app-eyebrow">DIRECTORIO Y ASIGNACIONES</span>
          <h1>Proveedores<span>.</span></h1>
          <p>Guarda los contactos y asigna un proveedor a cada producto para avisar en un toque.</p>
        </div>
        <Button icon={Plus} onClick={() => setModal(null)}>Nuevo proveedor</Button>
      </header>

      <section className="provider-stats">
        <div><span><Truck size={18} /></span><strong>{suppliers.length}</strong><small>proveedores</small></div>
        <div><span><Package size={18} /></span><strong>{assigned}</strong><small>productos asignados</small></div>
        <div><span><AlertTriangle size={18} /></span><strong>{products.length - assigned}</strong><small>productos sin proveedor</small></div>
      </section>

      <section className="panel provider-toolbar">
        <div className="search-box">
          <Search size={18} />
          <input
            type="search"
            placeholder="Buscar proveedor, producto o SKU…"
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
        </div>
        <span className="provider-toolbar-note">
          <Users size={15} /> {number(suppliers.reduce((sum, supplier) => sum + supplier.productCount, 0))} asignaciones activas
        </span>
      </section>

      <section>
        <div className="section-heading">
          <div>
            <h2>Directorio <span className="count-pill">{filteredSuppliers.length}</span></h2>
            <p>Toca editar para actualizar teléfono, correo o notas.</p>
          </div>
        </div>

        {filteredSuppliers.length ? (
          <div className="supplier-grid">
            {filteredSuppliers.map(supplier => {
              const critical = attentionBySupplier.get(supplier.id) || 0;
              return (
                <article className="supplier-card" key={supplier.id}>
                  <header>
                    <span className="supplier-avatar">{(supplier.name || '?').slice(0, 2).toUpperCase()}</span>
                    <div>
                      <h3>{supplier.name}</h3>
                      <p>{supplier.contactName || 'Sin persona de contacto'}</p>
                    </div>
                    <button
                      type="button"
                      className="icon-button small"
                      aria-label={`Editar ${supplier.name}`}
                      title="Editar proveedor"
                      onClick={() => setModal(supplier)}
                    >
                      <Pencil size={15} />
                    </button>
                  </header>
                  <div className="supplier-tags">
                    <span>{supplier.productCount} {supplier.productCount === 1 ? 'producto' : 'productos'}</span>
                    {critical > 0 && <span className="alert-tag"><AlertTriangle size={12} />{critical} por reponer</span>}
                  </div>
                  <div className="supplier-contact">
                    {supplier.phone && <a href={`tel:${supplier.phone.replace(/\s/g, '')}`}><Phone size={14} />{supplier.phone}</a>}
                    {supplier.email && <a href={`mailto:${supplier.email}`}><Mail size={14} />{supplier.email}</a>}
                    {!supplier.phone && !supplier.email && <small>Sin teléfono ni correo registrado</small>}
                  </div>
                  {supplier.notes && <p className="supplier-notes">{supplier.notes}</p>}
                </article>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={Truck}
            title={suppliers.length ? 'No encontramos proveedores' : 'Aún no tienes proveedores'}
            description={suppliers.length
              ? 'Prueba con otro nombre o correo.'
              : 'Crea tu primer proveedor para poder enviar avisos de reposición.'}
          />
        )}
      </section>

      <section className="assignments-section">
        <div className="section-heading">
          <div>
            <h2>Asignaciones por producto <span className="count-pill">{filteredProducts.length}</span></h2>
            <p>El aviso de stock se envía al proveedor asignado a cada producto.</p>
          </div>
        </div>

        {filteredProducts.length ? (
          <div className="assignment-list panel">
            {filteredProducts.map(product => {
              const stock = productStock.get(product.id);
              return (
                <div className="assignment-row" key={product.id}>
                  <span className={`assignment-icon ${stock?.attention ? 'attention' : ''}`}><Package size={18} /></span>
                  <div className="assignment-product">
                    <strong>{product.name}</strong>
                    <small>{product.sku} · {product.category}{stock ? ` · ${stock.units} u. en stock` : ''}</small>
                  </div>
                  {stock?.attention && <span className="mini-alert-label">Por reponer</span>}
                  <select
                    aria-label={`Proveedor de ${product.name}`}
                    value={product.supplierId || ''}
                    disabled={savingProduct === product.id}
                    onChange={event => assign(product, event.target.value)}
                  >
                    <option value="">Sin proveedor</option>
                    {suppliers.map(supplier => (
                      <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
                    ))}
                  </select>
                  {savingProduct === product.id && <span className="saving-dot" aria-label="Guardando" />}
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={Package}
            title={products.length ? 'No hay productos con ese filtro' : 'Aún no hay productos'}
            description="Crea productos desde el panel web para asignarles un proveedor."
          />
        )}
      </section>

      {modal !== undefined && (
        <ProviderModal
          supplier={modal}
          onClose={() => setModal(undefined)}
          onSaved={onRefresh}
          notify={notify}
        />
      )}
    </div>
  );
}
