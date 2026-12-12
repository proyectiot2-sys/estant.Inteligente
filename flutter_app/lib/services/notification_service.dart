import 'dart:convert';

import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/models.dart';

class NotificationService {
  NotificationService._();

  static final NotificationService instance = NotificationService._();
  static const String _statusesKey = 'last_shelf_statuses';

  final FlutterLocalNotificationsPlugin _plugin =
      FlutterLocalNotificationsPlugin();
  bool _initialized = false;

  Future<void> initialize() async {
    if (_initialized) return;
    const android = AndroidInitializationSettings('ic_stat_stockia');
    const settings = InitializationSettings(android: android);
    await _plugin.initialize(settings);
    _initialized = true;
  }

  Future<bool> requestPermission() async {
    await initialize();
    final android = _plugin.resolvePlatformSpecificImplementation<
        AndroidFlutterLocalNotificationsPlugin>();
    final result = await android?.requestNotificationsPermission();
    return result ?? true;
  }

  Future<bool> areEnabled() async {
    await initialize();
    final android = _plugin.resolvePlatformSpecificImplementation<
        AndroidFlutterLocalNotificationsPlugin>();
    return await android?.areNotificationsEnabled() ?? false;
  }

  Future<void> show({
    required int id,
    required String title,
    required String body,
    String? payload,
  }) async {
    await initialize();
    const details = NotificationDetails(
      android: AndroidNotificationDetails(
        'stock_alerts',
        'Alertas de stock',
        channelDescription:
            'Avisos cuando un producto baja del mínimo o se agota.',
        icon: 'ic_stat_stockia',
        importance: Importance.max,
        priority: Priority.max,
        playSound: true,
        // Configuramos para usar un sonido personalizado llamado 'whatsapp_tone'
        // El usuario debe colocar el archivo whatsapp_tone.mp3 en android/app/src/main/res/raw/
        sound: RawResourceAndroidNotificationSound('whatsapp_tone'),
        enableVibration: true,
        category: AndroidNotificationCategory.message,
      ),
    );
    await _plugin.show(id, title, body, details, payload: payload);
  }

  /// Compara el estado actual con el último guardado y muestra una
  /// notificación por cada repisa que acaba de entrar en alerta.
  Future<List<Shelf>> checkAndNotify(
    List<Shelf> shelves,
    SharedPreferences prefs,
  ) async {
    Map<String, dynamic> previous = <String, dynamic>{};
    final raw = prefs.getString(_statusesKey);
    if (raw != null) {
      try {
        final decoded = jsonDecode(raw);
        if (decoded is Map) previous = Map<String, dynamic>.from(decoded);
      } catch (_) {
        previous = <String, dynamic>{};
      }
    }

    final current = <String, String>{
      for (final shelf in shelves) shelf.id: shelf.status,
    };

    // La primera carga solo guarda la línea base para no avisar de todo
    // el inventario existente al instalar la app.
    if (previous.isEmpty) {
      await prefs.setString(_statusesKey, jsonEncode(current));
      return const <Shelf>[];
    }

    final changed = <Shelf>[];
    for (final shelf in shelves) {
      final old = previous[shelf.id]?.toString();
      if (old == null) continue;
      final becameCritical = old == 'ok' && shelf.status != 'ok';
      final becameEmpty = old != 'empty' && shelf.status == 'empty';
      if (becameCritical || becameEmpty) changed.add(shelf);
    }

    await prefs.setString(_statusesKey, jsonEncode(current));

    for (final shelf in changed.take(5)) {
      await show(
        id: shelf.id.hashCode & 0x7fffffff,
        title: shelf.status == 'empty'
            ? 'Se agotó ${shelf.productName}'
            : 'Stock bajo: ${shelf.productName}',
        body:
            '${shelf.name}: ${shelf.quantity} unidades (mínimo ${shelf.minStock}).',
        payload: shelf.id,
      );
    }
    return changed;
  }

  Future<void> resetSnapshot(SharedPreferences prefs) async {
    await prefs.remove(_statusesKey);
  }
}
