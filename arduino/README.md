# Stockia Sensor · ESP32 + HX711 (operación real)

Este sketch conecta una repisa física con Stockia. No usa datos simulados: mide el peso real con una celda de carga, lo convierte a gramos y lo envía a la API autenticada del servidor.

```
Celda de carga ── HX711 ── ESP32 ── HTTPS ── /api/sensors/:sensorId/reading ── Stockia
```

## 1. Materiales

| Material | Recomendación |
|---|---|
| Placa | ESP32 DevKit / WROOM (WiFi integrado) |
| Módulo de pesaje | HX711 (canal A, ganancia 128) |
| Celda de carga | Barra o plataforma, capacidad según la repisa (5 kg, 10 kg, 20 kg…) |
| Fuente | 5 V por USB para el ESP32 |
| Cableado | 4 hilos de celda + 4 cables HX711→ESP32 |

## 2. Conexión eléctrica

### Celda de carga → HX711

| Celda | HX711 |
|---|---|
| Rojo (E+) | E+ |
| Negro (E−) | E− |
| Blanco (A−) | A− |
| Verde (A+) | A+ |

Los colores pueden variar según el fabricante. Verifica la hoja de datos de tu celda.

### HX711 → ESP32

| HX711 | ESP32 | Nota |
|---|---|---|
| VCC | 3V3 | Alimentar a 3.3 V evita niveles de 5 V en los GPIO. |
| GND | GND | Tierra común. |
| DT / DAT | GPIO 4 | Dato. |
| SCK / CLK | GPIO 5 | Reloj. |

> Si alimentas el HX711 con 5 V, agrega un adaptador de nivel lógico en `DT` antes de entrar al ESP32. El GPIO del ESP32 no tolera 5 V.
>
> El LED de estado usa el GPIO 2 integrado. Puedes cambiarlo o quitarlo en `STATUS_LED_PIN`.

## 3. Configurar el sketch

Abre `arduino/stockia_sensor/stockia_sensor.ino` en Arduino IDE y edita:

```cpp
const char* WIFI_SSID = "TU_WIFI";
const char* WIFI_PASSWORD = "TU_CLAVE_WIFI";

const char* API_BASE_URL = "https://tu-dominio.com"; // sin slash final
const char* SENSOR_ID = "SENSOR-A1";                 // igual que en Stockia
const char* SENSOR_API_KEY = "TU_CLAVE_SECRETA_DE_SENSOR";
```

### ¿De dónde sale cada dato?

1. **SENSOR_ID**: al crear o editar una repisa en el panel web, en “Identificador del sensor”. Debe coincidir exactamente, incluido mayúsculas y guiones.
2. **SENSOR_API_KEY**: es la variable de entorno `SENSOR_API_KEY` del servidor/Vercel. No la compartas ni la subas al repositorio.
3. **API_BASE_URL**: la URL pública de tu despliegue. En local puedes usar `http://192.168.1.50:3001` (la IP de la PC en tu red), pero para producción usa HTTPS.

Instala la librería **HX711 by Bogdan Necula** desde el Library Manager y selecciona la placa **ESP32 Dev Module**.

## 4. Calibración real

1. Carga el sketch y abre el Monitor Serie a **115200 baudios**.
2. Deja la repisa **completamente vacía** (solo la bandeja/estructura que siempre pesa).
3. Escribe `t` y presiona Enter. El ESP32 guarda la tara local.
4. Coloca un peso patrón conocido (por ejemplo, una bolsa de 1 kg pesada en una balanza).
5. Escribe `c1000` y Enter (usa el peso real en gramos: `c500`, `c2000`, etc.).
6. Retira el peso y escribe `p` para verificar que el peso vuelve cerca de 0.
7. Escribe `s` para forzar un envío. En la app debe aparecer la lectura.

La tara y el factor quedan guardados en la memoria NVS del ESP32. No se pierden al reiniciar.

> La calibración local convierte cuentas del HX711 a gramos. La **tara y calibración fina de la repisa** se administran desde Stockia (`tarar` y `calibrar`), y el servidor es quien calcula las unidades y las alertas.

### Comandos del Monitor Serie

| Comando | Acción |
|---|---|
| `t` | Toma la tara con la repisa vacía. |
| `c1000` | Calibra con un peso conocido de 1000 g. |
| `p` | Muestra el peso actual y la lectura cruda. |
| `s` | Fuerza un envío inmediato a la API. |

## 5. Puesta en marcha con el servidor

1. Configura `SENSOR_API_KEY` en `.env` local o en las variables de entorno de Vercel.
2. Despliega o inicia el servidor.
3. En Stockia, crea la repisa con el mismo `SENSOR_ID` y asígnale un producto.
4. Enciende el ESP32. La primera lectura aparecerá en la app y en el panel.
5. Verifica que el estado del sensor diga “activo” (lectura de los últimos 5 minutos).

La API rechaza la lectura si:

- La clave `X-Sensor-Key` no coincide con `SENSOR_API_KEY`.
- El sensor no está registrado en una repisa.
- El JSON no tiene `weight` numérico ≥ 0 y `motion` booleano.

## 6. Seguridad para producción

- Usa siempre **HTTPS** en `API_BASE_URL`.
- El sketch trae `ALLOW_INSECURE_TLS 1` para facilitar la primera instalación: el tráfico va cifrado, pero no valida el certificado. Para producción estricta:
  1. Cambia `#define ALLOW_INSECURE_TLS 0`.
  2. Carga el certificado raíz de tu dominio en `ROOT_CA_CERT`.
- Usa una clave de sensor larga y aleatoria. Puedes generarla con:
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- No publiques el `.ino` con la clave real. En el repositorio usa un valor de ejemplo.

## 7. Varias repisas

Usa un ESP32 + HX711 por repisa. Cada uno debe tener un `SENSOR_ID` distinto y la misma `SENSOR_API_KEY` (o rota la clave si necesitas revocar todos los sensores). El identificador del sensor es único en la base de datos.

## 8. Problemas frecuentes

| Síntoma | Causa probable | Solución |
|---|---|---|
| `[HX711] No responde` | Cableado o alimentación | Revisa VCC/GND, DT→GPIO4, SCK→GPIO5 y soldaduras. |
| El peso no vuelve a 0 | Deriva térmica o tara vieja | Retira todo el peso y ejecuta `t` de nuevo. |
| Peso incorrecto | Factor de escala mal calculado | Repite `t` y `c<peso_conocido>`. |
| `[HTTP] Error 401` | Clave de sensor inválida | Verifica `SENSOR_API_KEY` en el servidor y en el sketch. |
| `[HTTP] Error 404` | Sensor no registrado | Crea la repisa con el mismo `SENSOR_ID`. |
| No conecta WiFi | Red de 5 GHz o clave incorrecta | El ESP32 solo usa 2.4 GHz. |
| Se desconecta | Señal débil | Acerca el ESP32 al router o usa un punto de acceso. |

## 9. Flujo de datos

1. El HX711 entrega cuentas crudas.
2. El ESP32 aplica offset y factor local → gramos.
3. Envía `weight` y `motion` cada 20 s o cuando el peso cambia ≥ 20 g.
4. El servidor aplica la tara/calibración de la repisa, calcula unidades y registra movimientos.
5. Si el stock queda bajo o en cero, se genera una alerta.
6. La app muestra la alerta y ofrece: **“¿Deseas enviar el mensaje al proveedor?”**.
