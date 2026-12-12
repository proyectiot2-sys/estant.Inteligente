import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import '../core/app_config.dart';
import '../models/models.dart';
import 'api_client.dart';

/// Asistente de inventario. Primero intenta el endpoint propio del backend
/// (`/api/ai/chat`), que guarda la clave de Groq en el servidor. Si el
/// backend no tiene la IA configurada, usa el respaldo directo únicamente
/// cuando la clave se inyectó al compilar con --dart-define=GROQ_API_KEY.
class AIService {
  AIService(this._api);

  final ApiClient? _api;
  bool _backendAvailable = true;

  static const String _groqUrl =
      'https://api.groq.com/openai/v1/chat/completions';
  static const String _groqModel = 'openai/gpt-oss-120b';

  Future<String> askAssistant({
    required String question,
    required List<SupplierMessage> messages,
    required List<Shelf> shelves,
    required List<Product> products,
    required List<StockAlert> alerts,
  }) async {
    final cleanQuestion = question.trim();
    if (cleanQuestion.isEmpty) {
      throw const ApiException('Escribe una pregunta para la IA.');
    }
    if (cleanQuestion.length > 2000) {
      throw const ApiException(
        'La pregunta es demasiado larga. Resúmela en menos de 2000 caracteres.',
      );
    }

    final context = _buildContext(messages, shelves, products, alerts);

    if (_api != null && _backendAvailable) {
      try {
        final data = await _api.post('/ai/chat', {
          'question': cleanQuestion,
          'context': context,
        });
        final answer = data['answer'];
        if (answer is String && answer.trim().isNotEmpty) {
          return answer.trim();
        }
      } on ApiException catch (error) {
        if (error.status == 401) rethrow;
        if (error.status == 429) rethrow;
        if (error.status == 404 || error.status == 503) {
          // El backend todavía no tiene la clave/configuración: se usa el
          // respaldo directo sin volver a intentar en cada pregunta.
          _backendAvailable = false;
        } else if (AppConfig.groqApiKey.isEmpty) {
          rethrow;
        }
      }
    }

    return _askGroqDirect(cleanQuestion, context);
  }

  Future<String> _askGroqDirect(String question, String context) async {
    final apiKey = AppConfig.groqApiKey;
    if (apiKey.isEmpty) {
      throw const ApiException(
        'La IA no está configurada. Pide al administrador que active GROQ_API_KEY en el servidor.',
      );
    }

    http.Response response;
    try {
      response = await http
          .post(
            Uri.parse(_groqUrl),
            headers: {
              'Authorization': 'Bearer $apiKey',
              'Content-Type': 'application/json',
            },
            body: jsonEncode({
              'model': _groqModel,
              'temperature': 0.2,
              'max_tokens': 900,
              'messages': [
                {'role': 'system', 'content': _systemPrompt(context)},
                {'role': 'user', 'content': question},
              ],
            }),
          )
          .timeout(const Duration(seconds: 45));
    } on TimeoutException {
      throw const ApiException(
        'La IA tardó demasiado en responder. Intenta de nuevo.',
      );
    } catch (_) {
      throw const ApiException(
        'No se pudo conectar con el servicio de IA. Revisa tu internet.',
      );
    }

    if (response.statusCode == 200) {
      final data = jsonDecode(utf8.decode(response.bodyBytes));
      final choices = data is Map ? data['choices'] : null;
      final first = choices is List && choices.isNotEmpty ? choices.first : null;
      final message = first is Map ? first['message'] : null;
      final answer = message is Map ? message['content'] : null;
      if (answer is String && answer.trim().isNotEmpty) return answer.trim();
      throw const ApiException('La IA devolvió una respuesta vacía.');
    }

    if (response.statusCode == 401 || response.statusCode == 403) {
      throw const ApiException(
        'La clave de IA no es válida. Pide al administrador que la actualice.',
      );
    }
    if (response.statusCode == 404) {
      throw const ApiException(
        'El modelo de IA ya no está disponible. Pide al administrador que lo actualice.',
      );
    }
    if (response.statusCode == 429) {
      throw const ApiException(
        'La IA está recibiendo muchas consultas. Intenta en unos segundos.',
      );
    }
    throw ApiException(
      'La IA no pudo responder (Error ${response.statusCode}).',
      response.statusCode,
    );
  }

  String _systemPrompt(String context) {
    final data = context.isEmpty
        ? 'Sin datos disponibles en este momento.'
        : context;
    return '''Eres Stockia IA, el asistente experto en inventarios de la app Stockia.
DATOS REALES DE LA APP:
$data

INSTRUCCIONES:
- Responde siempre en español, de forma breve, directa y útil.
- Usa únicamente los datos anteriores; si no alcanzan, dilo con claridad.
- Si preguntan cuántas veces se habló con un proveedor, cuenta los mensajes del historial.
- Si piden un reporte, resume stock bajo, alertas recientes y acciones sugeridas.''';
  }

  String _buildContext(
    List<SupplierMessage> messages,
    List<Shelf> shelves,
    List<Product> products,
    List<StockAlert> alerts,
  ) {
    final buffer = StringBuffer();
    buffer.writeln('PRODUCTOS REGISTRADOS: ${products.length}');

    buffer.writeln('\nHISTORIAL DE PROVEEDORES:');
    final recentMessages = messages.take(60).toList();
    if (recentMessages.isEmpty) {
      buffer.writeln('- Sin mensajes registrados.');
    } else {
      for (final message in recentMessages) {
        buffer.writeln(
          '- A ${message.supplierName} el ${message.createdAt}: ${message.message}',
        );
      }
    }

    buffer.writeln('\nESTADO DE STOCK:');
    if (shelves.isEmpty) {
      buffer.writeln('- Sin repisas registradas.');
    } else {
      for (final shelf in shelves) {
        buffer.writeln(
          '- ${shelf.productName}: ${shelf.quantity}/${shelf.capacity} (${shelf.status})',
        );
      }
    }

    buffer.writeln('\nALERTAS RECIENTES:');
    final recentAlerts = alerts.take(20).toList();
    if (recentAlerts.isEmpty) {
      buffer.writeln('- Sin alertas registradas.');
    } else {
      for (final alert in recentAlerts) {
        buffer.writeln(
          '- ${alert.title}${alert.read ? ' (leída)' : ' (sin leer)'} (${alert.createdAt})',
        );
      }
    }

    final context = buffer.toString();
    return context.length <= 11500 ? context : context.substring(0, 11500);
  }
}
