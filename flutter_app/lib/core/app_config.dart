class AppConfig {
  AppConfig._();

  /// Servidor de producción. Se puede cambiar desde la pantalla de acceso o
  /// al compilar con: --dart-define=API_BASE_URL=http://192.168.1.50:3001
  static const String defaultBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://estant-inteligente.vercel.app',
  );

  /// Clave opcional de Groq para el respaldo directo desde la app.
  /// Se inyecta solo al compilar (nunca se guarda en el repositorio):
  /// --dart-define=GROQ_API_KEY=gsk_...
  /// Lo normal es que la IA pase por el backend, que guarda la clave segura.
  static const String groqApiKey = String.fromEnvironment('GROQ_API_KEY');

  static String normalizeBaseUrl(String value) {
    var url = value.trim();
    if (url.isEmpty) return defaultBaseUrl;
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      url = 'https://$url';
    }
    while (url.endsWith('/')) {
      url = url.substring(0, url.length - 1);
    }
    if (url.endsWith('/api')) url = url.substring(0, url.length - 4);
    if (url.endsWith('/app')) url = url.substring(0, url.length - 4);
    return url;
  }

  static String? validateBaseUrl(String value) {
    final normalized = normalizeBaseUrl(value);
    final uri = Uri.tryParse(normalized);
    if (uri == null || uri.host.isEmpty) {
      return 'Escribe una dirección válida, por ejemplo https://tu-dominio.com';
    }
    if (uri.scheme != 'http' && uri.scheme != 'https') {
      return 'La dirección debe empezar con http:// o https://';
    }
    return null;
  }
}
