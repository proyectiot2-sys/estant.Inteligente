# Stockia — estante inteligente

Inventario en tiempo real con sensores de peso, alertas de stock, proveedores y avisos de reposición. El proyecto opera en **modo real por defecto**: no crea datos, usuarios ni lecturas simuladas.

## Componentes

| Carpeta | Contenido |
|---|---|
| `src/` | Web corporativa + panel administrativo (React + Vite). |
| `app/` | **App React de alertas de stock** (PWA mobile-first) en `/app`. |
| `flutter_app/` | **App Android en Flutter** con notificaciones locales y WorkManager. |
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

## App Android (Flutter)

La app nativa está en [`flutter_app/`](flutter_app/README.md). Comparte la misma API y sesión que la web, y añade notificaciones locales cuando una repisa baja del mínimo o se agota, incluso con la app cerrada (WorkManager cada ~15 minutos).

Para abrirla en Android Studio instala el plugin **Flutter** (Marketplace), configura el SDK de Flutter y abre la carpeta `flutter_app/` (no `flutter_app/android/`). La guía detallada está en [`flutter_app/README.md`](flutter_app/README.md).

```bash
cd flutter_app
flutter pub get
flutter run
flutter build apk --release
```

El APK queda en `flutter_app/build/app/outputs/flutter-apk/app-release.apk`. Para probar contra el servidor local desde el emulador (solo builds debug/profile):

```bash
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3001
```

## Asistente de IA

El panel web (`/admin/ia`), la app web (`/app`, pestaña **IA**) y la app Android
incluyen **Stockia IA**. Responde en español usando el inventario real: repisas,
alertas, productos e historial de mensajes a proveedores. La consulta pasa por
`POST /api/ai/chat`, que guarda la clave de Groq solo en el servidor
(`GROQ_API_KEY`). El modelo se cambia con `GROQ_MODEL` (por defecto
`openai/gpt-oss-120b`).

Para activarla en producción, agrega `GROQ_API_KEY` en Vercel
(**Settings → Environment Variables**) y vuelve a desplegar. Nunca subas `.env`
ni la clave al repositorio.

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
   - `GROQ_API_KEY` (asistente de IA; solo en el servidor)
   - `GROQ_MODEL` (opcional, por defecto `openai/gpt-oss-120b`)
   - `INITIAL_ADMIN_EMAIL` e `INITIAL_ADMIN_PASSWORD` solo con la base vacía
4. Despliega. La web queda en `/` y la app en `/app/`.

No subas `.env`: contiene credenciales reales.

Producción actual: [estant-inteligente.vercel.app](https://estant-inteligente.vercel.app). La app React está en [`/app/`](https://estant-inteligente.vercel.app/app/).

## Notas de producción

- `/api/events` usa SSE; en serverless la conexión se renueva automáticamente.
- La ingesta de sensores autenticada es la única vía de lecturas en producción.
- Los avisos a proveedores se registran en `supplier_messages`; WhatsApp y el correo se abren en el cliente del usuario con el mensaje preparado.
- Las notificaciones del navegador requieren HTTPS y permiso explícito del usuario.
