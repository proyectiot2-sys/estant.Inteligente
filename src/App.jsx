import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api, Brand, Button, Empty, Field, I } from './ui.jsx';
import Dashboard from './Dashboard.jsx';
import AI from './AI.jsx';
import {
  Alerts, Company, Inventory, Movements, ProductModal, SensorStatusModal, Settings, ShelfModal, Team,
} from './Manage.jsx';

const ROLE_LABELS = { admin: 'Administrador', operator: 'Operador', viewer: 'Observador' };
const APP_URL = import.meta.env.DEV ? 'http://localhost:5174/app/' : '/app/';

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'admin@stockia.local', password: 'DemoAdmin2026!' },
  { label: 'Operador', email: 'operator@stockia.local', password: 'DemoOperator2026!' },
  { label: 'Observador', email: 'viewer@stockia.local', password: 'DemoViewer2026!' },
];

export default function App() {
  const [path, setPath] = useState(() => window.location.pathname || '/');
  const [settings, setSettings] = useState({
    companyName: 'Stockia',
    headline: 'Tu inventario, bajo control.',
    subtitle: 'Monitorea tus repisas y conoce cada movimiento en tiempo real.',
    mission: 'Simplificar el control del inventario con tecnología confiable.',
    vision: 'Impulsar negocios organizados, eficientes y conectados.',
    primaryColor: '#0d6b56',
    logoUrl: '',
    contactEmail: 'hola@stockia.com',
    contactPhone: '+51 987 654 321',
    address: 'Lima, Perú',
    workStart: '08:00',
    workEnd: '20:00',
    timezone: 'America/Lima',
    demoMode: false,
  });
  const [user, setUser] = useState(undefined);
  const [demoAvailable, setDemoAvailable] = useState(false);
  const [health, setHealth] = useState(null);
  const [dashboard, setDashboard] = useState({});
  const [products, setProducts] = useState([]);
  const [movements, setMovements] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [messages, setMessages] = useState([]);
  const [savingSettings, setSavingSettings] = useState(false);
  const [selectedShelf, setSelectedShelf] = useState(undefined);
  const [editingProduct, setEditingProduct] = useState(undefined);
  const [sensorStatusOpen, setSensorStatusOpen] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [toasts, setToasts] = useState([]);

  const toast = useCallback((message, kind = 'ok') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts(prev => [...prev, { id, message, kind }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4200);
  }, []);

  const navigate = useCallback(to => {
    if (to === window.location.pathname) return;
    window.history.pushState({}, '', to);
    setPath(to);
    setMobileMenu(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname || '/');
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const color = /^#[0-9a-fA-F]{6}$/.test(settings.primaryColor || '') ? settings.primaryColor : '#0d6b56';
    document.documentElement.style.setProperty('--primary', color);
    document.title = `${settings.companyName || 'Stockia'} — ${settings.headline || 'Inventario inteligente'}`;
  }, [settings.primaryColor, settings.companyName, settings.headline]);

  const loadPublic = useCallback(async () => {
    try {
      const [pub, auth] = await Promise.all([api('/public'), api('/auth/me')]);
      if (pub.settings) setSettings(pub.settings);
      setUser(auth.user || null);
      setDemoAvailable(Boolean(auth.demoAvailable));
    } catch {
      setUser(null);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [dash, prods, movs, alts, msgs, sets, hlth] = await Promise.all([
        api('/dashboard'),
        api('/products'),
        api('/movements'),
        api('/alerts'),
        api('/supplier-messages'),
        api('/settings'),
        api('/health'),
      ]);
      setDashboard(dash);
      setProducts(prods.products || []);
      setMovements(movs.movements || []);
      setAlerts(alts.alerts || []);
      setMessages(msgs.messages || []);
      if (sets.settings) setSettings(sets.settings);
      setHealth(hlth);
    } catch (err) {
      if (err.message?.includes('Inicia sesión')) setUser(null);
    }
  }, []);

  useEffect(() => { loadPublic(); }, [loadPublic]);

  useEffect(() => {
    if (!user) return undefined;
    refreshAll();
    const events = new EventSource('/api/events');
    events.onmessage = ev => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'settings') {
          api('/settings').then(d => d.settings && setSettings(d.settings)).catch(() => {});
        } else if (msg.type === 'inventory' || msg.type === 'alerts') {
          refreshAll();
        }
      } catch { /* Ignore malformed keepalive frames. */ }
    };
    return () => events.close();
  }, [user, refreshAll]);

  const handleSaveSettings = async payload => {
    setSavingSettings(true);
    try {
      const res = await api('/settings', { method: 'PUT', body: payload });
      if (res.settings) setSettings(res.settings);
      toast('Cambios guardados y publicados.');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveCompanySettings = payload => handleSaveSettings({
    companyName: payload.companyName,
    headline: payload.headline,
    subtitle: payload.subtitle,
    mission: payload.mission,
    vision: payload.vision,
    primaryColor: payload.primaryColor,
    logoUrl: payload.logoUrl,
    contactEmail: payload.contactEmail,
    contactPhone: payload.contactPhone,
    address: payload.address,
  });

  const handleLogout = async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch { /* Ignore logout errors. */ }
    setUser(null);
    navigate('/');
  };

  const canEdit = Boolean(user && ['admin', 'operator'].includes(user.role));
  const isAdmin = Boolean(user && user.role === 'admin');
  const unreadAlerts = useMemo(() => alerts.filter(a => !a.read).length, [alerts]);
  const isAdminRoute = path.startsWith('/admin');
  const isLoginRoute = path === '/login' || (isAdminRoute && user === null);

  if (user === undefined) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner" />
        <p>Cargando {settings.companyName || 'Stockia'}…</p>
      </div>
    );
  }

  return (
    <>
      {isLoginRoute ? (
        <LoginView
          settings={settings}
          demoAvailable={demoAvailable}
          onSuccess={loggedUser => {
            setUser(loggedUser);
            navigate(isAdminRoute ? path : '/admin');
            toast(`Bienvenido, ${loggedUser.name}.`);
          }}
          onHome={() => navigate('/')}
          toast={toast}
        />
      ) : isAdminRoute ? (
        <div className="app-shell">
          <aside className={`sidebar ${mobileMenu ? 'open' : ''}`}>
            <div className="sidebar-head">
              <Brand settings={settings} onClick={() => navigate('/')} />
              <button className="icon-btn mobile-only" onClick={() => setMobileMenu(false)} aria-label="Cerrar menú">
                <I name="X" size={18} />
              </button>
            </div>

            <nav className="sidebar-nav" aria-label="Navegación principal">
              <NavItem active={path === '/admin'} icon="LayoutDashboard" label="Resumen" onClick={() => navigate('/admin')} />
              <NavItem active={path === '/admin/inventario'} icon="Boxes" label="Inventario" onClick={() => navigate('/admin/inventario')} />
              <NavItem active={path === '/admin/movimientos'} icon="Activity" label="Movimientos" onClick={() => navigate('/admin/movimientos')} />
              <NavItem active={path === '/admin/alertas'} icon="Bell" label="Alertas" badge={unreadAlerts} onClick={() => navigate('/admin/alertas')} />
              <NavItem active={path === '/admin/ia'} icon="Sparkles" label="Asistente IA" onClick={() => navigate('/admin/ia')} />
              {isAdmin && (
                <>
                  <div className="nav-divider">Administración</div>
                  <NavItem active={path === '/admin/empresa'} icon="Globe" label="Web corporativa" onClick={() => navigate('/admin/empresa')} />
                  <NavItem active={path === '/admin/configuracion'} icon="Settings2" label="Configuración" onClick={() => navigate('/admin/configuracion')} />
                  <NavItem active={path === '/admin/equipo'} icon="Users" label="Equipo" onClick={() => navigate('/admin/equipo')} />
                </>
              )}
            </nav>

            <div className="sidebar-foot">
              <button className="nav-link subtle" onClick={() => window.open(APP_URL, '_blank', 'noopener,noreferrer')}>
                <I name="Smartphone" size={16} />
                <span>App de alertas de stock</span>
              </button>
              <button className="nav-link subtle" onClick={() => navigate('/')}>
                <I name="ExternalLink" size={16} />
                <span>Ver web pública</span>
              </button>
              <div className="user-box">
                <span className="avatar">{user.name.split(' ').map(s => s[0]).join('').slice(0, 2)}</span>
                <div className="user-meta">
                  <strong>{user.name}</strong>
                  <small>{ROLE_LABELS[user.role] || user.role}</small>
                </div>
                <button className="icon-btn" onClick={handleLogout} title="Cerrar sesión" aria-label="Cerrar sesión">
                  <I name="LogOut" size={16} />
                </button>
              </div>
            </div>
          </aside>

          {mobileMenu && <div className="sidebar-backdrop" onClick={() => setMobileMenu(false)} />}

          <div className="workspace-main">
            <header className="topbar">
              <button className="icon-btn mobile-only" onClick={() => setMobileMenu(true)} aria-label="Abrir menú">
                <I name="Menu" size={20} />
              </button>
              <div className="topbar-status">
                <span className="live-dot" />
                <span>{health?.database === 'turso' ? 'Turso DB conectada' : 'SQLite local activo'}</span>
              </div>
              <div className="topbar-actions">
                <Button variant="soft" icon="Wifi" onClick={() => setSensorStatusOpen(true)}>
                  Estado ESP32
                </Button>
                <button className="icon-btn alert-bell" onClick={() => navigate('/admin/alertas')} aria-label="Ver alertas">
                  <I name="Bell" size={18} />
                  {unreadAlerts > 0 && <span>{unreadAlerts}</span>}
                </button>
              </div>
            </header>

            <main className="page-content">
              {path === '/admin' && (
                <Dashboard
                  data={dashboard}
                  settings={settings}
                  navigate={navigate}
                  onShelf={setSelectedShelf}
                  onSensorStatus={() => setSensorStatusOpen(true)}
                />
              )}
              {path === '/admin/inventario' && (
                <Inventory
                  shelves={dashboard.shelves || []}
                  products={products}
                  onShelf={setSelectedShelf}
                  onEditProduct={p => setEditingProduct(p)}
                  onAddShelf={() => setSelectedShelf({})}
                  canEdit={canEdit}
                />
              )}
              {path === '/admin/movimientos' && <Movements movements={movements} />}
              {path === '/admin/alertas' && (
                <Alerts alerts={alerts} refresh={refreshAll} toast={toast} canEdit={canEdit} />
              )}
              {path === '/admin/ia' && (
                <AI
                  shelves={dashboard.shelves || []}
                  products={products}
                  alerts={alerts}
                  messages={messages}
                  settings={settings}
                  toast={toast}
                />
              )}
              {path === '/admin/empresa' && (
                isAdmin ? (
                  <Company settings={settings} onSave={handleSaveCompanySettings} saving={savingSettings} navigate={navigate} />
                ) : (
                  <Empty title="Acceso restringido" description="Solo los administradores pueden editar la web corporativa." icon="Shield" />
                )
              )}
              {path === '/admin/configuracion' && (
                isAdmin ? (
                  <Settings settings={settings} onSave={handleSaveSettings} saving={savingSettings} health={health} />
                ) : (
                  <Empty title="Acceso restringido" description="Solo los administradores pueden cambiar la configuración." icon="Shield" />
                )
              )}
              {path === '/admin/equipo' && (
                isAdmin ? (
                  <Team toast={toast} />
                ) : (
                  <Empty title="Acceso restringido" description="Solo los administradores pueden gestionar usuarios." icon="Shield" />
                )
              )}
            </main>
          </div>
        </div>
      ) : (
        <PublicSite settings={settings} user={user} onNavigate={navigate} />
      )}

      {selectedShelf !== undefined && (
        <ShelfModal
          shelf={selectedShelf}
          products={products}
          onClose={() => setSelectedShelf(undefined)}
          refresh={refreshAll}
          toast={toast}
          canEdit={canEdit}
        />
      )}
      {editingProduct !== undefined && (
        <ProductModal
          product={editingProduct}
          onClose={() => setEditingProduct(undefined)}
          refresh={refreshAll}
          toast={toast}
        />
      )}
      {sensorStatusOpen && (
        <SensorStatusModal
          shelves={dashboard.shelves || []}
          demoMode={settings.demoMode}
          onClose={() => setSensorStatusOpen(false)}
        />
      )}

      <div className="toast-stack" aria-live="polite">
        {toasts.map(t => (
          <div key={t.id} className={`toast toast-${t.kind}`}>
            <I name={t.kind === 'error' ? 'AlertTriangle' : 'CheckCheck'} size={16} />
            <span>{t.message}</span>
          </div>
        ))}
      </div>
    </>
  );
}

function NavItem({ active, icon, label, badge, onClick }) {
  return (
    <button className={`nav-link ${active ? 'active' : ''}`} onClick={onClick}>
      <I name={icon} size={18} />
      <span>{label}</span>
      {badge > 0 && <span className="nav-badge">{badge}</span>}
    </button>
  );
}

function PublicSite({ settings, user, onNavigate }) {
  return (
    <div className="public-page">
      <header className="public-header">
        <div className="public-container public-nav">
          <Brand settings={settings} onClick={() => onNavigate('/')} />
          <nav className="public-links">
            <a href="#proposito">Misión y Visión</a>
            <a href="#capacidades">Plataforma</a>
            <a href="#contacto">Contacto</a>
          </nav>
          <div className="public-cta">
            <Button
              icon={user ? 'LayoutDashboard' : 'LogIn'}
              onClick={() => onNavigate(user ? '/admin' : '/login')}
            >
              {user ? 'Ir al panel' : 'Iniciar sesión'}
            </Button>
          </div>
        </div>
      </header>

      <main>
        <section className="hero-section">
          <div className="public-container hero-grid">
            <div className="hero-copy">
              <span className="hero-pill">
                <I name="Sparkles" size={14} />
                CMS + INVENTARIO + ALERTAS EN VIVO
              </span>
              <h1>{settings.headline || 'Tu inventario, bajo control.'}</h1>
              <p>{settings.subtitle || 'Monitorea tus repisas y conoce cada movimiento en tiempo real.'}</p>
              <div className="hero-actions">
                <Button
                  icon="ArrowRight"
                  onClick={() => onNavigate(user ? '/admin' : '/login')}
                >
                  {user ? 'Abrir panel administrativo' : 'Acceder al panel'}
                </Button>
                <a className="btn btn-secondary" href="#proposito">
                  Conocer más
                </a>
              </div>
              <div className="hero-trust">
                <span><I name="ShieldCheck" size={15} /> Datos en Turso / SQLite</span>
                <span><I name="Bell" size={15} /> Alertas en tiempo real</span>
                <span><I name="Globe" size={15} /> Web editable sin código</span>
              </div>
            </div>

            <div className="hero-card">
              <div className="hero-card-head">
                <span className="live-dot" />
                <strong>{settings.companyName || 'Stockia'} · Monitor activo</strong>
              </div>
              <div className="hero-metrics">
                <div>
                  <small>Identidad corporativa</small>
                  <strong>Editable en vivo</strong>
                </div>
                <div>
                  <small>Control de repisas</small>
                  <strong>Stock y trazabilidad</strong>
                </div>
                <div>
                  <small>Alertas inteligentes</small>
                  <strong>Stock bajo y anomalías</strong>
                </div>
                <div>
                  <small>Base de datos</small>
                  <strong>Turso libSQL / SQLite</strong>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="proposito" className="public-section">
          <div className="public-container">
            <div className="section-center">
              <span className="eyebrow">NUESTRA IDENTIDAD</span>
              <h2>Propósito y dirección de {settings.companyName || 'Stockia'}</h2>
            </div>
            <div className="purpose-grid">
              <article className="panel purpose-card">
                <span className="stat-icon green"><I name="TrendingUp" size={20} /></span>
                <h3>Misión</h3>
                <p>{settings.mission || 'Simplificar el control del inventario con tecnología confiable.'}</p>
              </article>
              <article className="panel purpose-card">
                <span className="stat-icon blue"><I name="Globe" size={20} /></span>
                <h3>Visión</h3>
                <p>{settings.vision || 'Impulsar negocios organizados, eficientes y conectados.'}</p>
              </article>
            </div>
          </div>
        </section>

        <section id="capacidades" className="public-section muted-bg">
          <div className="public-container">
            <div className="section-center">
              <span className="eyebrow">SOLO WEB · SIN HARDWARE COMPLEJO</span>
              <h2>Todo lo que necesitas en una sola plataforma</h2>
            </div>
            <div className="features-grid">
              <div className="panel feature-card">
                <span className="stat-icon green"><I name="Building2" size={20} /></span>
                <h3>Mini-CMS en vivo</h3>
                <p>Personaliza nombre, título, logo, misión, visión, color principal y contacto desde el panel admin sin tocar código.</p>
              </div>
              <div className="panel feature-card">
                <span className="stat-icon amber"><I name="Boxes" size={20} /></span>
                <h3>Inventario y movimientos</h3>
                <p>Administra productos, repisas, capacidad y stock mínimo con historial automático y exportación CSV.</p>
              </div>
              <div className="panel feature-card">
                <span className="stat-icon purple"><I name="Bell" size={20} /></span>
                <h3>Centro de alertas</h3>
                <p>Recibe notificaciones web en tiempo real ante stock bajo, repisas vacías, pesos irregulares o actividad fuera de horario.</p>
              </div>
            </div>
          </div>
        </section>

        <section id="contacto" className="public-section">
          <div className="public-container contact-card panel">
            <div>
              <span className="eyebrow">CONTACTO DIRECTO</span>
              <h2>Conversemos sobre tu operación</h2>
              <p>Información actualizada directamente desde el panel administrativo.</p>
            </div>
            <div className="contact-items">
              {settings.contactEmail && (
                <div><I name="Mail" size={18} /><span>{settings.contactEmail}</span></div>
              )}
              {settings.contactPhone && (
                <div><I name="Radio" size={18} /><span>{settings.contactPhone}</span></div>
              )}
              {settings.address && (
                <div><I name="MapPin" size={18} /><span>{settings.address}</span></div>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="public-footer">
        <div className="public-container footer-row">
          <Brand settings={settings} onClick={() => onNavigate('/')} />
          <small>© {new Date().getFullYear()} {settings.companyName || 'Stockia'}. Todos los derechos reservados.</small>
        </div>
      </footer>
    </div>
  );
}

function LoginView({ settings, demoAvailable, onSuccess, onHome, toast }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await api('/auth/login', { method: 'POST', body: { email, password } });
      onSuccess(res.user);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-card panel">
        <div className="login-head">
          <Brand settings={settings} onClick={onHome} />
          <h1>Inicia sesión</h1>
          <p>Accede al panel de administración de {settings.companyName || 'Stockia'}.</p>
        </div>

        <form className="modal-form" onSubmit={submit}>
          <Field label="Correo electrónico">
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="admin@empresa.com"
            />
          </Field>
          <Field label="Contraseña">
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••••••"
            />
          </Field>
          <Button type="submit" icon="LogIn" disabled={busy}>
            {busy ? 'Ingresando…' : 'Entrar al panel'}
          </Button>
        </form>

        {demoAvailable && (
          <div className="demo-accounts">
            <small>Cuentas de demostración disponibles:</small>
            <div className="demo-pills">
              {DEMO_ACCOUNTS.map(acc => (
                <button
                  key={acc.email}
                  type="button"
                  className="demo-pill"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.password);
                  }}
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <button type="button" className="text-link back-link" onClick={onHome}>
          <I name="ArrowLeft" size={15} />
          Volver a la web pública
        </button>
      </div>
    </div>
  );
}
