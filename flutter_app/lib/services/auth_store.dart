import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import '../models/models.dart';

class AuthStore {
  static const String cookieKey = 'session_cookie';
  static const String userKey = 'session_user';
  static const String baseUrlKey = 'api_base_url';
  static const String statusesKey = 'last_shelf_statuses';

  Future<SharedPreferences> get _prefs => SharedPreferences.getInstance();

  Future<String> loadBaseUrl(String fallback) async {
    final prefs = await _prefs;
    return prefs.getString(baseUrlKey) ?? fallback;
  }

  Future<void> saveBaseUrl(String value) async {
    final prefs = await _prefs;
    await prefs.setString(baseUrlKey, value);
  }

  Future<String?> loadCookie() async {
    final prefs = await _prefs;
    return prefs.getString(cookieKey);
  }

  Future<AppUser?> loadUser() async {
    final prefs = await _prefs;
    final raw = prefs.getString(userKey);
    if (raw == null) return null;
    try {
      final decoded = jsonDecode(raw);
      if (decoded is Map) {
        return AppUser.fromJson(Map<String, dynamic>.from(decoded));
      }
    } catch (_) {
      // Corrupt session data is cleared by the caller.
    }
    return null;
  }

  Future<void> saveSession(String cookie, AppUser user) async {
    final prefs = await _prefs;
    await prefs.setString(cookieKey, cookie);
    await prefs.setString(userKey, jsonEncode(user.toJson()));
  }

  Future<void> clearSession() async {
    final prefs = await _prefs;
    await prefs.remove(cookieKey);
    await prefs.remove(userKey);
    await prefs.remove(statusesKey);
  }
}
