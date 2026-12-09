import React, { useMemo, useState } from 'react';
import {
  Boxes, RefreshCw, Search,
} from 'lucide-react';
import StockCard from '../components/StockCard.jsx';
import { Button, EmptyState } from '../components/ui.jsx';
import { searchShelves } from '../utils.js';

const FILTERS = [
  { id: 'all', label: 'Todo' },
  { id: 'attention', label: 'Por atender' },
  { id: 'low', label: 'Stock bajo' },
  { id: 'empty', label: 'Agotado' },
  { id: 'anomaly', label: 'Irregular' },
  { id: 'ok', label: 'Stock OK' },
];

export default function StockView({
  shelves, messages, onNotify, onAssignProvider, onRefresh, refreshing,
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const lastMessageByShelf = useMemo(() => {
    const map = new Map();
    for (const message of messages) if (!map.has(message.shelfId)) map.set(message.shelfId, message);
    return map;
  }, [messages]);

  const filtered = useMemo(() => {
    const searched = searchShelves(shelves, query);
    return searched
      .filter(shelf => filter === 'all'
        || (filter === 'attention' ? shelf.status !== 'ok' : shelf.status === filter))
      .sort((a, b) => (a.status === 'ok') - (b.status === 'ok'));
  }, [shelves, query, filter]);

  return (
    <div className="view">
      <header className="view-heading">
        <div>
          <span className="app-eyebrow">MONITOR DE REPISAS</span>
          <h1>Todo tu stock<span>.</span></h1>
          <p>{shelves.length} repisas conectadas a tus sensores de peso.</p>
        </div>
        <Button variant="secondary" icon={RefreshCw} onClick={onRefresh} disabled={refreshing}>
          {refreshing ? 'Actualizando…' : 'Actualizar'}
        </Button>
      </header>

      <section className="panel stock-toolbar">
        <div className="search-box">
          <Search size={18} />
          <input
            type="search"
            placeholder="Buscar producto, SKU, repisa o proveedor…"
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
        </div>
        <div className="filter-pills" role="group" aria-label="Filtrar stock">
          {FILTERS.map(item => {
            const count = item.id === 'all' ? shelves.length
              : item.id === 'attention' ? shelves.filter(shelf => shelf.status !== 'ok').length
                : shelves.filter(shelf => shelf.status === item.id).length;
            return (
              <button
                key={item.id}
                type="button"
                className={filter === item.id ? 'active' : ''}
                onClick={() => setFilter(item.id)}
              >
                {item.label}<span>{count}</span>
              </button>
            );
          })}
        </div>
      </section>

      {filtered.length ? (
        <div className="stock-grid stock-grid-all">
          {filtered.map(shelf => (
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
        <EmptyState
          icon={Boxes}
          title={shelves.length ? 'No hay repisas con ese filtro' : 'Aún no hay repisas registradas'}
          description={shelves.length
            ? 'Cambia el filtro o busca otro producto.'
            : 'Registra tu primera repisa y sensor desde el panel web.'}
        />
      )}
    </div>
  );
}
