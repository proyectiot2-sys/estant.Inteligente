# Stockia — estante inteligente

Inventario en tiempo real con sensores de peso, alertas de stock, proveedores y avisos de reposición. El proyecto opera en **modo real por defecto**: no crea datos, usuarios ni lecturas simuladas.

## Componentes

| Carpeta | Contenido |
|---|---|
| `src/` | Web corporativa + panel administrativo (React + Vite). |
| `app/` | **App React de alertas de stock** (PWA mobile-first) en `/app`. |
| `server/` | API Express 5 + SQLite/Turso. |
| `arduino/` | Sketch real ESP32 + HX711 y guía de instalación. |
| `tests/` | Pruebas de API con `node:test`. |

La app comparte la misma sesión y base de datos que el panel web. Su flujo principal es:

1. Detectar repisas con stock bajo, agotado o peso irregular.
2. Mostrar la alerta en tiempo real (SSE) y notificaciones del navegador.
3. Ofrecer el mensaje **“¿Deseas enviar el mensaje al proveedor?”**.
4. Preparar el texto, abrir WhatsApp o el correo y guardar el aviso en el historial.

## Desarrollo local

```bash
npm install
cp .env.example .env
# Edita .env: INITIAL_ADMIN_EMAIL, INITIAL_ADMIN_PASSWORD y SENSOR_API_KEY
npm run dev
```

- Web: `http://localhost:5173`
- App: `http://localhost:5174/app/`
- API: `http://127.0.0.1:3001`

`npm install` instala también el workspace `app`. Scripts disponibles:

```bash
npm run dev        # API + web + app
npm run dev:web    # solo API + web
npm run dev:app    # solo la app (requiere la API)
npm run build      # compila web y app en dist/ y dist/app/
npm start          # sirve la compilación desde Express
npm test
```

En producción Express sirve ambos frontends: web en `/` y app en `/app/`.

## Operación real y modo demo

- **Modo real:** es el comportamiento por defecto. No hay repisas, lecturas ni usuarios de prueba.
- El primer administrador se crea solo si la base está vacía, usando `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD`.
- `DEMO_MODE=true` solo debe usarse en pruebas locales. Sin esa variable, no se crea ningún dato simulado.
- La API de lectura manual de prueba (`POST /api/shelves/:id/reading`) responde `403` fuera del modo demo.
- Los sensores reales usan `POST /api/sensors/:sensorId/reading` con la cabecera `X-Sensor-Key`.

## API para el sensor

```http
POST /api/sensors/SENSOR-A1/reading
Content-Type: application/json
X-Sensor-Key: <SENSOR_API_KEY>

{"weight": 3240.5, "motion": true}
```

- `weight`: peso en gramos medido por el ESP32.
- `motion`: indica si se detectó movimiento/vibración.
- El servidor aplica la tara y la calibración de la repisa, calcula las unidades, registra movimientos y genera alertas.
- Cada repisa tiene un `sensorId` único. La clave del sensor se configura en el servidor y nunca se envía al navegador.

## Arduino / ESP32

El código de producción está en [`arduino/stockia_sensor/stockia_sensor.ino`](arduino/stockia_sensor/stockia_sensor.ino). La guía de cableado, calibración y solución de problemas está en [`arduino/README.md`](arduino/README.md).

Resumen:

- ESP32 + módulo HX711 + celda de carga.
- Librería **HX711 by Bogdan Necula**.
- Calibración por Monitor Serie: `t` (tara vacía) y `c1000` (peso patrón de 1000 g).
- Envío cada 20 segundos o cuando el peso cambia al menos 20 gramos.
- HTTPS; para producción estricta desactiva `ALLOW_INSECURE_TLS` y carga el certificado raíz.

## Pruebas

```bash
npm test
```

Las pruebas usan una base SQLite temporal y `DEMO_MODE=true` explícito para poder validar roles y alertas sin tocar la base real.

## Despliegue en Vercel

1. Importa el repositorio en [vercel.com/new](https://vercel.com/new).
2. `npm run build` compila la web en `dist/` y la app en `dist/app/`.
3. Configura las variables de entorno:
   - `TURSO_DATABASE_URL` (obligatoria)
   - `TURSO_AUTH_TOKEN` (obligatoria)
   - `SENSOR_API_KEY` (obligatoria para los ESP32)
   - `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD` solo con la base vacía
4. Despliega. La web queda en `/` y la app en `/app/`.

No subas `.env`: contiene credenciales reales.

## Notas de producción

- `/api/events` usa SSE; en serverless la conexión se renueva automáticamente.
- La ingesta de sensores autenticada es la única vía de lecturas en producción.
- Los avisos a proveedores se registran en `supplier_messages`; WhatsApp y el correo se abren en el cliente del usuario con el mensaje preparado.
- Las notificaciones del navegador requieren HTTPS y permiso explícito del usuario.
