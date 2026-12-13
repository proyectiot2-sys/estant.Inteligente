import React, { useEffect, useRef, useState } from 'react';
import { FileText, Send, Sparkles } from 'lucide-react';
import { api } from '../api.js';
import { Button } from '../components/ui.jsx';

const SUGGESTIONS = [
  '¿Qué debo reponer primero?',
  'Resume las alertas recientes',
  '¿A qué proveedores debo escribir?',
  '¿Cuántas veces hablamos con cada proveedor?',
];

const REPORT_QUESTION = 'Genera un reporte detallado del estado actual del inventario, '
  + 'las alertas recientes y qué debería reponer primero.';

function buildContext({ shelves, products, alerts, messages, settings }) {
  const buffer = [];
  buffer.push(`EMPRESA: ${settings?.companyName || 'Stockia'}`);
  buffer.push(`PRODUCTOS REGISTRADOS: ${products.length}`);

  buffer.push('\nHISTORIAL DE PROVEEDORES:');
  const recentMessages = messages.slice(0, 60);
  if (!recentMessages.length) {
    buffer.push('- Sin mensajes registrados.');
  } else {
    for (const message of recentMessages) {
      buffer.push(`- A ${message.supplierName} el ${message.createdAt}: ${message.message}`);
    }
  }

  buffer.push('\nESTADO DE STOCK:');
  if (!shelves.length) {
    buffer.push('- Sin repisas registradas.');
  } else {
    for (const shelf of shelves) {
      buffer.push(`- ${shelf.productName}: ${shelf.quantity}/${shelf.capacity} (${shelf.status})`);
    }
  }

  buffer.push('\nALERTAS RECIENTES:');
  const recentAlerts = alerts.slice(0, 20);
  if (!recentAlerts.length) {
    buffer.push('- Sin alertas registradas.');
  } else {
    for (const alert of recentAlerts) {
      buffer.push(`- ${alert.title}${alert.read ? ' (leída)' : ' (sin leer)'} (${alert.createdAt})`);
    }
  }

  const context = buffer.join('\n');
  return context.length <= 11500 ? context : context.slice(0, 11500);
}

function RichText({ text }) {
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
}

export default function AIView({
  shelves, products, alerts, messages, settings,
}) {
  const [history, setHistory] = useState([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const threadRef = useRef(null);
  const inputRef = useRef(null);
  const counter = useRef(0);

  useEffect(() => {
    const node = threadRef.current;
    if (node) node.scrollTo({ top: node.scrollHeight, behavior: 'smooth' });
  }, [history, busy]);

  useEffect(() => {
    const node = inputRef.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, 120)}px`;
  }, [input]);

  const addMessage = (role, text, error = false) => {
    counter.current += 1;
    setHistory(current => [...current, {
      id: `ai-${counter.current}`,
      role,
      text,
      error,
    }]);
  };

  const send = async (preset) => {
    const question = (preset ?? input).trim();
    if (!question || busy) return;

    setInput('');
    addMessage('user', question);
    setBusy(true);

    try {
      const context = buildContext({
        shelves, products, alerts, messages, settings,
      });
      const data = await api('/ai/chat', {
        method: 'POST',
        body: { question, context },
      });
      addMessage('assistant', data.answer);
    } catch (err) {
      addMessage('assistant', err.message, true);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  const onKeyDown = event => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      send();
    }
  };

  return (
    <div className="view ai-view">
      <header className="view-heading">
        <div>
          <span className="app-eyebrow">ASISTENTE INTELIGENTE</span>
          <h1>Stockia IA<span>.</span></h1>
          <p>
            Pregunta sobre tu inventario real: stock, alertas y conversaciones con
            proveedores. Las respuestas usan los datos de esta sesión.
          </p>
        </div>
        <Button
          variant="secondary"
          icon={FileText}
          onClick={() => send(REPORT_QUESTION)}
          disabled={busy}
        >
          Generar reporte
        </Button>
      </header>

      <section className="ai-panel panel" aria-label="Chat con Stockia IA">
        <div className="ai-thread" ref={threadRef}>
          {!history.length ? (
            <div className="ai-empty">
              <span className="ai-orb"><Sparkles size={30} /></span>
              <h2>¿Qué quieres saber?</h2>
              <p>
                Analizo las repisas, las alertas y el historial de mensajes para
                ayudarte a decidir qué reponer y a quién avisar.
              </p>
              <div className="ai-suggestions">
                {SUGGESTIONS.map(suggestion => (
                  <button
                    key={suggestion}
                    type="button"
                    className="ai-suggestion"
                    onClick={() => send(suggestion)}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : history.map(message => (
            <div className={`ai-bubble-row ${message.role}`} key={message.id}>
              {message.role === 'assistant' && (
                <span className="ai-avatar"><Sparkles size={15} /></span>
              )}
              <div className={`ai-bubble${message.error ? ' error' : ''}`}>
                <RichText text={message.text} />
              </div>
            </div>
          ))}

          {busy && (
            <div className="ai-bubble-row assistant">
              <span className="ai-avatar"><Sparkles size={15} /></span>
              <div className="ai-bubble ai-typing" aria-label="La IA está escribiendo">
                <i /><i /><i />
              </div>
            </div>
          )}
        </div>

        <div className="ai-composer-wrap">
          <div className="ai-composer">
            <textarea
              ref={inputRef}
              rows={1}
              maxLength={2000}
              value={input}
              placeholder="Pregunta sobre proveedores, stock o alertas…"
              aria-label="Pregunta para Stockia IA"
              onChange={event => setInput(event.target.value)}
              onKeyDown={onKeyDown}
            />
            <button
              type="button"
              className="ai-send"
              onClick={() => send()}
              disabled={busy || !input.trim()}
              aria-label="Enviar pregunta"
              title="Enviar pregunta"
            >
              <Send size={18} />
            </button>
          </div>
          <small className="ai-hint">
            Enter envía · Shift + Enter hace un salto de línea · Respuestas basadas
            en los datos reales de tu inventario.
          </small>
        </div>
      </section>

      <p className="ai-disclaimer">
        La IA puede equivocarse. Verifica las cantidades antes de tomar decisiones
        de compra.
      </p>
    </div>
  );
}
