export const DEFAULT_SETTINGS = {
  companyName: 'Stockia',
  primaryColor: '#0d6b56',
  demoMode: false,
};

export const STATUS = {
  ok: { label: 'Stock OK', tone: 'ok' },
  low: { label: 'Stock bajo', tone: 'warning' },
  empty: { label: 'Agotado', tone: 'danger' },
  anomaly: { label: 'Peso irregular', tone: 'danger' },
};

export const number = value => new Intl.NumberFormat('es-PE').format(Number(value) || 0);

export function weight(value) {
  const grams = Number(value) || 0;
  return grams >= 1000
    ? `${new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 }).format(grams / 1000)} kg`
    : `${number(Math.round(grams))} g`;
}

export function dateTime(value) {
  if (!value) return 'Sin lecturas';
  return new Intl.DateTimeFormat('es-PE', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  }).format(new Date(value));
}

export function relativeTime(value) {
  if (!value) return '';
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'hace un momento';
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.round(hours / 24);
  if (days === 1) return 'ayer';
  return `hace ${days} días`;
}

export function greeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

export function stockFill(shelf) {
  return Math.min(100, Math.round((Number(shelf.quantity) / Math.max(1, Number(shelf.capacity))) * 100));
}

export function suggestedRestock(shelf) {
  return Math.max(1, Math.ceil(Number(shelf.capacity) * 0.8) - Number(shelf.quantity));
}

export function supplierDraft(shelf, settings) {
  const greetingName = shelf.supplier?.contactName || shelf.supplier?.name || 'equipo de compras';
  const quantity = Number(shelf.quantity);
  const summary = quantity === 0
    ? `se agotó (0 unidades) y el mínimo es ${shelf.minStock}`
    : `está en ${quantity} unidades, por debajo del mínimo de ${shelf.minStock}`;
  return `Hola ${greetingName}, te escribimos de ${settings.companyName}. `
    + `El producto ${shelf.productName} (SKU ${shelf.sku}) ${summary} en ${shelf.name}. `
    + '¿Podrías confirmarnos disponibilidad y tiempo de reposición? Gracias.';
}

export function searchShelves(shelves, query) {
  const term = query.trim().toLowerCase();
  if (!term) return shelves;
  return shelves.filter(shelf => `${shelf.productName} ${shelf.name} ${shelf.sku} ${shelf.sensorId} ${shelf.supplier?.name || ''}`
    .toLowerCase()
    .includes(term));
}

export function attentionCount(shelves) {
  return shelves.filter(shelf => shelf.status !== 'ok').length;
}
