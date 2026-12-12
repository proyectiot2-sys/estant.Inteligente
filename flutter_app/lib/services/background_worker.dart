import 'dart:ui';

import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:workmanager/workmanager.dart';

import '../core/app_config.dart';
import '../models/models.dart';
import 'api_client.dart';
import 'auth_store.dart';
import 'notification_service.dart';

const String stockCheckTask = 'stockiaStockCheck';
const String stockCheckUnique = 'stockia-stock-check';

bool _workerInitialized = false;

@pragma('vm:entry-point')
void callbackDispatcher() {
  Workmanager().executeTask((task, inputData) async {
    WidgetsFlutterBinding.ensureInitialized();
    DartPluginRegistrant.ensureInitialized();
    try {
      final prefs = await SharedPreferences.getInstance();
      final cookie = prefs.getString(AuthStore.cookieKey);
      if (cookie == null || cookie.isEmpty) return true;

      final baseUrl =
          prefs.getString(AuthStore.baseUrlKey) ?? AppConfig.defaultBaseUrl;
      final api = ApiClient(baseUrl: baseUrl, cookie: cookie);
      final data = await api.get('/dashboard');
      final rawShelves = data['shelves'];
      final shelves = rawShelves is List
          ? rawShelves
              .whereType<Map>()
              .map((item) => Shelf.fromJson(Map<String, dynamic>.from(item)))
              .toList()
          : <Shelf>[];

      if (api.cookie != null && api.cookie != cookie) {
        await prefs.setString(AuthStore.cookieKey, api.cookie!);
      }

      await NotificationService.instance.initialize();
      await NotificationService.instance.checkAndNotify(shelves, prefs);
      api.dispose();
      return true;
    } on ApiException catch (err) {
      if (err.status == 401) {
        final prefs = await SharedPreferences.getInstance();
        await prefs.remove(AuthStore.cookieKey);
      }
      return true;
    } catch (_) {
      // WorkManager volverá a intentarlo en el siguiente intervalo.
      return true;
    }
  });
}

Future<void> scheduleStockChecks() async {
  if (!_workerInitialized) {
    await Workmanager().initialize(callbackDispatcher);
    _workerInitialized = true;
  }
  await Workmanager().registerPeriodicTask(
    stockCheckUnique,
    stockCheckTask,
    frequency: const Duration(minutes: 15),
    constraints: Constraints(networkType: NetworkType.connected),
  );
}

Future<void> cancelStockChecks() async {
  try {
    await Workmanager().cancelByUniqueName(stockCheckUnique);
  } catch (_) {
    // La tarea puede no existir todavía.
  }
}
