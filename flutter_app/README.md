# Stockia Mobile (Flutter · Android)

App de alertas de stock y avisos a proveedores de Stockia. Consume la misma API
del panel web y muestra notificaciones locales cuando una repisa se agota o baja
del mínimo, incluso con la app cerrada (WorkManager cada ~15 minutos).

## Requisitos

- Flutter 3.50 o superior ([instalar](https://docs.flutter.dev/get-started/install/windows/mobile))
- Android Studio con SDK 36 y Java 17/21
- Un dispositivo o emulador Android 7.0+ (API 24)

## Abrir en Android Studio

1. Abre Android Studio → **File → Open**.
2. Selecciona la carpeta `flutter_app/`.
3. Espera a que Gradle sincronice y ejecuta `flutter pub get` si hace falta.
4. Conecta un teléfono por USB (depuración activada) o inicia un AVD.
5. Pulsa **Run** (`Shift+F10`).

Desde terminal:

```powershell
cd flutter_app
flutter pub get
flutter run
```

## Servidor

Por defecto la app apunta a producción:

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
- Para producción debe ser una URL HTTPS.

## Notificaciones

- Al entrar por primera vez, Android pedirá permiso de notificaciones.
- La app guarda una línea base del inventario para no avisar de todo al instalar.
- Después avisa cuando una repisa pasa a **Stock bajo** o **Agotado**.
- El trabajador en segundo plano revisa cada ~15 minutos con WorkManager.
- Con la app abierta también se actualiza cada 25 segundos.

## Compilar el APK de entrega

```powershell
flutter build apk --release
```

El archivo queda en:

```
flutter_app/build/app/outputs/flutter-apk/app-release.apk
```

Para instalarlo en un teléfono conectado:

```powershell
adb install -r flutter_app/build/app/outputs/flutter-apk/app-release.apk
```

## Estructura

```
lib/
  main.dart                 Entrada y arranque
  app_state.dart            Sesión, datos, polling y acciones
  core/                     Configuración, tema y formatos
  models/                   Modelos de la API
  services/                 HTTP, sesión, notificaciones y WorkManager
  screens/                  Login, inicio, stock, proveedores y actividad
  widgets/                  Tarjetas, formularios y aviso al proveedor
```

## Flujo de aviso al proveedor

1. En una tarjeta de stock pulsa **Avisar al proveedor**.
2. Revisa o edita el mensaje.
3. Elige **Solo registrar**, **Correo** o **WhatsApp**.
4. El aviso queda en el historial y se abre la app correspondiente con el
   mensaje listo para enviar.
