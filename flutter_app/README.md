# Stockia Mobile (Flutter · Android)

App de alertas de stock y avisos a proveedores de Stockia. Consume la misma API
del panel web y muestra notificaciones locales cuando una repisa se agota o baja
del mínimo, incluso con la app cerrada (WorkManager cada ~15 minutos).

## Requisitos

- Flutter 3.50 o superior.
- Android Studio 2025.3 (Panda) o superior.
- SDK de Android 36 y JDK 21 (Android Studio incluye el JBR 21).
- Un dispositivo o emulador Android 7.0+ (API 24).

En este equipo:

- Flutter: `C:\Users\Usuario\flutter-sdk\flutter`
- Android SDK: `C:\Users\Usuario\AppData\Local\Android\Sdk`
- Android Studio: `C:\Program Files\Android\Android Studio`

## Abrir en Android Studio (paso a paso)

1. Instala el plugin de Flutter: **Settings → Plugins → Marketplace**, busca
   **Flutter** e instálalo. Android Studio instalará también **Dart**.
   Sin este plugin la carpeta se abre, pero no aparece el botón **Run** de
   Flutter ni funcionan la depuración ni el hot reload.
2. Configura el SDK de Flutter: **Settings → Languages & Frameworks → Flutter**
   y pon la ruta `C:\Users\Usuario\flutter-sdk\flutter`.
3. Comprueba el JDK de Gradle: **Settings → Build, Execution, Deployment →
   Build Tools → Gradle → Gradle JDK** debe ser el **JBR 21** que trae Android
   Studio.
4. Abre **File → Open** y selecciona la carpeta `flutter_app/`, **no**
   `flutter_app/android/`. La raíz correcta es la que contiene `pubspec.yaml`.
5. Espera la sincronización de Gradle. Si hace falta, ejecuta **Pub get**.
6. Conecta un teléfono con depuración USB o inicia un AVD.
7. Pulsa **Run** (`Shift+F10`). Elige el dispositivo y el archivo
   `lib/main.dart`.

Desde terminal:

```powershell
cd flutter_app
flutter pub get
flutter run
```

Para comprobar que la variante de Android Studio compila:

```powershell
flutter build apk --debug
```

## Servidor

Por defecto la app apunta a producción por HTTPS:

```
https://estant-inteligente.vercel.app
```

Puedes cambiarlo desde la pantalla de acceso, en **Servidor**, o al compilar:

```powershell
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3001
```

- `10.0.2.2` es tu PC visto desde el emulador Android.
- En un teléfono físico usa la IP local de tu PC, por ejemplo
  `http://192.168.1.50:3001`, y arranca el servidor con `npm start`.
- Las builds **debug** y **profile** permiten HTTP para el servidor local.
- La build **release** solo permite HTTPS; es la configuración recomendada para
  producción.

## Asistente de IA

La pestaña **IA** responde en español usando el inventario real: repisas,
alertas, productos e historial de mensajes a proveedores. La consulta pasa por
el backend (`POST /api/ai/chat`), que guarda la clave de Groq en el servidor y
nunca la expone en la app.

1. Crea una clave en https://console.groq.com/keys.
2. En local, agrégala a `.env` como `GROQ_API_KEY=...` y arranca `npm start`.
3. En Vercel, agrégala en **Settings → Environment Variables** y vuelve a
   desplegar.
4. Si el backend todavía no tiene la clave, puedes compilar el APK con un
   respaldo directo (la clave queda dentro del APK, no la subas al repo):

   ```powershell
   flutter build apk --release --dart-define=GROQ_API_KEY=...
   ```

El modelo se cambia con `GROQ_MODEL` (por defecto `openai/gpt-oss-120b`).
Nunca subas `.env` ni la clave al repositorio.

## Notificaciones

- Al entrar por primera vez, Android pedirá permiso de notificaciones.
- La app guarda una línea base del inventario para no avisar de todo al instalar.
- Después avisa cuando una repisa pasa a **Stock bajo** o **Agotado**.
- El trabajador en segundo plano revisa cada ~15 minutos con WorkManager.
- Con la app abierta también se actualiza cada 25 segundos.
- En teléfonos Xiaomi, Huawei, OPPO o Samsung puede ser necesario permitir la
  ejecución en segundo plano o desactivar la optimización de batería para que
  WorkManager sea puntual. La app sigue funcionando aunque el sistema tarde.

## Compilar el APK de entrega

```powershell
flutter build apk --release
```

El archivo queda en:

```
flutter_app/build/app/outputs/flutter-apk/app-release.apk
```

Para un APK más liviano por arquitectura:

```powershell
flutter build apk --release --split-per-abi
```

Para Play Store se recomienda un App Bundle:

```powershell
flutter build appbundle --release
```

El APK de entrega usa la clave de depuración de Android para poder instalarse
directamente. Para publicar en Play Store debes crear un keystore propio y
configurar `android/key.properties`; no subas el keystore al repositorio.

Para instalarlo en un teléfono conectado:

```powershell
adb install -r flutter_app/build/app/outputs/flutter-apk/app-release.apk
```

## Configuración Android del proyecto

- Paquete: `com.stockia.app`; `minSdk` 24, `targetSdk` 36, `compileSdk` 36.
- Java/Kotlin 17 con desugaring para las APIs modernas de notificaciones.
- Icono adaptativo (Android 8+) y `roundIcon` para lanzadores que lo usan.
- Respaldos desactivados: la cookie de sesión no se copia a otro dispositivo.
- AGP 9.1.1 y Kotlin 2.4.20: es la combinación soportada por Android Studio
  Panda 3. Los plugins Flutter compilan en su propio directorio y solo la app
  usa `flutter_app/build`, evitando el error "different roots" en Windows.
- `gradle.properties` usa 4 GB para Gradle, adecuado para equipos de 14 GB con
  Android Studio y emulador abiertos.
- En Windows se desactiva la caché incremental de Kotlin
  (`kotlin.incremental=false`) para evitar bloqueos de archivos entre módulos.
  En macOS/Linux puedes activarla.
- `android/local.properties` es específico de cada equipo y está ignorado por
  Git; Android Studio lo regenera.

### Si Gradle no sincroniza

1. Verifica **Gradle JDK = JBR 21**.
2. Cierra Android Studio y ejecuta `flutter clean` dentro de `flutter_app/`.
3. Abre de nuevo `flutter_app/` y deja que Gradle descargue lo que falte.
4. Si `flutter doctor` avisa que faltan `cmdline-tools`, instálalos desde
   **SDK Manager → SDK Tools → Android SDK Command-line Tools**. No es
   obligatorio para compilar desde Android Studio, pero deja el entorno limpio.

## Estructura

```
lib/
  main.dart                 Entrada y arranque
  app_state.dart            Sesión, datos, polling y acciones
  core/                     Configuración, tema y formatos
  models/                   Modelos de la API
  services/                 HTTP, sesión, notificaciones y WorkManager
  screens/                  Login, inicio, stock, proveedores, actividad e IA
  widgets/                  Tarjetas, formularios y aviso al proveedor
android/                    Proyecto Android (Gradle, manifiesto, iconos)
```

## Flujo de aviso al proveedor

1. En una tarjeta de stock pulsa **Avisar al proveedor**.
2. Revisa o edita el mensaje.
3. Elige **Solo registrar**, **Correo** o **WhatsApp**.
4. El aviso queda en el historial y se abre la app correspondiente con el
   mensaje listo para enviar.

## Verificación rápida

```powershell
cd flutter_app
flutter analyze
flutter test
flutter build apk --debug
```
