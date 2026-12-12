/*
 * ============================================================================
 *  STOCKIA · SENSOR DE PESO REAL
 *  Placa: ESP32 (DevKit / WROOM) + HX711 + HC-SR04 + OLED SSD1306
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
 *    1. "HX711" de Bogdan Necula.
 *    2. "Adafruit SSD1306" y "Adafruit GFX Library".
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
 *    - HC-SR04 ECHO es normalmente de 5 V: usa divisor resistivo a 3.3 V.
 *    - El HC-SR04 detecta cambios de distancia; el peso calcula las unidades.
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
#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <time.h>
#include <math.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>

// ============================== CONFIGURACIÓN ===============================
const char* WIFI_SSID = "TU_WIFI";
const char* WIFI_PASSWORD = "TU_CLAVE_WIFI";

// Dominio público de Stockia, sin slash final.
const char* API_BASE_URL = "https://estant-inteligente.vercel.app";

// Debe coincidir EXACTAMENTE con el "Identificador del sensor" de la repisa.
const char* SENSOR_ID = "SENSOR-A1";

// Clave secreta del servidor (variable de entorno SENSOR_API_KEY de Vercel).
const char* SENSOR_API_KEY = "TU_CLAVE_SECRETA_DE_SENSOR";

// ============================== HARDWARE ====================================
const int HX711_DOUT_PIN = 4;    // DT / DAT del HX711
const int HX711_SCK_PIN = 5;     // SCK / CLK del HX711
const int STATUS_LED_PIN = 2;    // LED integrado del ESP32 (opcional)
const int HC_SR04_TRIG_PIN = 18;
const int HC_SR04_ECHO_PIN = 19; // ECHO must go through a 5 V to 3.3 V divider.
const int OLED_SDA_PIN = 21;
const int OLED_SCL_PIN = 22;
const uint8_t OLED_I2C_ADDRESS = 0x3C;
const int OLED_WIDTH = 128;
const int OLED_HEIGHT = 64;

// Match this to the measured weight of one complete product and Stockia's unit weight.
const float DISPLAY_UNIT_WEIGHT_G = 140.0f;

// ============================== CALIBRACIÓN =================================
// Estos valores se reemplazan automáticamente al usar los comandos t y c.
// Solo son la base para la primera puesta en marcha.
const long DEFAULT_RAW_OFFSET = 0;       // Lectura cruda con la repisa vacía.
const float DEFAULT_SCALE_FACTOR = 1.0f; // Cuentas por gramo. Se calcula al calibrar.

// ============================== COMPORTAMIENTO ==============================
const unsigned long HEARTBEAT_MS = 20000;      // Envío periódico para mantenerse "en línea".
const float MIN_SEND_DELTA_G = 20.0f;          // Cambio mínimo para enviar de inmediato.
const float MOTION_DELTA_G = 12.0f;            // Cambio que se reporta como movimiento.
const unsigned long WIFI_RETRY_MS = 8000;
const unsigned long HTTP_RETRY_MS = 5000;
const unsigned long HX711_READY_TIMEOUT_MS = 2000;
const unsigned long HC_SR04_SAMPLE_MS = 120;
const unsigned long HC_SR04_TIMEOUT_US = 12000;
const unsigned long MOTION_DISPLAY_MS = 2500;
const unsigned long OLED_REFRESH_MS = 250;
const float HC_SR04_CHANGE_CM = 3.5f;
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
Adafruit_SSD1306 display(OLED_WIDTH, OLED_HEIGHT, &Wire, -1);
long rawOffset = DEFAULT_RAW_OFFSET;
float scaleFactor = DEFAULT_SCALE_FACTOR;
float lastSentWeight = -1;
float lastMeasuredWeight = -1;
float currentWeightG = 0;
float currentDistanceCm = NAN;
float referenceDistanceCm = NAN;
float candidateDistanceCm = NAN;
unsigned long lastSendAt = 0;
unsigned long lastWifiAttemptAt = 0;
unsigned long lastHttpAttemptAt = 0;
unsigned long lastUltrasonicSampleAt = 0;
unsigned long lastOledUpdateAt = 0;
unsigned long hx711NotReadySince = 0;
unsigned long lastHx711DiagnosticAt = 0;
unsigned long motionUntil = 0;
bool pendingSend = false;
bool timeConfigured = false;
bool tareSet = false;
bool calibrationValid = false;
bool pendingMotion = false;
bool ultrasonicRangeLost = false;
bool oledReady = false;
bool wifiConfigReady = false;
bool sensorConfigReady = false;
uint8_t candidateDistanceCount = 0;
unsigned long lastHttpElapsedMs = 0;

int estimateStockUnits(float grams) {
  if (!calibrationValid || DISPLAY_UNIT_WEIGHT_G <= 0) return 0;
  return max(0, (int)lroundf(grams / DISPLAY_UNIT_WEIGHT_G));
}

void updateDisplay() {
  if (!oledReady || millis() - lastOledUpdateAt < OLED_REFRESH_MS) return;
  lastOledUpdateAt = millis();

  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);
  display.setTextSize(1);
  display.setCursor(0, 0);
  display.print("STOCKIA");
  display.setCursor(78, 0);
  display.print(WiFi.status() == WL_CONNECTED ? "WIFI OK" : "SIN WIFI");
  display.drawFastHLine(0, 10, OLED_WIDTH, SSD1306_WHITE);

  if (!calibrationValid) {
    display.setCursor(0, 19);
    display.println("STOCK SIN CALIBRAR");
    display.setCursor(0, 34);
    display.println("En serie: t repisa vacia");
    display.setCursor(0, 47);
    display.println("Luego patron: c140");
    display.display();
    return;
  }

  display.setCursor(0, 15);
  display.print("UNIDADES DISPONIBLES");

  char countText[12];
  snprintf(countText, sizeof(countText), "%d", estimateStockUnits(currentWeightG));
  int16_t boundsX, boundsY;
  uint16_t boundsWidth, boundsHeight;
  display.setTextSize(4);
  display.getTextBounds(countText, 0, 0, &boundsX, &boundsY, &boundsWidth, &boundsHeight);
  display.setCursor((OLED_WIDTH - boundsWidth) / 2, 22);
  display.print(countText);

  display.setTextSize(1);
  const char* unitLabel = estimateStockUnits(currentWeightG) == 1 ? "LATA" : "LATAS";
  display.getTextBounds(unitLabel, 0, 0, &boundsX, &boundsY, &boundsWidth, &boundsHeight);
  display.setCursor((OLED_WIDTH - boundsWidth) / 2, 55);
  display.print(unitLabel);
  display.display();
}

void updateUltrasonicMotion() {
  if (millis() - lastUltrasonicSampleAt < HC_SR04_SAMPLE_MS) return;
  lastUltrasonicSampleAt = millis();

  digitalWrite(HC_SR04_TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(HC_SR04_TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(HC_SR04_TRIG_PIN, LOW);

  const unsigned long duration = pulseIn(HC_SR04_ECHO_PIN, HIGH, HC_SR04_TIMEOUT_US);
  if (duration == 0) {
    currentDistanceCm = NAN;
    if (isfinite(referenceDistanceCm)) {
      referenceDistanceCm = NAN;
      candidateDistanceCount = 0;
      ultrasonicRangeLost = true;
      pendingMotion = true;
      motionUntil = millis() + MOTION_DISPLAY_MS;
      Serial.println("[HC-SR04] Se perdio el eco; movimiento detectado.");
    }
    return;
  }

  const float distanceCm = duration * 0.0343f / 2.0f;
  if (distanceCm < 2.0f || distanceCm > 200.0f) return;
  currentDistanceCm = distanceCm;

  if (!isfinite(referenceDistanceCm)) {
    referenceDistanceCm = distanceCm;
    candidateDistanceCount = 0;
    if (ultrasonicRangeLost) {
      ultrasonicRangeLost = false;
      pendingMotion = true;
      motionUntil = millis() + MOTION_DISPLAY_MS;
      Serial.printf("[HC-SR04] Eco recuperado a %.1f cm; movimiento detectado.\n", distanceCm);
    }
    return;
  }

  if (fabsf(distanceCm - referenceDistanceCm) < HC_SR04_CHANGE_CM) {
    candidateDistanceCount = 0;
    return;
  }

  if (candidateDistanceCount == 0
      || fabsf(distanceCm - candidateDistanceCm) > 2.0f) {
    candidateDistanceCm = distanceCm;
    candidateDistanceCount = 1;
    return;
  }

  candidateDistanceCm = (candidateDistanceCm + distanceCm) / 2.0f;
  candidateDistanceCount++;
  if (candidateDistanceCount >= 2) {
    referenceDistanceCm = candidateDistanceCm;
    candidateDistanceCount = 0;
    pendingMotion = true;
    motionUntil = millis() + MOTION_DISPLAY_MS;
    Serial.printf("[HC-SR04] Cambio de distancia: %.1f cm; movimiento detectado.\n",
      currentDistanceCm);
  }
}

// ---------------------------------------------------------------------------
// Utilidades de sensado
// ---------------------------------------------------------------------------
bool readRawAverage(int samples, long& average) {
  if (samples < 1 || samples > CALIBRATION_SAMPLES) return false;
  long values[CALIBRATION_SAMPLES];
  for (int i = 0; i < samples; i++) {
    const unsigned long waitStartedAt = millis();
    while (!scale.is_ready()) {
      if (millis() - waitStartedAt >= HX711_READY_TIMEOUT_MS) {
        Serial.println("[HX711] Tiempo de espera agotado. Revisa el sensor y el cableado.");
        return false;
      }
      delay(5);
    }
    values[i] = scale.read();
    delay(12);
  }

  for (int i = 1; i < samples; i++) {
    const long value = values[i];
    int j = i - 1;
    while (j >= 0 && values[j] > value) {
      values[j + 1] = values[j];
      j--;
    }
    values[j + 1] = value;
  }

  const int trim = samples >= 5 ? samples / 5 : 0;
  int64_t total = 0;
  for (int i = trim; i < samples - trim; i++) total += values[i];
  average = total / (samples - 2 * trim);
  return true;
}

bool readStableAverage(int samples, long& average) {
  long first, second;
  if (!readRawAverage(samples, first) || !readRawAverage(samples, second)) return false;
  const float tolerance = fmaxf(3000.0f, fabsf((float)second) * 0.0005f);
  if (fabsf((float)(second - first)) > tolerance) {
    Serial.printf("[CAL] Lectura inestable (diferencia cruda: %ld). No muevas la repisa y vuelve a intentar.\n",
      labs(second - first));
    return false;
  }
  average = first + (second - first) / 2;
  return true;
}

bool readWeightGrams(float& grams, long& raw) {
  if (!calibrationValid || !readRawAverage(READ_SAMPLES, raw)) return false;
  grams = (raw - rawOffset) / scaleFactor;
  if (!isfinite(grams)) return false;
  if (grams < 0) grams = 0;
  if (grams > 1000000.0f) grams = 1000000.0f;
  return true;
}

void validateConfiguration() {
  wifiConfigReady = strlen(WIFI_SSID) > 0 && strlen(WIFI_PASSWORD) > 0
    && strcmp(WIFI_SSID, "TU_WIFI") != 0
    && strcmp(WIFI_PASSWORD, "TU_CLAVE_WIFI") != 0;

  const bool validApiUrl =
    (strncmp(API_BASE_URL, "https://", 8) == 0 || strncmp(API_BASE_URL, "http://", 7) == 0)
    && strstr(API_BASE_URL, "tu-dominio.com") == nullptr;
  const bool validSensorId = strlen(SENSOR_ID) > 0;
  const bool sensorKeyReady = strlen(SENSOR_API_KEY) > 0
    && strcmp(SENSOR_API_KEY, "TU_CLAVE_SECRETA_DE_SENSOR") != 0;
  sensorConfigReady = validApiUrl && validSensorId && sensorKeyReady;

  if (!wifiConfigReady) {
    Serial.println("[CONFIG] Completa WIFI_SSID y WIFI_PASSWORD (red de 2.4 GHz).");
  }
  if (!validApiUrl) Serial.println("[CONFIG] API_BASE_URL no es una URL valida; usa HTTPS.");
  if (!validSensorId) Serial.println("[CONFIG] SENSOR_ID esta vacio.");
  if (!sensorKeyReady) Serial.println("[CONFIG] SENSOR_API_KEY no esta configurada.");
  Serial.printf("[CONFIG] API: %s · SENSOR_ID: %s\n", API_BASE_URL, SENSOR_ID);
}

void loadCalibration() {
  preferences.begin("stockia", false);
  rawOffset = preferences.getLong("offset", DEFAULT_RAW_OFFSET);
  scaleFactor = preferences.getFloat("factor", DEFAULT_SCALE_FACTOR);
  tareSet = preferences.getBool("tare_set", false);
  calibrationValid = preferences.getBool("valid", false)
    && tareSet && fabsf(scaleFactor) > 0.000001f && isfinite(scaleFactor);
  preferences.end();
  Serial.printf("[CAL] Offset crudo: %ld · Factor: %.6f · Estado: %s\n",
    rawOffset, scaleFactor, calibrationValid ? "calibrado" : "requiere calibración");
}

void saveCalibration() {
  preferences.begin("stockia", false);
  preferences.putLong("offset", rawOffset);
  preferences.putFloat("factor", scaleFactor);
  preferences.putBool("tare_set", tareSet);
  preferences.putBool("valid", calibrationValid);
  preferences.end();
}

bool waitForHx711(unsigned long timeoutMs) {
  const unsigned long startedAt = millis();
  while (!scale.is_ready() && millis() - startedAt < timeoutMs) delay(10);
  return scale.is_ready();
}

void reportHx711Status() {
  const bool ready = scale.is_ready();
  if (ready) {
    hx711NotReadySince = 0;
    return;
  }
  if (hx711NotReadySince == 0) hx711NotReadySince = millis();
  if (millis() - hx711NotReadySince < HX711_READY_TIMEOUT_MS
      || millis() - lastHx711DiagnosticAt < 5000) return;

  lastHx711DiagnosticAt = millis();
  Serial.printf("[HX711] Sin READY: DOUT GPIO %d=%s, SCK GPIO %d=%s. DOUT debe bajar a LOW; revisa VCC=3V3, GND comun y DT/SCK.\n",
    HX711_DOUT_PIN, digitalRead(HX711_DOUT_PIN) == LOW ? "LOW" : "HIGH",
    HX711_SCK_PIN, digitalRead(HX711_SCK_PIN) == LOW ? "LOW" : "HIGH");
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
  static bool wasConnected = false;
  if (WiFi.status() == WL_CONNECTED) {
    if (!wasConnected) {
      Serial.print("[WiFi] Conectado. IP: ");
      Serial.println(WiFi.localIP());
      wasConnected = true;
    }
    return;
  }
  if (wasConnected) {
    Serial.println("[WiFi] Se perdió la conexión.");
    wasConnected = false;
  }
  if (!wifiConfigReady) return;
  if (millis() - lastWifiAttemptAt < WIFI_RETRY_MS) return;
  lastWifiAttemptAt = millis();
  Serial.printf("[WiFi] Intentando conectar (estado=%d)...\n", static_cast<int>(WiFi.status()));
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}

// ---------------------------------------------------------------------------
// Envío a la API de Stockia
// ---------------------------------------------------------------------------
bool postReading(float grams, bool motion) {
  if (!sensorConfigReady) return false;
  if (WiFi.status() != WL_CONNECTED) {
    Serial.printf("[HTTP] Envio pospuesto: WiFi no conectado (estado=%d).\n",
      static_cast<int>(WiFi.status()));
    return false;
  }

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
  String baseUrl = API_BASE_URL;
  while (baseUrl.endsWith("/")) baseUrl.remove(baseUrl.length() - 1);
  String url = baseUrl + "/api/sensors/" + String(SENSOR_ID) + "/reading";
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

  const int status = http.POST(payload);
  String response = status > 0 ? http.getString() : "";
  String transportError;
  if (status < 0) transportError = http.errorToString(status);
  http.end();

  if (status >= 200 && status < 300) {
    Serial.printf("[HTTP] OK %d · %.1f g · motion=%s\n", status, grams, motion ? "true" : "false");
    return true;
  }

  if (status < 0) {
    Serial.printf("[HTTP] Fallo de transporte %d: %s\n", status, transportError.c_str());
  } else {
    Serial.printf("[HTTP] Error %d: %s\n", status, response.substring(0, 180).c_str());
  }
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
    long newOffset;
    if (!readStableAverage(CALIBRATION_SAMPLES, newOffset)) return;
    rawOffset = newOffset;
    tareSet = true;
    calibrationValid = false;
    saveCalibration();
    Serial.printf("[CAL] Tara guardada. Offset crudo = %ld. Ahora coloca el peso patrón y calibra con c<peso_en_gramos>.\n",
      rawOffset);
    return;
  }

  if (command.startsWith("c")) {
    float knownWeight = command.substring(1).toFloat();
    if (!isfinite(knownWeight) || knownWeight < 1 || knownWeight > 1000000) {
      Serial.println("[CAL] Uso: c1000  (peso conocido en gramos)");
      return;
    }
    if (!tareSet) {
      Serial.println("[CAL] Primero deja la repisa vacía y ejecuta t.");
      return;
    }
    long rawWithWeight;
    if (!readStableAverage(CALIBRATION_SAMPLES, rawWithWeight)) return;
    const long rawDelta = rawWithWeight - rawOffset;
    Serial.printf("[CAL] Vacio=%ld · patron=%ld · diferencia=%ld cuentas.\n",
      rawOffset, rawWithWeight, rawDelta);
    if (rawDelta == 0) {
      Serial.println("[CAL] No hay cambio con el peso patrón. Revisa celda, HX711 y cableado.");
      return;
    }
    const float newScaleFactor = rawDelta / knownWeight;
    if (!isfinite(newScaleFactor) || fabsf(newScaleFactor) <= 0.000001f) {
      Serial.println("[CAL] Factor inválido. Comprueba el peso patrón y vuelve a calibrar.");
      return;
    }
    scaleFactor = newScaleFactor;
    calibrationValid = true;
    saveCalibration();
    Serial.printf("[CAL] Factor guardado: %.6f cuentas/g (peso patrón %.1f g).\n",
      scaleFactor, knownWeight);
    return;
  }

  if (command == "p") {
    long raw;
    if (!readRawAverage(READ_SAMPLES, raw)) return;
    if (!calibrationValid) {
      Serial.printf("[PESO] Crudo %ld · falta calibrar (t y luego c<peso_en_gramos>).\n", raw);
      return;
    }
    const float weight = (raw - rawOffset) / scaleFactor;
    Serial.printf("[PESO] %.1f g (crudo %ld) · HC-SR04 %.1f cm\n",
      fmaxf(0, weight), raw, currentDistanceCm);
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
  pinMode(HC_SR04_TRIG_PIN, OUTPUT);
  pinMode(HC_SR04_ECHO_PIN, INPUT);
  digitalWrite(HC_SR04_TRIG_PIN, LOW);

  Wire.begin(OLED_SDA_PIN, OLED_SCL_PIN);
  oledReady = display.begin(SSD1306_SWITCHCAPVCC, OLED_I2C_ADDRESS);
  if (!oledReady) {
    Serial.println("[OLED] No detectada en 0x3C. Verifica SDA=21 y SCL=22.");
  }

  Serial.println();
  Serial.println("============================================");
  Serial.println(" STOCKIA · Sensor de peso real (ESP32+HX711)");
  Serial.println("============================================");

  loadCalibration();
  validateConfiguration();
  scale.begin(HX711_DOUT_PIN, HX711_SCK_PIN);
  scale.set_gain(128); // Canal A, ganancia 128.
  if (!waitForHx711(HX711_READY_TIMEOUT_MS)) {
    Serial.printf("[HX711] No responde tras %lu ms. DOUT GPIO %d=%s. Verifica cableado y alimentacion.\n",
      HX711_READY_TIMEOUT_MS, HX711_DOUT_PIN,
      digitalRead(HX711_DOUT_PIN) == LOW ? "LOW" : "HIGH");
  } else {
    Serial.println("[HX711] Listo.");
  }
  if (!calibrationValid) {
    Serial.println("[CAL] No se enviarán pesos hasta completar t (repisa vacía) y c<peso_conocido>.");
  }

  WiFi.mode(WIFI_STA);
  WiFi.setSleep(false);
  WiFi.setAutoReconnect(true);
  if (wifiConfigReady) WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  lastWifiAttemptAt = millis();
  configureTime();
}

void loop() {
  handleSerialCommand();
  connectWiFi();
  updateLed();
  updateUltrasonicMotion();
  reportHx711Status();

  if (scale.is_ready()) {
    float weight;
    long raw;
    if (readWeightGrams(weight, raw)) {
      currentWeightG = weight;
      bool motion = false;

      if (lastMeasuredWeight >= 0 && fabs(weight - lastMeasuredWeight) >= MOTION_DELTA_G) {
        motion = true;
      }
      motion = motion || pendingMotion;
      pendingMotion = pendingMotion || motion;
      lastMeasuredWeight = weight;

      const bool firstReading = lastSentWeight < 0;
      const bool changedEnough = fabs(weight - lastSentWeight) >= MIN_SEND_DELTA_G;
      const bool heartbeat = millis() - lastSendAt >= HEARTBEAT_MS;

      if (wifiConfigReady && sensorConfigReady
          && (firstReading || changedEnough || heartbeat || pendingSend || pendingMotion)) {
        if (millis() - lastHttpAttemptAt >= HTTP_RETRY_MS) {
          lastHttpAttemptAt = millis();
          const unsigned long requestStartedAt = millis();
          if (postReading(weight, motion)) {
            lastHttpElapsedMs = millis() - requestStartedAt;
            Serial.printf("[HTTP] Latencia POST: %lu ms\n", lastHttpElapsedMs);
            lastSentWeight = weight;
            lastSendAt = millis();
            pendingSend = false;
            pendingMotion = false;
          } else {
            lastHttpElapsedMs = millis() - requestStartedAt;
            Serial.printf("[HTTP] Reintento pendiente tras %lu ms.\n", lastHttpElapsedMs);
            pendingSend = true; // Reintenta después del intervalo de espera.
          }
        }
      }
    }
  }

  updateDisplay();
  // Mantiene el ciclo ágil sin saturar el HX711 ni la red.
  delay(50);
}
