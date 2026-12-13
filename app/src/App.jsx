import React, {
  useCallback, useEffect, useMemo, useRef, useState,
} from 'react';
import {
  BellRing, Boxes, History, LayoutDashboard, LogOut, Sparkles, Truck, Wifi, WifiOff,
} from 'lucide-react';
import { api } from './api.js';
import { Brand, ErrorState, IconButton, LoadingScreen, ToastStack } from './components/ui.jsx';
import ProviderPrompt from './components/ProviderPrompt.jsx';
import ActivityView from './views/ActivityView.jsx';
import AIView from './views/AIView.jsx';
import HomeView from './views/HomeView.jsx';
import LoginView from './views/LoginView.jsx';
import ProvidersView from './views/ProvidersView.jsx';
import StockView from './views/StockView.jsx';
import { attentionCount } from './utils.js';

const NAV = [
  { id: 'inicio', label: 'Inicio', icon: LayoutDashboard },
  { id: 'stock', label: 'Stock', icon: Boxes },
  { id: 'proveedores', label: 'Proveedores', icon: Truck },
  { id: 'actividad', label: 'Actividad', icon: History },
  { id: 'ia', label: 'IA', icon: Sparkles },
];

const INITIAL_SETTINGS = { companyName: 'Stockia', primaryColor: '#0d6b56', demoMode: false };

function notificationPermission() {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

export default function App() {
  const [user, setUser] = useState(undefined);
  const [demoAvailable, setDemoAvailable] = useState(false);
  const [settings, setSettings] = useState(INITIAL_SETTINGS);
  const [shelves, setShelves] = useState([]);
  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [tab, setTab] = useState('inicio');
  const [promptShelf, setPromptShelf] = useState(null);
  const [toasts, setToasts] = useState([]);
  const [live, setLive] = useState(false);
  const [permission, setPermission] = useState(notificationPermission);
  const previousStatuses = useRef(null);
  const toastCounter = useRef(0);

  const notify = useCallback((message, kind = 'ok') => {
    toastCounter.current += 1;
    const id = `toast-${toastCounter.current}`;
    setToasts(current => [...current, { id, message, kind }]);
    window.setTimeout(() => {
      setToasts(current => current.filter(toast => toast.id !== id));
    }, 4200);
  }, []);

  const refresh = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setRefreshing(true);
    try {
      const [dashboard, productData, supplierData, alertData, messageData, settingData] = await Promise.all([
        api('/dashboard'),
        api('/products'),
        api('/suppliers'),
        api('/alerts'),
        api('/supplier-messages'),
        api('/settings'),
      ]);
      setShelves(dashboard.shelves || []);
      setProducts(productData.products || []);
      setSuppliers(supplierData.suppliers || []);
      setAlerts(alertData.alerts || []);
      setMessages(messageData.messages || []);
      if (settingData.settings) setSettings(settingData.settings);
      setLoadError('');
    } catch (err) {
      if (err.status === 401) {
        setUser(null);
        return;
      }
      if (!silent) setLoadError(err.message);
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [publicData, auth] = await Promise.all([api('/public'), api('/auth/me')]);
        if (cancelled) return;
        if (publicData.settings) setSettings(publicData.settings);
        setDemoAvailable(Boolean(auth.demoAvailable));
        setUser(auth.user || null);
      } catch {
        if (!cancelled) setUser(null);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (settings.primaryColor && /^#[0-9a-f]{6}$/i.test(settings.primaryColor)) {
      document.documentElement.style.setProperty('--primary', settings.primaryColor);
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', settings.primaryColor);
    }
    document.title = `${settings.companyName || 'Stockia'} App — Alertas de stock`;
  }, [settings.primaryColor, settings.companyName]);

  useEffect(() => {
    if (!user) return undefined;
    setLoading(true);
    refresh();
    return undefined;
  }, [user, refresh]);

  useEffect(() => {
    if (!user) return undefined;
    const events = new EventSource('/api/events');
    let timer;
    const scheduleReload = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => refresh({ silent: true }), 300);
    };
    events.onopen = () => setLive(true);
    events.onerror = () => setLive(false);
    events.onmessage = event => {
      try {
        const payload = JSON.parse(event.data);
        if (['inventory', 'alerts', 'suppliers', 'messages', 'settings'].includes(payload.type)) {
          scheduleReload();
        }
      } catch { /* Ignore keepalive frames with unknown format. */ }
    };
    return () => {
      window.clearTimeout(timer);
      events.close();
    };
  }, [user, refresh]);

  useEffect(() => {
    if (permission !== 'granted' || !shelves.length) return;
    const current = new Map(shelves.map(shelf => [shelf.id, shelf]));
    const previous = previousStatuses.current;
    if (previous) {
      for (const shelf of current.values()) {
        const old = previous.get(shelf.id);
        if (!old) continue;
        const becameCritical = old.status === 'ok' && shelf.status !== 'ok';
        const justEmptied = old.status !== 'empty' && shelf.status === 'empty';
        if (!becameCritical && !justEmptied) continue;
        const notification = new Notification(
          shelf.status === 'empty' ? `Se agotó ${shelf.productName}` : `Stock bajo: ${shelf.productName}`,
          {
            body: `${shelf.name}: ${shelf.quantity} unidades (mínimo ${shelf.minStock}).`,
            icon: '/app/icon.svg',
            tag: `stock-${shelf.id}`,
          },
        );
        notification.onclick = () => {
          window.focus();
          setTab('inicio');
          notification.close();
        };
      }
    }
    previousStatuses.current = current;
  }, [shelves, permission]);

  const enableNotifications = async () => {
    if (typeof Notification === 'undefined') {
      notify('Este navegador no admite notificaciones.', 'error');
      return;
    }
    const result = await Notification.requestPermission();
    setPermission(result);
    if (result === 'granted') {
      new Notification('Avisos de stock activados', {
        body: 'Te avisaremos cuando un producto baje del mínimo.',
        icon: '/app/icon.svg',
      });
      notify('Notificaciones activadas en este dispositivo.');
    } else {
      notify('No se activaron las notificaciones.', 'error');
    }
  };

  const logout = async () => {
    try {
      await api('/auth/logout', { method: 'POST' });
    } catch { /* The local session is cleared even if the request fails. */ }
    setUser(null);
    setTab('inicio');
  };

  const goProviders = shelf => {
    setTab('proveedores');
    if (shelf) notify(`Asigna un proveedor a ${shelf.productName}.`);
  };

  const pendingAlerts = useMemo(() => alerts.filter(alert => !alert.read).length, [alerts]);
  const criticalShelves = useMemo(() => attentionCount(shelves), [shelves]);
  const initials = useMemo(() => user?.name?.split(' ').map(part => part[0]).join('').slice(0, 2).toUpperCase() || '', [user]);

  if (user === undefined) return <LoadingScreen message="Conectando con tu inventario…" />;

  if (user === null) {
    return (
      <LoginView
        settings={settings}
        demoAvailable={demoAvailable}
        onSuccess={loggedUser => {
          setUser(loggedUser);
          setTab('inicio');
          notify(`Bienvenido, ${loggedUser.name}.`);
        }}
      />
    );
  }

  const badgeFor = id => (id === 'inicio' ? criticalShelves : id === 'actividad' ? pendingAlerts : 0);

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <Brand settings={settings} onClick={() => setTab('inicio')} />
          <nav className="desktop-nav" aria-label="Navegación principal">
            {NAV.map(item => {
              const Icon = item.icon;
              const badge = badgeFor(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  className={tab === item.id ? 'active' : ''}
                  onClick={() => setTab(item.id)}
                >
                  <Icon size={17} />{item.label}
                  {badge > 0 && <span>{badge}</span>}
                </button>
              );
            })}
          </nav>
          <div className="header-actions">
            <span className={`live-pill ${live ? 'connected' : ''}`} title={live ? 'Conexión en tiempo real activa' : 'Reconectando…'}>
              {live ? <Wifi size={14} /> : <WifiOff size={14} />}
              <span>{live ? 'En vivo' : 'Reconectando'}</span>
            </span>
            <IconButton
              label={permission === 'granted' ? 'Notificaciones activas' : 'Activar notificaciones'}
              className={permission === 'granted' ? 'notification-active' : ''}
              onClick={enableNotifications}
            >
              <BellRing size={18} />
            </IconButton>
            <span className="header-avatar" title={user.name}>{initials}</span>
            <IconButton label="Cerrar sesión" onClick={logout}><LogOut size={18} /></IconButton>
          </div>
        </div>
      </header>

      <main className="app-main">
        {loadError && !shelves.length ? (
          <ErrorState message={loadError} onRetry={() => refresh()} />
        ) : loading && !shelves.length ? (
          <LoadingScreen message="Cargando stock y proveedores…" />
        ) : (
          <>
            {tab === 'inicio' && (
              <HomeView
                user={user}
                shelves={shelves}
                messages={messages}
                notificationPermission={permission}
                onEnableNotifications={enableNotifications}
                onNotify={setPromptShelf}
                onAssignProvider={goProviders}
                onGoStock={() => setTab('stock')}
                onRefresh={() => refresh()}
                refreshing={refreshing}
              />
            )}
            {tab === 'stock' && (
              <StockView
                shelves={shelves}
                messages={messages}
                onNotify={setPromptShelf}
                onAssignProvider={goProviders}
                onRefresh={() => refresh()}
                refreshing={refreshing}
              />
            )}
            {tab === 'proveedores' && (
              <ProvidersView
                suppliers={suppliers}
                products={products}
                shelves={shelves}
                onRefresh={() => refresh({ silent: true })}
                notify={notify}
              />
            )}
            {tab === 'actividad' && (
              <ActivityView
                alerts={alerts}
                messages={messages}
                onRefresh={() => refresh({ silent: true })}
                notify={notify}
              />
            )}
            {tab === 'ia' && (
              <AIView
                shelves={shelves}
                products={products}
                alerts={alerts}
                messages={messages}
                settings={settings}
              />
            )}
          </>
        )}
      </main>

      <nav className="bottom-nav" aria-label="Navegación de la app">
        {NAV.map(item => {
          const Icon = item.icon;
          const badge = badgeFor(item.id);
          return (
            <button
              key={item.id}
              type="button"
              className={tab === item.id ? 'active' : ''}
              onClick={() => setTab(item.id)}
            >
              <span className="bottom-nav-icon">
                <Icon size={21} />
                {badge > 0 && <i>{badge > 99 ? '99+' : badge}</i>}
              </span>
              {item.label}
            </button>
          );
        })}
      </nav>

      {promptShelf && (
        <ProviderPrompt
          shelf={promptShelf}
          settings={settings}
          onClose={() => setPromptShelf(null)}
          onSent={() => refresh({ silent: true })}
          notify={notify}
        />
      )}

      <ToastStack toasts={toasts} />
    </div>
  );
}
