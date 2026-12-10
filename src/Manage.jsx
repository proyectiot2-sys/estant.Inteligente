import React, { useCallback, useEffect, useState } from 'react';
import { api, Badge, Brand, Button, date, Empty, exportCSV, Field, I, Modal, num, weight } from './ui.jsx';
import { ShelfCard } from './Dashboard.jsx';

export function PageHeading({ eyebrow, title, description, children }) { return <div className="page-title-row"><div><div className="eyebrow">{eyebrow || 'ESPACIO DE TRABAJO'}</div><h1>{title}<span className="heading-dot">.</span></h1><p>{description}</p></div><div className="page-actions">{children}</div></div>; }
export function Inventory({ shelves, products, onShelf, onEditProduct, onAddShelf, canEdit }) { const [tab,setTab] = useState('shelves'); const [search,setSearch] = useState(''); const [status,setStatus] = useState('all'); const list = shelves.filter(s => `${s.productName} ${s.name} ${s.sensorId} ${s.sku}`.toLowerCase().includes(search.toLowerCase()) && (status === 'all' || s.status === status)); const ps = products.filter(p => `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(search.toLowerCase())); return <><PageHeading eyebrow="INVENTARIO INTELIGENTE" title="Tu inventario" description="Cada producto en su lugar. Cada unidad bajo control."><Button variant="secondary" icon="Download" onClick={() => exportCSV('inventario-stockia.csv', shelves.map(s => ({ Repisa:s.name,Producto:s.productName,SKU:s.sku,Unidades:s.quantity,Peso_g:s.weight,Mínimo:s.minStock,Capacidad:s.capacity,Estado:s.status })))}>Exportar</Button>{canEdit && <Button icon="Plus" onClick={tab === 'shelves' ? onAddShelf : () => onEditProduct(null)}>{tab === 'shelves' ? 'Nueva repisa' : 'Nuevo producto'}</Button>}</PageHeading><div className="panel inventory-controls"><div className="tabs"><button className={tab === 'shelves' ? 'active' : ''} onClick={() => setTab('shelves')}><I name="Boxes" size={16} />Repisas <span>{shelves.length}</span></button><button className={tab === 'products' ? 'active' : ''} onClick={() => setTab('products')}><I name="Package" size={16} />Productos <span>{products.length}</span></button></div><div className="filter-row"><div className="search-field"><I name="Search" size={17} /><input placeholder={tab === 'shelves' ? 'Buscar producto, repisa o sensor…' : 'Buscar nombre o SKU…'} value={search} onChange={e => setSearch(e.target.value)} /></div>{tab === 'shelves' && <select value={status} onChange={e => setStatus(e.target.value)} aria-label="Filtrar estado"><option value="all">Todos los estados</option><option value="ok">Stock OK</option><option value="low">Stock bajo</option><option value="empty">Vacío</option><option value="anomaly">Peso irregular</option></select>}<span className="results-hint">{tab === 'shelves' ? list.length : ps.length} resultados</span></div></div>{tab === 'shelves' ? <div className="inventory-grid">{list.map(s => <ShelfCard key={s.id} shelf={s} onClick={onShelf} />)}{!list.length && <Empty title="No encontramos repisas" description="Cambia tu búsqueda o agrega una nueva repisa." />}</div> : <div className="panel table-wrap"><table><thead><tr><th>Producto</th><th>SKU</th><th>Categoría</th><th>Peso unitario</th><th>Repisas</th><th>Acciones</th></tr></thead><tbody>{ps.map(p => <tr key={p.id}><td><div className="table-product"><span className="product-icon green"><I name="Package" size={19} /></span><div><strong>{p.name}</strong><small>{p.description || 'Producto de inventario'}</small></div></div></td><td><code>{p.sku}</code></td><td><span className="category-pill">{p.category}</span></td><td>{weight(p.unitWeight)}</td><td>{shelves.filter(s => s.productId === p.id).length} asignadas</td><td>{canEdit ? <button className="icon-btn" onClick={() => onEditProduct(p)} aria-label={`Editar ${p.name}`}><I name="Pencil" size={16} /></button> : <span className="muted">Solo lectura</span>}</td></tr>)}</tbody></table>{!ps.length && <Empty title="No encontramos productos" />}</div>}</>; }

export function Movements({ movements }) { const [search,setSearch] = useState(''); const [type,setType] = useState('all'); const [day,setDay] = useState(''); const [page,setPage] = useState(0); const filtered = movements.filter(m => `${m.productName} ${m.shelfName}`.toLowerCase().includes(search.toLowerCase()) && (type === 'all' || m.type === type) && (!day || new Date(m.createdAt).toLocaleDateString('en-CA') === day)); const change = (fn,val) => {fn(val);setPage(0);}; return <><PageHeading eyebrow="TRAZABILIDAD" title="Historial de movimientos" description="Cada ingreso y retiro, registrado automáticamente."><Button variant="secondary" icon="Download" onClick={() => exportCSV('movimientos-stockia.csv', filtered.map(m => ({ Fecha:new Date(m.createdAt).toISOString(),Producto:m.productName,Repisa:m.shelfName,Tipo:m.type === 'in' ? 'Ingreso' : 'Retiro',Unidades:m.quantity,Peso_antes_g:m.beforeWeight,Peso_después_g:m.afterWeight,Movimiento_detectado:m.motion ? 'Sí' : 'No',Simulado:m.simulated ? 'Sí' : 'No' })))}>Exportar CSV</Button></PageHeading><div className="mini-stats"><div><span className="movement-icon in"><I name="ArrowDownLeft" /></span><span><small>Unidades ingresadas · vista actual</small><strong>{num(filtered.filter(m => m.type === 'in').reduce((a,m) => a + m.quantity,0))}</strong></span></div><div><span className="movement-icon out"><I name="ArrowUpRight" /></span><span><small>Unidades retiradas · vista actual</small><strong>{num(filtered.filter(m => m.type === 'out').reduce((a,m) => a + m.quantity,0))}</strong></span></div><div><span className="stat-icon purple"><I name="Activity" /></span><span><small>Movimientos registrados</small><strong>{num(filtered.length)}</strong></span></div></div><section className="panel"><div className="filter-row table-filters"><div className="search-field"><I name="Search" size={17} /><input placeholder="Buscar producto o repisa…" value={search} onChange={e => change(setSearch,e.target.value)} /></div><select value={type} onChange={e => change(setType,e.target.value)} aria-label="Tipo de movimiento"><option value="all">Todos los movimientos</option><option value="in">Ingresos</option><option value="out">Retiros</option></select><input type="date" value={day} onChange={e => change(setDay,e.target.value)} aria-label="Fecha de los movimientos" /></div><div className="table-wrap"><table><thead><tr><th>Fecha y hora</th><th>Producto / Repisa</th><th>Movimiento</th><th>Unidades</th><th>Peso antes / después</th><th>Detección</th></tr></thead><tbody>{filtered.slice(page*12,page*12+12).map(m => <tr key={m.id}><td><strong className="table-date">{date(m.createdAt)}</strong>{m.simulated && <small className="sim-tag">Simulado</small>}</td><td><strong>{m.productName}</strong><small className="table-sub">{m.shelfName}</small></td><td><span className={`movement-pill ${m.type}`}><I name={m.type === 'in' ? 'ArrowDownLeft' : 'ArrowUpRight'} size={14} />{m.type === 'in' ? 'Ingreso' : 'Retiro'}</span></td><td><b className={`movement-delta ${m.type}`}>{m.type === 'in' ? '+' : '−'}{m.quantity}</b></td><td>{weight(m.beforeWeight)}<I name="ArrowRight" size={12} className="inline-icon" />{weight(m.afterWeight)}</td><td><span className="detection"><I name={m.motion ? 'Activity' : 'Scale'} size={14} />{m.motion ? 'Movimiento' : 'Solo peso'}</span></td></tr>)}</tbody></table></div>{!filtered.length && <Empty title="No hay movimientos en esta vista" description="Prueba otra fecha o registra una lectura para empezar." icon="Activity" />}<div className="pagination"><span>{filtered.length ? page*12+1 : 0}–{Math.min(filtered.length,page*12+12)} de {filtered.length} registros</span><div><button className="icon-btn" disabled={!page} onClick={() => setPage(page-1)} aria-label="Página anterior"><I name="ChevronLeft" size={16} /></button><span>{page+1}</span><button className="icon-btn" disabled={(page+1)*12 >= filtered.length} onClick={() => setPage(page+1)} aria-label="Página siguiente"><I name="ChevronRight" size={16} /></button></div></div></section></>; }

export function Alerts({ alerts, refresh, toast, canEdit }) { const [tab,setTab] = useState('pending'); const [kind,setKind] = useState('all'); const pending = alerts.filter(a => !a.read); const list = alerts.filter(a => (tab === 'all' || (tab === 'pending' ? !a.read : a.read)) && (kind === 'all' || a.type === kind)); const mark = async id => {try {await api(id ? `/alerts/${id}/read` : '/alerts/read-all',{ method:id ? 'PUT' : 'POST' });await refresh();toast(id ? 'Alerta marcada como revisada.' : 'Todas las alertas fueron revisadas.');}catch(e){toast(e.message,'error');}};return <><PageHeading eyebrow="CENTRO DE NOTIFICACIONES" title="Nada pasa desapercibido" description="Detecta lo inesperado y actúa a tiempo.">{canEdit && <Button icon="CheckCheck" variant="secondary" disabled={!pending.length} onClick={() => mark()}>Marcar todas como leídas</Button>}</PageHeading><div className="mini-stats"><div><span className="stat-icon amber"><I name="Bell" /></span><span><small>Pendientes de revisión</small><strong>{pending.length}</strong></span></div><div><span className="stat-icon red"><I name="AlertTriangle" /></span><span><small>Alertas críticas pendientes</small><strong>{pending.filter(a => a.severity === 'critical').length}</strong></span></div><div><span className="stat-icon green"><I name="ShieldCheck" /></span><span><small>Alertas revisadas</small><strong>{alerts.filter(a => a.read).length}</strong></span></div></div><div className="panel alerts-panel"><div className="alerts-controls"><div className="tabs"><button className={tab === 'pending' ? 'active' : ''} onClick={() => setTab('pending')}>Pendientes <span>{pending.length}</span></button><button className={tab === 'read' ? 'active' : ''} onClick={() => setTab('read')}>Revisadas</button><button className={tab === 'all' ? 'active' : ''} onClick={() => setTab('all')}>Todas</button></div><select value={kind} onChange={e => setKind(e.target.value)} aria-label="Filtrar tipo de alerta"><option value="all">Todos los tipos</option><option value="low_stock">Stock bajo</option><option value="empty">Repisa vacía</option><option value="out_of_hours">Fuera de horario</option><option value="unknown_weight">Peso no reconocido</option></select></div>{list.map(a => <article className={`alert-row ${a.read ? 'read' : ''}`} key={a.id}><span className={`alert-type-icon ${a.severity}`}><I name={a.type === 'out_of_hours' ? 'Clock3' : a.type === 'unknown_weight' ? 'Scale' : 'AlertTriangle'} size={22} /></span><div className="alert-copy"><div><h3>{a.title}</h3><span className={`severity-pill ${a.severity}`}>{a.severity === 'critical' ? 'Crítica' : 'Atención'}</span>{a.simulated && <span className="category-pill">Simulada</span>}</div><p>{a.message}</p><small><I name="Boxes" size={13} />{a.shelfName || 'Sistema'}<span>·</span><I name="Clock3" size={13} />{date(a.createdAt)}</small></div>{a.read ? <span className="reviewed"><I name="CheckCheck" size={16} />Revisada</span> : canEdit && <button className="icon-btn" title="Marcar como revisada" aria-label={`Revisar ${a.title}`} onClick={() => mark(a.id)}><I name="Check" /></button>}</article>)}{!list.length && <Empty title="Todo está bajo control" description="No hay alertas en esta vista. Te avisaremos si algo necesita atención." icon="ShieldCheck" />}</div><div className="info-note"><I name="CircleHelp" size={19} /><div><strong>Alertas web activas</strong><p>El sistema detecta stock bajo, retiros fuera de horario y pesos no reconocidos. Los canales de correo, Telegram y WhatsApp requieren una integración adicional y no están conectados en esta versión.</p></div></div></>; }

export function Company({ settings, onSave, saving, navigate }) { const [form,setForm] = useState(settings); useEffect(() => {setForm(settings);},[settings]); const f = (key,value) => setForm({ ...form,[key]:value }); return <><PageHeading eyebrow="MINI-CMS CORPORATIVO" title="Una web que se siente tuya" description="Edita la identidad de tu empresa. Sin tocar una línea de código."><Button variant="secondary" icon="ExternalLink" onClick={() => window.open('/','_blank','noopener,noreferrer')}>Ver web pública</Button></PageHeading><form className="cms-layout" onSubmit={e => {e.preventDefault();onSave(form);}}><div><section className="panel form-panel"><div className="form-section-heading"><span className="stat-icon green"><I name="Building2" /></span><div><h2>Identidad de marca</h2><p>Los detalles que hacen única a tu empresa.</p></div></div><div className="form-grid"><Field label="Nombre de la empresa"><input required maxLength={80} value={form.companyName || ''} onChange={e => f('companyName',e.target.value)} /></Field><Field label="Color principal"><div className="color-input"><input type="color" value={form.primaryColor || '#0d6b56'} onChange={e => f('primaryColor',e.target.value)} /><input required pattern="#[0-9a-fA-F]{6}" value={form.primaryColor || ''} onChange={e => f('primaryColor',e.target.value)} /></div></Field><div className="span-two"><Field label="Logo (URL HTTPS)" hint="Si lo dejas vacío, se mostrará el símbolo de Stockia."><input type="url" placeholder="https://tuempresa.com/logo.png" value={form.logoUrl || ''} onChange={e => f('logoUrl',e.target.value)} /></Field></div><div className="span-two"><Field label="Título principal"><input required maxLength={160} value={form.headline || ''} onChange={e => f('headline',e.target.value)} /></Field></div><div className="span-two"><Field label="Descripción de portada"><textarea rows={3} maxLength={600} value={form.subtitle || ''} onChange={e => f('subtitle',e.target.value)} /></Field></div></div></section><section className="panel form-panel"><div className="form-section-heading"><span className="stat-icon blue"><I name="Globe" /></span><div><h2>Propósito y contacto</h2><p>Tu historia y cómo encontrarte.</p></div></div><div className="form-grid"><Field label="Misión"><textarea rows={4} maxLength={1200} value={form.mission || ''} onChange={e => f('mission',e.target.value)} /></Field><Field label="Visión"><textarea rows={4} maxLength={1200} value={form.vision || ''} onChange={e => f('vision',e.target.value)} /></Field><Field label="Correo de contacto"><input type="email" value={form.contactEmail || ''} onChange={e => f('contactEmail',e.target.value)} /></Field><Field label="Teléfono"><input value={form.contactPhone || ''} onChange={e => f('contactPhone',e.target.value)} maxLength={50} /></Field><div className="span-two"><Field label="Dirección"><input value={form.address || ''} onChange={e => f('address',e.target.value)} maxLength={200} /></Field></div></div></section><div className="save-bar"><span><I name="ShieldCheck" size={15} />Los cambios se guardan en la base de datos.</span><Button icon="Check" type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar y publicar cambios'}</Button></div></div><aside className="cms-preview"><div className="preview-caption"><I name="Eye" size={16} />Vista previa en vivo<span className="live-dot" /></div><div className="mini-site" style={{ '--primary':form.primaryColor }}><Brand settings={form} onClick={() => {}} /><span className="mini-site-tag">INVENTARIO INTELIGENTE</span><h2>{form.headline}</h2><p>{form.subtitle}</p><span className="mini-site-button" style={{ background:form.primaryColor }}>Conoce nuestro sistema <I name="ArrowRight" size={13} /></span><div className="mini-site-art"><I name="Boxes" size={65} /><span><I name="Check" size={13} />Stock bajo control</span></div></div><div className="preview-note"><I name="Zap" size={16} /><p>Los cambios se reflejan en la web pública al guardar. La vista previa es inmediata.</p></div></aside></form></>; }

export function Settings({ settings, onSave, saving, health }) { const [form,setForm] = useState(settings); useEffect(() => setForm(settings),[settings]); return <><PageHeading eyebrow="CONFIGURACIÓN DEL SISTEMA" title="A tu manera" description="Define los horarios y conoce el estado de tu conexión." /><div className="settings-layout"><form className="panel form-panel" onSubmit={e => {e.preventDefault();onSave({ workStart:form.workStart,workEnd:form.workEnd,timezone:form.timezone });}}><div className="form-section-heading"><span className="stat-icon green"><I name="Clock3" /></span><div><h2>Horario de operación</h2><p>Los retiros fuera de este horario generarán una alerta.</p></div></div><div className="form-grid"><Field label="Hora de apertura"><input type="time" required value={form.workStart || '08:00'} onChange={e => setForm({ ...form,workStart:e.target.value })} /></Field><Field label="Hora de cierre"><input type="time" required value={form.workEnd || '20:00'} onChange={e => setForm({ ...form,workEnd:e.target.value })} /></Field><div className="span-two"><Field label="Zona horaria"><select value={form.timezone || 'America/Lima'} onChange={e => setForm({ ...form,timezone:e.target.value })}>{['America/Lima','America/Bogota','America/Mexico_City','America/Santiago','America/Argentina/Buenos_Aires','Europe/Madrid','UTC'].map(z => <option key={z}>{z}</option>)}</select></Field></div></div><div className="info-note compact"><I name="CircleHelp" size={17} /><p>Se admiten horarios nocturnos. Las alertas utilizan la zona horaria indicada, no la hora del dispositivo.</p></div><Button icon="Check" type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar configuración'}</Button></form><div><section className="panel form-panel"><div className="form-section-heading"><span className="stat-icon blue"><I name="Radio" /></span><div><h2>Conexión y almacenamiento</h2><p>Infraestructura del inventario.</p></div></div><div className="connection-detail"><span>Servidor Node.js</span><Badge status={health?.status === 'ok' ? 'ok' : 'neutral'}>{health?.status === 'ok' ? 'Operativo' : 'No disponible'}</Badge></div><div className="connection-detail"><span>Base de datos</span><strong>{health?.database === 'turso' ? 'Turso · libSQL' : 'SQLite · libSQL local'}</strong></div><div className="connection-detail"><span>Origen de las lecturas</span><strong>{settings.demoMode ? 'Simulador de demostración' : 'API de sensores'}</strong></div><div className="info-note compact"><I name="Shield" size={18} /><p>Para conectar Turso, configura TURSO_DATABASE_URL y TURSO_AUTH_TOKEN en el servidor. La clave SENSOR_API_KEY protege la recepción de lecturas físicas. Ninguna clave se expone en el navegador.</p></div></section><section className="panel form-panel integration-note"><I name="Bell" size={22} /><h3>Canales de notificación</h3><p>Web en tiempo real activa. Correo, Telegram y WhatsApp quedan como integraciones opcionales pendientes; no se envían mensajes externos.</p></section></div></div></>; }

export function Team({ toast }) { const [users,setUsers] = useState([]); const [open,setOpen] = useState(false); const [saving,setSaving] = useState(false); const load = () => api('/users').then(d => setUsers(d.users)).catch(e => toast(e.message,'error')); useEffect(() => {load();},[]); const save = async e => {e.preventDefault();setSaving(true);const body = Object.fromEntries(new FormData(e.currentTarget));try {await api('/users',{ method:'POST',body });await load();setOpen(false);toast('Usuario creado correctamente.');}catch(e){toast(e.message,'error');}finally{setSaving(false);}};return <><PageHeading eyebrow="ACCESO Y SEGURIDAD" title="Tu equipo, conectado" description="Cada persona con los permisos que necesita."><Button icon="Plus" onClick={() => setOpen(true)}>Invitar usuario</Button></PageHeading><div className="role-grid">{[{ name:'Administrador',icon:'ShieldCheck',copy:'Gestiona toda la plataforma, la web corporativa y los usuarios.' },{ name:'Operador',icon:'SlidersHorizontal',copy:'Gestiona productos, repisas, calibración e inventario. Revisa alertas.' },{ name:'Observador',icon:'Eye',copy:'Consulta el monitor, el historial y las alertas sin modificar datos.' }].map(r => <div className="panel role-card" key={r.name}><span className="stat-icon green"><I name={r.icon} /></span><h3>{r.name}</h3><p>{r.copy}</p></div>)}</div><div className="panel table-wrap"><table><thead><tr><th>Usuario</th><th>Correo</th><th>Rol</th><th>Acceso</th></tr></thead><tbody>{users.map(u => <tr key={u.id}><td><div className="table-product"><span className="avatar">{u.name.split(' ').map(s => s[0]).join('').slice(0,2)}</span><strong>{u.name}</strong></div></td><td>{u.email}</td><td><span className="category-pill">{{ admin:'Administrador',operator:'Operador',viewer:'Observador' }[u.role]}</span></td><td><Badge status="ok">Habilitado</Badge></td></tr>)}</tbody></table></div>{open && <Modal title="Crear acceso de usuario" description="La persona podrá entrar con el correo y la contraseña indicados. No se envía una invitación por correo." onClose={() => setOpen(false)}><form onSubmit={save} className="modal-form"><Field label="Nombre completo"><input name="name" required maxLength={100} /></Field><Field label="Correo electrónico"><input name="email" type="email" required /></Field><Field label="Contraseña" hint="Mínimo 12 caracteres. Compártela por un canal seguro."><input name="password" type="password" required minLength={12} autoComplete="new-password" /></Field><Field label="Rol"><select name="role"><option value="viewer">Observador</option><option value="operator">Operador</option><option value="admin">Administrador</option></select></Field><div className="modal-actions"><Button variant="secondary" type="button" onClick={() => setOpen(false)}>Cancelar</Button><Button type="submit" icon="Plus" disabled={saving}>{saving ? 'Creando…' : 'Crear usuario'}</Button></div></form></Modal>}</>; }

export function ShelfModal({ shelf: s, products, onClose, refresh, toast, canEdit }) {
  const [editing, setEditing] = useState(!s.id);
  const [calibrating, setCalibrating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [form, setForm] = useState({
    name: s.name || '',
    sensorId: s.sensorId || '',
    location: s.location || '',
    productId: s.productId || products[0]?.id || '',
    minStock: s.minStock ?? 5,
    capacity: s.capacity ?? 40,
  });
  const perform = async (path, body, method = 'POST', msg = 'Cambios guardados.') => {
    setBusy(true);
    try {
      await api(path, { method, body });
      await refresh();
      toast(msg);
      onClose();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const calibrate = async e => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    await perform(
      `/shelves/${s.id}/calibrate`,
      { knownWeight: Number(formData.get('knownWeight')) },
      'POST',
      'Calibración registrada con la última lectura del sensor.',
    );
  };

  return (
    <Modal
      title={s.id ? s.name : 'Nueva repisa'}
      description={s.id ? `${s.sensorId} · ${s.location || 'Almacén principal'}` : 'Asocia un producto a un sensor para empezar a monitorear.'}
      onClose={onClose}
    >
      {editing ? (
        <form
          className="modal-form"
          onSubmit={e => {
            e.preventDefault();
            perform(
              s.id ? `/shelves/${s.id}` : '/shelves',
              { ...form, productId: String(form.productId), minStock: Number(form.minStock), capacity: Number(form.capacity) },
              s.id ? 'PUT' : 'POST',
            );
          }}
        >
          <div className="form-grid">
            <Field label="Nombre de repisa">
              <input required value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} maxLength={80} placeholder="Repisa A1" />
            </Field>
            <Field label="Identificador del sensor">
              <input required value={form.sensorId} onChange={e => setForm({ ...form, sensorId: e.target.value })} maxLength={80} placeholder="SENSOR-A1" />
            </Field>
            <div className="span-two">
              <Field label="Producto asignado">
                <select required value={form.productId} onChange={e => setForm({ ...form, productId: e.target.value })}>
                  {products.map(p => <option key={p.id} value={p.id}>{p.name} · {weight(p.unitWeight)}</option>)}
                </select>
              </Field>
            </div>
            <Field label="Stock mínimo (unidades)">
              <input type="number" min="0" max="100000" required value={form.minStock} onChange={e => setForm({ ...form, minStock: e.target.value })} />
            </Field>
            <Field label="Capacidad (unidades)">
              <input type="number" min="1" max="100000" required value={form.capacity} onChange={e => setForm({ ...form, capacity: e.target.value })} />
            </Field>
            <div className="span-two">
              <Field label="Ubicación">
                <input maxLength={150} value={form.location} onChange={e => setForm({ ...form, location: e.target.value })} placeholder="Almacén principal · Pasillo A" />
              </Field>
            </div>
          </div>
          <div className="info-note compact">
            <I name="CircleHelp" size={16} />
            <p>El peso unitario determina la cantidad calculada. Configura el peso real de una unidad y comprueba la tara antes de operar.</p>
          </div>
          <div className="modal-actions">
            <Button type="button" variant="secondary" onClick={() => s.id ? setEditing(false) : onClose()}>Cancelar</Button>
            <Button type="submit" disabled={busy || !products.length} icon="Check">{busy ? 'Guardando…' : 'Guardar repisa'}</Button>
          </div>
        </form>
      ) : (
        <div className="modal-form">
          <div className="shelf-detail-product">
            <span className="product-icon green"><I name="Package" size={29} /></span>
            <div><h3>{s.productName}</h3><p>{s.sku} · {weight(s.unitWeight)} por unidad</p></div>
            <Badge status={s.status} />
          </div>
          <div className="shelf-detail-stats">
            <div><small>Unidades calculadas</small><strong>{num(s.quantity)}</strong></div>
            <div><small>Peso actual</small><strong>{weight(s.weight)}</strong></div>
            <div><small>Stock mínimo</small><strong>{num(s.minStock)} <span>unid.</span></strong></div>
          </div>
          <div className="detail-line"><span>Última lectura</span><strong>{date(s.lastReading)}</strong></div>
          <div className="detail-line"><span>Capacidad máxima</span><strong>{s.capacity} unidades</strong></div>
          <div className="detail-line"><span>Tara registrada</span><strong>{weight(s.tare)}</strong></div>
          <div className="detail-line"><span>Factor de calibración</span><strong>{Number(s.calibration || 1).toFixed(4)}</strong></div>
          {s.status === 'anomaly' && (
            <div className="info-note compact">
              <I name="AlertTriangle" size={18} />
              <p>El peso no coincide con unidades completas. La cantidad conserva la última lectura confiable y requiere revisión.</p>
            </div>
          )}
          {canEdit && (
            <>
              <div className="shelf-detail-actions">
                <Button icon="Pencil" variant="secondary" onClick={() => setEditing(true)}>Editar repisa</Button>
                <Button icon="Scale" variant="secondary" onClick={() => setConfirm('tare')}>Tarar a cero</Button>
                <Button icon="SlidersHorizontal" variant="secondary" onClick={() => setCalibrating(!calibrating)}>Calibrar</Button>
              </div>
              {calibrating && (
                <form className="calibration-form" onSubmit={calibrate}>
                  <p>Vacía la repisa y usa “Tarar a cero”. Luego coloca el peso patrón y espera una lectura reciente. La calibración usará automáticamente la última lectura recibida del sensor.</p>
                  <div className="detail-line">
                    <span>Lectura actual del sensor</span>
                    <strong>{s.lastRawWeight == null ? 'Sin lectura' : weight(s.lastRawWeight)}</strong>
                  </div>
                  <Field label="Peso conocido colocado (g)" hint="Introduce el peso real de lo que colocaste sobre la repisa.">
                    <input type="number" name="knownWeight" min="1" max="1000000" step="0.01" required />
                  </Field>
                  <Button type="submit" disabled={busy || !s.online || s.lastRawWeight == null}>Aplicar calibración</Button>
                </form>
              )}
              <button className="danger-link" onClick={() => setConfirm('delete')}><I name="Trash2" size={14} />Eliminar repisa</button>
            </>
          )}
          {confirm && (
            <div className="inline-confirm">
              <strong>{confirm === 'tare' ? '¿Establecer el peso actual como cero?' : '¿Eliminar esta repisa?'}</strong>
              <p>{confirm === 'tare' ? 'Vacía la repisa antes de tarar. Esta acción cambia la referencia de peso y no se registra como un retiro.' : 'Se retirará del monitor. Sus movimientos históricos se conservarán.'}</p>
              <div>
                <Button variant="secondary" onClick={() => setConfirm('')}>Cancelar</Button>
                <Button
                  variant={confirm === 'delete' ? 'danger' : 'primary'}
                  disabled={busy}
                  onClick={() => perform(
                    `/shelves/${s.id}${confirm === 'tare' ? '/tare' : ''}`,
                    confirm === 'tare' ? {} : undefined,
                    confirm === 'tare' ? 'POST' : 'DELETE',
                    confirm === 'tare' ? 'Repisa tarada a cero.' : 'Repisa eliminada.',
                  )}
                >
                  Confirmar
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

export function SensorStatusModal({ shelves: initialShelves, demoMode, onClose }) {
  const [shelves, setShelves] = useState(initialShelves);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState(null);
  const load = useCallback(async (showSpinner = true) => {
    if (showSpinner) setRefreshing(true);
    try {
      const result = await api('/shelves');
      if (!Array.isArray(result.shelves)) throw new Error('La respuesta del servidor no contiene las repisas.');
      setShelves(result.shelves);
      setUpdatedAt(new Date());
      setError('');
    } catch (e) {
      setError(e.message || 'No se pudo consultar el estado de los sensores.');
    } finally {
      if (showSpinner) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
    const interval = window.setInterval(() => load(false), 10000);
    return () => window.clearInterval(interval);
  }, [load]);

  const onlineCount = shelves.filter(s => s.online).length;
  return (
    <Modal
      title="Estado de los ESP32"
      description="El servidor considera activo un sensor si recibió una lectura válida durante los últimos cinco minutos."
      onClose={onClose}
    >
      <div className="sensor-monitor-summary">
        <strong>{onlineCount} de {shelves.length} con lecturas recientes</strong>
        <Button icon="RefreshCw" variant="secondary" onClick={() => load()} disabled={refreshing}>
          {refreshing ? 'Actualizando…' : 'Actualizar'}
        </Button>
      </div>
      {demoMode && (
        <div className="info-note compact" role="note">
          <I name="Radio" size={17} />
          <p>Modo demostración: estos estados son simulados y no confirman conexión con un ESP32 físico.</p>
        </div>
      )}
      {error && <div className="sensor-monitor-error" role="alert"><I name="AlertTriangle" size={17} />{error}</div>}
      {shelves.length ? (
        <div className="sensor-monitor-list">
          {shelves.map(s => (
            <article className={`sensor-monitor-card ${s.online ? 'online' : 'offline'}`} key={s.id}>
              <div className="sensor-monitor-heading">
                <div>
                  <strong>{s.name || s.productName || 'Repisa sin nombre'}</strong>
                  <small>{s.productName || 'Sin producto asignado'}</small>
                </div>
                <span className={`sensor-monitor-badge ${s.online ? 'online' : 'offline'}`}>
                  <i />{demoMode ? (s.online ? 'Lectura reciente' : 'Sin lectura reciente') : (s.online ? 'Conectado' : 'Sin señal')}
                </span>
              </div>
              <div className="sensor-monitor-details">
                <span><b>Sensor:</b> {s.sensorId || 'No configurado'}</span>
                <span><b>Última lectura:</b> {readingAge(s.lastReading)}</span>
                <span><b>Stock:</b> {num(s.quantity)} unidades</span>
              </div>
              {!s.online && (
                <p className="sensor-monitor-hint">
                  {s.lastReading
                    ? 'No llegan lecturas nuevas. Revisa alimentación, Wi-Fi y los errores HTTP en el Monitor Serie.'
                    : 'Nunca se recibió una lectura. Revisa SENSOR_ID, URL, clave de API y calibración del firmware.'}
                </p>
              )}
            </article>
          ))}
        </div>
      ) : (
        <Empty title="No hay sensores configurados" description="Crea una repisa y asígnale el SENSOR_ID que usará el firmware del ESP32." icon="Wifi" />
      )}
      <p className="sensor-monitor-updated">
        {updatedAt ? `Consulta actualizada a las ${updatedAt.toLocaleTimeString('es-PE')}` : 'Consultando el servidor…'}
      </p>
    </Modal>
  );
}

function readingAge(value) {
  if (!value) return 'Nunca recibida';
  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) return 'Fecha no disponible';
  const seconds = Math.floor(Math.max(0, Date.now() - timestamp) / 1000);
  let age;
  if (seconds < 60) age = `hace ${seconds} s`;
  else if (seconds < 3600) age = `hace ${Math.floor(seconds / 60)} min`;
  else if (seconds < 86400) age = `hace ${Math.floor(seconds / 3600)} h`;
  else age = `hace ${Math.floor(seconds / 86400)} días`;
  return `${age} · ${new Date(timestamp).toLocaleString('es-PE')}`;
}

export function ProductModal({ product, onClose, refresh, toast }) {
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const save = async e => {
    e.preventDefault();
    const form = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    try {
      await api(product ? `/products/${product.id}` : '/products', {
        method: product ? 'PUT' : 'POST',
        body: { ...form, unitWeight: Number(form.unitWeight) },
      });
      await refresh();
      toast('Producto guardado.');
      onClose();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await api(`/products/${product.id}`, { method: 'DELETE' });
      await refresh();
      toast('Producto eliminado.');
      onClose();
    } catch (e) {
      toast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={product ? 'Editar producto' : 'Nuevo producto'}
      description="El peso por unidad permite calcular automáticamente tu stock."
      onClose={onClose}
    >
      <form className="modal-form" onSubmit={save}>
        <Field label="Nombre del producto">
          <input name="name" required maxLength={120} defaultValue={product?.name} placeholder="Atún en conserva 140 g" />
        </Field>
        <div className="form-grid">
          <Field label="SKU / Código">
            <input name="sku" required maxLength={60} defaultValue={product?.sku} placeholder="ATN-140" />
          </Field>
          <Field label="Categoría">
            <input name="category" list="categories" required maxLength={60} defaultValue={product?.category || 'Alimentos'} />
            <datalist id="categories"><option>Alimentos</option><option>Bebidas</option><option>Limpieza</option></datalist>
          </Field>
        </div>
        <Field
          label="Peso unitario en gramos"
          hint="Pesa una unidad completa, incluido el envase. El peso neto de la etiqueta puede ser distinto al peso que mide la balanza."
        >
          <input name="unitWeight" type="number" step="0.01" min="1" max="1000000" required defaultValue={product?.unitWeight} placeholder="140" />
        </Field>
        <Field label="Descripción">
          <textarea name="description" rows={2} maxLength={500} defaultValue={product?.description} />
        </Field>
        {product && (
          <button type="button" className="danger-link" onClick={() => setConfirm(!confirm)}>
            <I name="Trash2" size={14} />Eliminar producto
          </button>
        )}
        {confirm && (
          <div className="inline-confirm">
            <p>Solo se puede eliminar un producto que no esté asignado a una repisa.</p>
            <Button type="button" variant="danger" disabled={busy} onClick={remove}>Confirmar eliminación</Button>
          </div>
        )}
        <div className="modal-actions">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" icon="Check" disabled={busy}>{busy ? 'Guardando…' : 'Guardar producto'}</Button>
        </div>
      </form>
    </Modal>
  );
}

export function Simulator({ shelves, initial, onClose, refresh, toast, demoMode, canEdit }) { const [id,setId] = useState(String(initial?.id || shelves[0]?.id || '')); const s = shelves.find(s => String(s.id) === id); const [scenario,setScenario] = useState('normal'); const [raw,setRaw] = useState(initial?.weight ?? shelves[0]?.weight ?? 0); const [motion,setMotion] = useState(true); const [busy,setBusy] = useState(false); const change = (value,selected = s) => {setScenario(value);if(!selected)return; const effective = value === 'empty' ? 0 : value === 'low' ? Math.max(0,selected.minStock-1)*selected.unitWeight : value === 'unknown' ? selected.quantity*selected.unitWeight + selected.unitWeight*0.45 : value === 'outside-hours' ? Math.max(0,selected.quantity-2)*selected.unitWeight : selected.weight;setRaw(Math.round(effective/(selected.calibration || 1)+(selected.tare || 0)));}; const send = async e => {e.preventDefault();setBusy(true);try{await api(`/shelves/${id}/reading`,{ method:'POST',body:{ weight:Number(raw),motion,scenario } });await refresh();toast('Lectura simulada recibida. Inventario y alertas actualizados.');onClose();}catch(e){toast(e.message,'error');}finally{setBusy(false);}};return <Modal title="Simulador de sensores" description="Prueba el flujo completo sin conectar hardware." onClose={onClose}>{!demoMode ? <div className="modal-form"><Empty title="Las lecturas de prueba están deshabilitadas" description="En el entorno real, envía lecturas a la API autenticada de sensores. El simulador solo está disponible en demostración." icon="Shield" /></div> : !canEdit ? <div className="modal-form"><Empty title="Tu acceso es de solo lectura" description="Un administrador u operador puede registrar lecturas." icon="Eye" /></div> : <form className="modal-form" onSubmit={send}><div className="demo-strip modal-demo"><I name="Radio" size={16} /><span>Esta lectura y sus movimientos se etiquetarán como simulados.</span></div><Field label="Repisa / Sensor"><select value={id} onChange={e => {setId(e.target.value);change(scenario,shelves.find(s => String(s.id) === e.target.value));}}>{shelves.map(s => <option key={s.id} value={s.id}>{s.name} · {s.productName}</option>)}</select></Field><Field label="Escenario de prueba"><select value={scenario} onChange={e => change(e.target.value)}><option value="normal">Lectura de peso normal</option><option value="low">Stock por debajo del mínimo</option><option value="empty">Repisa vacía</option><option value="unknown">Peso no reconocido / Objeto ajeno</option><option value="outside-hours">Retiro fuera de horario (simulado)</option></select></Field><Field label="Peso bruto del sensor (gramos)" hint={s ? `Peso unitario: ${weight(s.unitWeight)} · Stock actual: ${s.quantity} unidades · Tara: ${weight(s.tare)}` : ''}><input type="number" value={raw} onChange={e => setRaw(e.target.value)} step="0.01" min="0" max="1000000" required /></Field><label className="checkbox-row"><input type="checkbox" checked={motion} onChange={e => setMotion(e.target.checked)} /><span>Sensor de movimiento activado</span><I name="Activity" size={16} /></label><div className="info-note compact"><I name="Zap" size={17} /><p>Una variación de peso válida genera un ingreso o retiro. Un peso ajeno genera una alerta y conserva la última cantidad confiable.</p></div><div className="modal-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button><Button type="submit" icon="Radio" disabled={busy || !s}>{busy ? 'Enviando…' : 'Enviar lectura simulada'}</Button></div></form>}</Modal>; }
