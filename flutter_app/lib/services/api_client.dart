import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import '../core/app_config.dart';

class ApiException implements Exception {
  const ApiException(this.message, [this.status = 0]);

  final String message;
  final int status;

  @override
  String toString() => message;
}

class ApiClient {
  ApiClient({required String baseUrl, this.cookie})
      : baseUrl = AppConfig.normalizeBaseUrl(baseUrl);

  String baseUrl;
  String? cookie;
  final http.Client _client = http.Client();

  Uri _uri(String path) => Uri.parse('$baseUrl/api$path');

  Future<Map<String, dynamic>> get(String path) => _request('GET', path);

  Future<Map<String, dynamic>> post(String path, [Object? body]) =>
      _request('POST', path, body: body);

  Future<Map<String, dynamic>> put(String path, [Object? body]) =>
      _request('PUT', path, body: body);

  Future<Map<String, dynamic>> delete(String path) => _request('DELETE', path);

  Future<Map<String, dynamic>> _request(
    String method,
    String path, {
    Object? body,
  }) async {
    final request = http.Request(method, _uri(path));
    request.headers['Accept'] = 'application/json';
    if (body != null) {
      request.headers['Content-Type'] = 'application/json';
      request.body = jsonEncode(body);
    }
    if (cookie != null && cookie!.isNotEmpty) {
      request.headers['Cookie'] = cookie!;
    }

    http.Response response;
    try {
      final streamed = await _client
          .send(request)
          .timeout(const Duration(seconds: 25));
      response = await http.Response.fromStream(streamed);
    } on TimeoutException {
      throw const ApiException(
        'El servidor tardó demasiado en responder. Revisa tu conexión.',
      );
    } on http.ClientException {
      throw const ApiException(
        'No se pudo conectar con el servidor. Revisa la dirección y tu internet.',
      );
    } on FormatException {
      throw const ApiException('La dirección del servidor no es válida.');
    } catch (_) {
      throw const ApiException(
        'No se pudo conectar con el servidor. Revisa la dirección y tu internet.',
      );
    }

    _captureCookie(response);
    final data = _decode(response.body);
    if (response.statusCode == 401) {
      throw ApiException(
        data['error']?.toString() ?? 'Tu sesión expiró. Inicia sesión de nuevo.',
        401,
      );
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        data['error']?.toString() ?? 'Error del servidor (${response.statusCode}).',
        response.statusCode,
      );
    }
    return data;
  }

  void _captureCookie(http.Response response) {
    final header =
        response.headers['set-cookie'] ?? response.headers['Set-Cookie'];
    if (header == null) return;
    final match =
        RegExp(r'stockia_session=([a-f0-9]{64})').firstMatch(header);
    if (match != null) {
      cookie = 'stockia_session=${match.group(1)}';
    }
  }

  Map<String, dynamic> _decode(String body) {
    if (body.trim().isEmpty) return <String, dynamic>{};
    try {
      final decoded = jsonDecode(body);
      if (decoded is Map<String, dynamic>) return decoded;
      if (decoded is Map) return Map<String, dynamic>.from(decoded);
    } catch (_) {
      // The caller receives a readable error below.
    }
    return <String, dynamic>{
      'error': 'El servidor devolvió una respuesta no válida.',
    };
  }

  void dispose() {
    _client.close();
  }
}
