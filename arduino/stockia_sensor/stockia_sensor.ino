/*
 * ============================================================================
 *  STOCKIA · SENSOR DE PESO REAL
 *  Placa: ESP32 (DevKit / WROOM) + celda de carga + HX711
 * ============================================================================
 *
 *  Este sketch NO simula lecturas: mide el peso real de la repisa y lo envía
 *  a la API de Stockia:
 *
 *      POST /api/sensors/{SENSOR_ID}/reading
 *      Header: X-Sensor-Key: <SENSOR_API_KEY>
 *      Body:   {"weight": 1234.5, "motion": true}
 *
 *  El servidor aplica la tara y la calibración fina configuradas en la app,
 *  calcula las unidades y genera las alertas de stock.
 *
 *  LIBRERÍAS NECESARIAS (Arduino IDE):
 *    1. "HX711" de Bogdan Necula (Library Manager: HX711 by Bogdan Necula)
 *
 *  PLACA EN ARDUINO IDE:
 *    ESP32 Dev Module · CPU 240 MHz · Flash 4 MB
 *
 *  CALIBRACIÓN RÁPIDA POR MONITOR SERIE (115200 baudios):
 *    - Con la repisa VACÍA escribe:   t<Enter>
 *    - Coloca un peso conocido y escribe: c1000<Enter>
 *      (1000 = peso real en gramos; cambia el número según tu peso patrón)
 *    - Escribe: p<Enter>  para ver el peso actual
 *    - Escribe: s<Enter>  para enviar una lectura ahora
 *    La tara y el factor de escala quedan guardados en la memoria NVS del ESP32.
 *
 *  SEGURIDAD:
 *    - Usa HTTPS en producción.
 *    - Con ALLOW_INSECURE_TLS en 1 el tráfico va cifrado, pero no se valida el
 *      certificado del servidor. Para máxima seguridad pon 0 y carga el
 *      certificado raíz de tu dominio en ROOT_CA_CERT.
 *    - SENSOR_API_KEY es el mismo valor configurado en el servidor.
 * ============================================================================
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <HX711.h>
#include <Preferences.h>
#include <time.h>

// ============================== CONFIGURACIÓN ===============================
const char* WIFI_SSID = "TU_WIFI";
const char* WIFI_PASSWORD = "TU_CLAVE_WIFI";

// Sin slash final. Ejemplo: "https://stockia-tuproyecto.vercel.app"
const char* API_BASE_URL = "https://tu-dominio.com";

// Debe coincidir EXACTAMENTE con el "Identificador del sensor" de la repisa.
const char* SENSOR_ID = "SENSOR-A1";

// Clave secreta del servidor (variable de entorno SENSOR_API_KEY de Vercel).
const char* SENSOR_API_KEY = "TU_CLAVE_SECRETA_DE_SENSOR";

// ============================== HARDWARE ====================================
const int HX711_DOUT_PIN = 4;    // DT / DAT del HX711
const int HX711_SCK_PIN = 5;     // SCK / CLK del HX711
const int STATUS_LED_PIN = 2;    // LED integrado del ESP32 (opcional)

// ============================== CALIBRACIÓN =================================
// Estos valores se reemplazan automáticamente al usar los comandos t y c.
// Solo son la base para la primera puesta en marcha.
const long DEFAULT_RAW_OFFSET = 0;       // Lectura cruda con la repisa vacía.
const float DEFAULT_SCALE_FACTOR = 1.0f; // Cuentas por gramo. Se calcula al calibrar.

// ============================== COMPORTAMIENTO ==============================
const unsigned long HEARTBEAT_MS = 20000;      // Envío periódico para mantenerse "en línea".
const unsigned long MIN_SEND_DELTA_G = 20.0f;  // Cambio mínimo para enviar de inmediato.
const unsigned long MOTION_DELTA_G = 12.0f;    // Cambio que se reporta como movimiento.
const unsigned long WIFI_RETRY_MS = 8000;
const unsigned long HTTP_RETRY_MS = 5000;
const int READ_SAMPLES = 9;
const int CALIBRATION_SAMPLES = 20;

// ============================== TLS =========================================
// 1 = cifrado sin validar certificado (fácil de poner en marcha).
// 0 = validación estricta usando ROOT_CA_CERT (recomendado en producción).
#define ALLOW_INSECURE_TLS 1

// Certificado raíz de tu dominio (solo necesario si ALLOW_INSECURE_TLS = 0).
// Ejemplo de formato:
// const char* ROOT_CA_CERT = R"EOF(
// -----BEGIN CERTIFICATE-----
// ...contenido del certificado raíz...
// -----END CERTIFICATE-----
// )EOF";
const char* ROOT_CA_CERT = "";

// ============================================================================
HX711 scale;
Preferences preferences;
long rawOffset = DEFAULT_RAW_OFFSET;
float scaleFactor = DEFAULT_SCALE_FACTOR;
float lastSentWeight = -1;
float lastMeasuredWeight = -1;
unsigned long lastSendAt = 0;
unsigned long lastWifiAttemptAt = 0;
unsigned long lastHttpAttemptAt = 0;
bool pendingSend = false;
bool timeConfigured = false;

// ---------------------------------------------------------------------------
// Utilidades de sensado
// ---------------------------------------------------------------------------
long readRawAverage(int samples) {
  long total = 0;
  for (int i = 0; i < samples; i++) {
    while (!scale.is_ready()) {
      delay(5);
    }
    total += scale.read();
    delay(12);
  }
  return total / samples;
}

float readWeightGrams() {
  long raw = readRawAverage(READ_SAMPLES);
  float grams = (raw - rawOffset) / scaleFactor;
  if (!isfinite(grams) || grams < 0) return 0;
  if (grams > 1000000.0f) return 1000000.0f;
  return grams;
}

void loadCalibration() {
  preferences.begin("stockia", false);
  rawOffset = preferences.getLong("offset", DEFAULT_RAW_OFFSET);
  scaleFactor = preferences.getFloat("factor", DEFAULT_SCALE_FACTOR);
  if (scaleFactor <= 0 || !isfinite(scaleFactor)) scaleFactor = DEFAULT_SCALE_FACTOR;
  preferences.end();
  Serial.printf("[CAL] Offset crudo: %ld · Factor: %.6f\n", rawOffset, scaleFactor);
}

void saveCalibration() {
  preferences.begin("stockia", false);
  preferences.putLong("offset", rawOffset);
  preferences.putFloat("factor", scaleFactor);
  preferences.end();
}

// ---------------------------------------------------------------------------
// LED de estado
// ---------------------------------------------------------------------------
void updateLed() {
  static unsigned long lastBlink = 0;
  static bool ledOn = false;
  const unsigned long interval = WiFi.status() == WL_CONNECTED ? 2000 : 300;
  if (millis() - lastBlink < interval) return;
  lastBlink = millis();
  ledOn = !ledOn;
  digitalWrite(STATUS_LED_PIN, ledOn ? HIGH : LOW);
}

// ---------------------------------------------------------------------------
// WiFi
// ---------------------------------------------------------------------------
void configureTime() {
  if (timeConfigured) return;
  configTime(0, 0, "pool.ntp.org", "time.nist.gov");
  timeConfigured = true;
}

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;
  if (millis() - lastWifiAttemptAt < WIFI_RETRY_MS) return;
  lastWifiAttemptAt = millis();
  Serial.println("[WiFi] Conectando…");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}

// ---------------------------------------------------------------------------
// Envío a la API de Stockia
// ---------------------------------------------------------------------------
bool postReading(float grams, bool motion) {
  if (WiFi.status() != WL_CONNECTED) return false;

  WiFiClientSecure client;
#if ALLOW_INSECURE_TLS
  client.setInsecure();
#else
  if (strlen(ROOT_CA_CERT) == 0) {
    Serial.println("[HTTP] Falta ROOT_CA_CERT y ALLOW_INSECURE_TLS está en 0.");
    return false;
  }
  client.setCACert(ROOT_CA_CERT);
#endif

  HTTPClient http;
  String url = String(API_BASE_URL) + "/api/sensors/" + String(SENSOR_ID) + "/reading";
  String payload = String("{\"weight\":") + String(grams, 1)
    + ",\"motion\":" + (motion ? "true" : "false") + "}";

  if (!http.begin(client, url)) {
    Serial.println("[HTTP] No se pudo iniciar la conexión.");
    return false;
  }
  http.setConnectTimeout(8000);
  http.setTimeout(10000);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-Sensor-Key", SENSOR_API_KEY);

  int status = http.POST(payload);
  String response = status > 0 ? http.getString() : "";
  http.end();

  if (status >= 200 && status < 300) {
    Serial.printf("[HTTP] OK %d · %.1f g · motion=%s\n", status, grams, motion ? "true" : "false");
    return true;
  }

  Serial.printf("[HTTP] Error %d: %s\n", status, response.substring(0, 180).c_str());
  return false;
}

// ---------------------------------------------------------------------------
// Comandos de calibración por Monitor Serie
// ---------------------------------------------------------------------------
void handleSerialCommand() {
  if (!Serial.available()) return;
  String command = Serial.readStringUntil('\n');
  command.trim();
  if (command.length() == 0) return;

  if (command == "t") {
    Serial.println("[CAL] Retirando todo el peso de la repisa…");
    delay(800);
    rawOffset = readRawAverage(CALIBRATION_SAMPLES);
    saveCalibration();
    Serial.printf("[CAL] Tara guardada. Offset crudo = %ld\n", rawOffset);
    return;
  }

  if (command.startsWith("c")) {
    float knownWeight = command.substring(1).toFloat();
    if (knownWeight < 1) {
      Serial.println("[CAL] Uso: c1000  (peso conocido en gramos)");
      return;
    }
    long rawWithWeight = readRawAverage(CALIBRATION_SAMPLES);
    if (rawWithWeight <= rawOffset) {
      Serial.println("[CAL] El peso está por debajo de la tara. Revisa el montaje.");
      return;
    }
    scaleFactor = (rawWithWeight - rawOffset) / knownWeight;
    saveCalibration();
    Serial.printf("[CAL] Factor guardado: %.6f cuentas/g (peso patrón %.0f g)\n", scaleFactor, knownWeight);
    return;
  }

  if (command == "p") {
    float weight = readWeightGrams();
    Serial.printf("[PESO] %.1f g (crudo %ld)\n", weight, readRawAverage(3));
    return;
  }

  if (command == "s") {
    pendingSend = true;
    Serial.println("[HTTP] Envío manual solicitado.");
    return;
  }

  Serial.println("Comandos: t=tara vacía, c1000=calibrar con 1000 g, p=ver peso, s=enviar ahora");
}

// ---------------------------------------------------------------------------
// Setup / Loop
// ---------------------------------------------------------------------------
void setup() {
  Serial.begin(115200);
  delay(300);
  pinMode(STATUS_LED_PIN, OUTPUT);
  digitalWrite(STATUS_LED_PIN, LOW);

  Serial.println();
  Serial.println("============================================");
  Serial.println(" STOCKIA · Sensor de peso real (ESP32+HX711)");
  Serial.println("============================================");

  loadCalibration();
  scale.begin(HX711_DOUT_PIN, HX711_SCK_PIN);
  scale.set_gain(128); // Canal A, ganancia 128.
  delay(500);

  if (!scale.is_ready()) {
    Serial.println("[HX711] No responde. Verifica cableado, alimentación y pines DOUT/SCK.");
  } else {
    Serial.println("[HX711] Listo.");
  }

  WiFi.mode(WIFI_STA);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  lastWifiAttemptAt = millis();
  configureTime();
}

void loop() {
  handleSerialCommand();
  connectWiFi();
  updateLed();

  if (scale.is_ready()) {
    float weight = readWeightGrams();
    bool motion = false;

    if (lastMeasuredWeight >= 0 && fabs(weight - lastMeasuredWeight) >= MOTION_DELTA_G) {
      motion = true;
    }
    lastMeasuredWeight = weight;

    const bool firstReading = lastSentWeight < 0;
    const bool changedEnough = fabs(weight - lastSentWeight) >= MIN_SEND_DELTA_G;
    const bool heartbeat = millis() - lastSendAt >= HEARTBEAT_MS;

    if (firstReading || changedEnough || heartbeat || pendingSend) {
      if (millis() - lastHttpAttemptAt >= HTTP_RETRY_MS) {
        lastHttpAttemptAt = millis();
        if (postReading(weight, motion)) {
          lastSentWeight = weight;
          lastSendAt = millis();
          pendingSend = false;
        } else {
          pendingSend = true; // Reintenta después del intervalo de espera.
        }
      }
    }
  }

  // Mantiene el ciclo ágil sin saturar el HX711 ni la red.
  delay(50);
}
