import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'core/app_config.dart';
import 'models/models.dart';
import 'services/api_client.dart';
import 'services/auth_store.dart';
import 'services/background_worker.dart';
import 'services/notification_service.dart';

class AppState extends ChangeNotifier {
  final AuthStore _store = AuthStore();
  ApiClient? _api;
  SharedPreferences? _prefs;
  Timer? _timer;

  AppUser? user;
  AppSettings settings = const AppSettings();
  String baseUrl = AppConfig.defaultBaseUrl;
  List<Shelf> shelves = <Shelf>[];
  List<Product> products = <Product>[];
  List<Supplier> suppliers = <Supplier>[];
  List<SupplierMessage> messages = <SupplierMessage>[];
  List<StockAlert> alerts = <StockAlert>[];
  bool booting = true;
  bool loading = false;
  bool refreshing = false;
  bool notificationsEnabled = false;
  String? error;

  bool get isLoggedIn => user != null;
  bool get canEdit => user?.canEdit ?? false;
  ApiClient? get apiClient => _api;
  int get attentionCount => shelves.where((shelf) => shelf.status != 'ok').length;
  int get emptyCount => shelves.where((shelf) => shelf.status == 'empty').length;
  int get withoutSupplier => shelves
      .where((shelf) => shelf.status != 'ok' && shelf.supplier == null)
      .length;
  int get unreadAlerts => alerts.where((alert) => !alert.read).length;

  List<Shelf> get attentionShelves {
    const order = {'empty': 0, 'anomaly': 1, 'low': 2, 'ok': 3};
    final result = shelves.where((shelf) => shelf.status != 'ok').toList();
    result.sort((a, b) {
      final byStatus = (order[a.status] ?? 9).compareTo(order[b.status] ?? 9);
      if (byStatus != 0) return byStatus;
      final aFill = a.quantity / (a.capacity <= 0 ? 1 : a.capacity);
      final bFill = b.quantity / (b.capacity <= 0 ? 1 : b.capacity);
      return aFill.compareTo(bFill);
    });
    return result;
  }

  SupplierMessage? lastMessageFor(String shelfId) {
    for (final message in messages) {
      if (message.shelfId == shelfId) return message;
    }
    return null;
  }

  Future<void> bootstrap() async {
    _prefs = await SharedPreferences.getInstance();
    baseUrl = AppConfig.normalizeBaseUrl(
      _prefs!.getString(AuthStore.baseUrlKey) ?? AppConfig.defaultBaseUrl,
    );
    _api = ApiClient(baseUrl: baseUrl);

    try {
      notificationsEnabled = await NotificationService.instance.areEnabled();
    } catch (_) {
      notificationsEnabled = false;
    }

    final cookie = _prefs!.getString(AuthStore.cookieKey);
    if (cookie != null && cookie.isNotEmpty) {
      _api!.cookie = cookie;
      try {
        final data = await _api!.get('/auth/me');
        final rawUser = data['user'];
        if (rawUser is Map) {
          user = AppUser.fromJson(Map<String, dynamic>.from(rawUser));
          await _loadData();
          _startPolling();
          await scheduleStockChecks();
        } else {
          await _clearSession();
        }
      } on ApiException catch (err) {
        if (err.status == 401) {
          await _clearSession();
        } else {
          error = err.message;
        }
      } catch (_) {
        error = 'No se pudo conectar con el servidor.';
      }
    }

    booting = false;
    notifyListeners();
  }

  Future<bool> login(String email, String password) async {
    loading = true;
    error = null;
    notifyListeners();
    try {
      _api ??= ApiClient(baseUrl: baseUrl);
      final data = await _api!.post('/auth/login', {
        'email': email.trim(),
        'password': password,
      });
      final rawUser = data['user'];
      if (rawUser is! Map || _api!.cookie == null) {
        error = 'El servidor no devolvió una sesión válida.';
        return false;
      }
      user = AppUser.fromJson(Map<String, dynamic>.from(rawUser));
      await _store.saveSession(_api!.cookie!, user!);
      _prefs ??= await SharedPreferences.getInstance();
      await _prefs!.setString(AuthStore.baseUrlKey, baseUrl);
      await _prefs!.remove(AuthStore.statusesKey);

      await _loadData();
      _startPolling();
      await scheduleStockChecks();

      try {
        notificationsEnabled =
            await NotificationService.instance.requestPermission();
      } catch (_) {
        notificationsEnabled = false;
      }
      return true;
    } on ApiException catch (err) {
      error = err.message;
      return false;
    } catch (_) {
      error = 'No se pudo conectar con el servidor.';
      return false;
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> refresh({bool silent = false}) async {
    if (user == null) return;
    if (!silent) {
      refreshing = true;
      notifyListeners();
    }
    try {
      await _loadData();
      error = null;
    } on ApiException catch (err) {
      if (err.status == 401) {
        await _clearSession();
      } else {
        error = err.message;
      }
    } catch (_) {
      error = 'No se pudo actualizar la información.';
    } finally {
      refreshing = false;
      notifyListeners();
    }
  }

  Future<void> _loadData() async {
    final api = _api;
    if (api == null) throw const ApiException('No hay conexión configurada.');
    final results = await Future.wait<Map<String, dynamic>>([
      api.get('/dashboard'),
      api.get('/products'),
      api.get('/suppliers'),
      api.get('/alerts'),
      api.get('/supplier-messages'),
      api.get('/settings'),
    ]);

    shelves = _parseList(results[0], 'shelves', Shelf.fromJson);
    products = _parseList(results[1], 'products', Product.fromJson);
    suppliers = _parseList(results[2], 'suppliers', Supplier.fromJson);
    alerts = _parseList(results[3], 'alerts', StockAlert.fromJson);
    messages = _parseList(results[4], 'messages', SupplierMessage.fromJson);
    final rawSettings = results[5]['settings'];
    if (rawSettings is Map) {
      settings = AppSettings.fromJson(Map<String, dynamic>.from(rawSettings));
    }

    if (_prefs != null) {
      await NotificationService.instance.checkAndNotify(shelves, _prefs!);
    }
    notifyListeners();
  }

  List<T> _parseList<T>(
    Map<String, dynamic> data,
    String key,
    T Function(Map<String, dynamic>) fromJson,
  ) {
    final raw = data[key];
    if (raw is! List) return <T>[];
    return raw
        .whereType<Map>()
        .map((item) => fromJson(Map<String, dynamic>.from(item)))
        .toList();
  }

  void _startPolling() {
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(seconds: 25), (_) {
      refresh(silent: true);
    });
  }

  Future<bool> enableNotifications() async {
    try {
      final granted = await NotificationService.instance.requestPermission();
      notificationsEnabled =
          granted || await NotificationService.instance.areEnabled();
    } catch (_) {
      notificationsEnabled = false;
    }
    notifyListeners();
    return notificationsEnabled;
  }

  Future<String?> updateBaseUrl(String value) async {
    final validation = AppConfig.validateBaseUrl(value);
    if (validation != null) return validation;
    final normalized = AppConfig.normalizeBaseUrl(value);
    if (normalized == baseUrl) return null;

    if (user != null) {
      try {
        await _api?.post('/auth/logout');
      } catch (_) {
        // La sesión local se limpia igualmente.
      }
    }
    await _clearSession();
    baseUrl = normalized;
    _api?.dispose();
    _api = ApiClient(baseUrl: baseUrl);
    _prefs ??= await SharedPreferences.getInstance();
    await _prefs!.setString(AuthStore.baseUrlKey, baseUrl);
    notifyListeners();
    return null;
  }

  Future<void> logout() async {
    try {
      await _api?.post('/auth/logout');
    } catch (_) {
      // Aunque falle la red, la sesión local se cierra.
    }
    await _clearSession();
    notifyListeners();
  }

  Future<void> _clearSession() async {
    _timer?.cancel();
    _timer = null;
    user = null;
    shelves = <Shelf>[];
    products = <Product>[];
    suppliers = <Supplier>[];
    messages = <SupplierMessage>[];
    alerts = <StockAlert>[];
    error = null;
    notificationsEnabled = false;
    _api?.cookie = null;
    await _store.clearSession();
    await cancelStockChecks();
  }

  Future<SupplierMessageResult> sendSupplierMessage(
    Shelf shelf,
    String channel,
    String message,
  ) async {
    final api = _api;
    if (api == null) throw const ApiException('No hay conexión configurada.');
    final body = <String, dynamic>{'channel': channel};
    if (message.trim().isNotEmpty) body['message'] = message.trim();
    final data = await api.post('/shelves/${shelf.id}/supplier-message', body);
    await refresh(silent: true);
    return SupplierMessageResult.fromJson(data);
  }

  Future<void> assignSupplier(Product product, String? supplierId) async {
    final api = _api;
    if (api == null) throw const ApiException('No hay conexión configurada.');
    await api.put('/products/${product.id}', {
      'name': product.name,
      'sku': product.sku,
      'category': product.category,
      'unitWeight': product.unitWeight,
      'description': product.description,
      'supplierId': supplierId,
    });
    await refresh(silent: true);
  }

  Future<Supplier> saveSupplier({
    String? id,
    required String name,
    required String contactName,
    required String email,
    required String phone,
    required String notes,
  }) async {
    final api = _api;
    if (api == null) throw const ApiException('No hay conexión configurada.');
    final body = <String, dynamic>{
      'name': name,
      'contactName': contactName,
      'email': email,
      'phone': phone,
      'notes': notes,
    };
    final data =
        id == null ? await api.post('/suppliers', body) : await api.put('/suppliers/$id', body);
    await refresh(silent: true);
    final raw = data['supplier'];
    if (raw is Map) {
      return Supplier.fromJson(Map<String, dynamic>.from(raw));
    }
    throw const ApiException('El servidor no devolvió el proveedor guardado.');
  }

  Future<void> deleteSupplier(String id) async {
    final api = _api;
    if (api == null) throw const ApiException('No hay conexión configurada.');
    await api.delete('/suppliers/$id');
    await refresh(silent: true);
  }

  Future<void> markAllAlertsRead() async {
    final api = _api;
    if (api == null) throw const ApiException('No hay conexión configurada.');
    await api.post('/alerts/read-all');
    await refresh(silent: true);
  }

  Future<void> markAlertRead(String id) async {
    final api = _api;
    if (api == null) throw const ApiException('No hay conexión configurada.');
    await api.put('/alerts/$id/read');
    await refresh(silent: true);
  }

  @override
  void dispose() {
    _timer?.cancel();
    _api?.dispose();
    super.dispose();
  }
}
