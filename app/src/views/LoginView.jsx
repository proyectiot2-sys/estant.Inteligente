import React, { useState } from 'react';
import {
  AlertTriangle, ArrowLeft, BellRing, Boxes, CheckCircle2, LogIn, Send, ShieldCheck,
} from 'lucide-react';
import { api } from '../api.js';
import { Brand, Button, Field } from '../components/ui.jsx';

const DEMO_ACCOUNTS = [
  { label: 'Admin', email: 'admin@stockia.local', password: 'DemoAdmin2026!' },
  { label: 'Operador', email: 'operator@stockia.local', password: 'DemoOperator2026!' },
  { label: 'Observador', email: 'viewer@stockia.local', password: 'DemoViewer2026!' },
];

export default function LoginView({ settings, demoAvailable, onSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const webHome = import.meta.env.DEV ? 'http://localhost:5173/' : '/';

  const submit = async event => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api('/auth/login', { method: 'POST', body: { email, password } });
      onSuccess(result.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <aside className="login-aside">
        <Brand settings={settings} />
        <div className="login-aside-copy">
          <span className="app-eyebrow">ALERTAS DE STOCK EN TIEMPO REAL</span>
          <h1>Tu inventario te avisa antes de que falte.</h1>
          <p>Detecta stock bajo, revisa repisas y envía el mensaje de reposición a tu proveedor en segundos.</p>
          <ul>
            <li><BellRing size={17} />Alertas automáticas por producto y repisa</li>
            <li><Send size={17} />Mensaje listo para WhatsApp o correo</li>
            <li><Boxes size={17} />Proveedores y stock en un solo lugar</li>
          </ul>
        </div>
        <div className="login-preview">
          <div className="preview-head">
            <span className="preview-dot" />
            <strong>Alerta de stock</strong>
            <span className="preview-badge">Stock bajo</span>
          </div>
          <p>Aceite vegetal · Repisa B1</p>
          <div className="preview-progress"><span /></div>
          <small>Quedan 4 unidades · mínimo 6</small>
          <button type="button" tabIndex={-1}><Send size={14} /> Avisar al proveedor</button>
        </div>
        <span className="login-real"><ShieldCheck size={15} /> Operación real · datos protegidos</span>
      </aside>

      <main className="login-main">
        <div className="login-mobile-brand"><Brand settings={settings} compact /></div>
        <div className="login-card">
          <span className="login-icon"><BellRing size={23} /></span>
          <h2>Entra a tus alertas</h2>
          <p>Accede con la misma cuenta del panel de administración.</p>

          <form className="app-form" onSubmit={submit}>
            <Field label="Correo electrónico">
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="admin@tuempresa.com"
                value={email}
                onChange={event => setEmail(event.target.value)}
              />
            </Field>
            <Field label="Contraseña">
              <input
                type="password"
                required
                autoComplete="current-password"
                placeholder="••••••••••••"
                value={password}
                onChange={event => setPassword(event.target.value)}
              />
            </Field>
            {error && (
              <div className="inline-error">
                <AlertTriangle size={17} />
                <span>{error}</span>
              </div>
            )}
            <Button type="submit" icon={LogIn} disabled={busy} className="full-width">
              {busy ? 'Ingresando…' : 'Entrar a la app'}
            </Button>
          </form>

          {demoAvailable && (
            <div className="demo-accounts">
              <small>Cuentas de prueba disponibles</small>
              <div>
                {DEMO_ACCOUNTS.map(account => (
                  <button
                    key={account.email}
                    type="button"
                    onClick={() => {
                      setEmail(account.email);
                      setPassword(account.password);
                    }}
                  >
                    {account.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="login-notes">
            <span><ShieldCheck size={15} /> Sesión segura mediante cookie HttpOnly</span>
            <span><CheckCircle2 size={15} /> Sin datos simulados en operación real</span>
          </div>

          <a className="login-back" href={webHome}>
            <ArrowLeft size={15} /> Volver a la web
          </a>
        </div>
      </main>
    </div>
  );
}
