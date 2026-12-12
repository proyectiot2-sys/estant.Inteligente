import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../app_state.dart';
import '../core/app_theme.dart';
import '../services/ai_service.dart';
import '../services/api_client.dart';

class AIAssistantScreen extends StatefulWidget {
  const AIAssistantScreen({super.key});

  @override
  State<AIAssistantScreen> createState() => _AIAssistantScreenState();
}

class _AIAssistantScreenState extends State<AIAssistantScreen> {
  final TextEditingController _controller = TextEditingController();
  final ScrollController _scrollController = ScrollController();
  final List<_ChatMessage> _history = <_ChatMessage>[];
  AIService? _service;
  ApiClient? _serviceClient;
  bool _thinking = false;

  @override
  void dispose() {
    _controller.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  Future<void> _ask([String? preset]) async {
    if (_thinking) return;
    final text = (preset ?? _controller.text).trim();
    if (text.isEmpty) return;

    final state = context.read<AppState>();
    final client = state.apiClient;
    if (client == null) {
      setState(() {
        _history.add(const _ChatMessage(
          role: 'assistant',
          text: 'Inicia sesión para usar el asistente de IA.',
          isError: true,
        ));
      });
      return;
    }
    if (_service == null || _serviceClient != client) {
      _serviceClient = client;
      _service = AIService(client);
    }

    setState(() {
      _history.add(_ChatMessage(role: 'user', text: text));
      _controller.clear();
      _thinking = true;
    });
    _scrollToEnd();

    try {
      final response = await _service!.askAssistant(
        question: text,
        messages: state.messages,
        shelves: state.shelves,
        products: state.products,
        alerts: state.alerts,
      );
      if (!mounted) return;
      setState(() {
        _history.add(_ChatMessage(role: 'assistant', text: response));
      });
    } on ApiException catch (error) {
      if (!mounted) return;
      setState(() {
        _history.add(_ChatMessage(
          role: 'assistant',
          text: error.message,
          isError: true,
        ));
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _history.add(const _ChatMessage(
          role: 'assistant',
          text: 'No se pudo consultar la IA. Revisa tu conexión e intenta de nuevo.',
          isError: true,
        ));
      });
    } finally {
      if (mounted) setState(() => _thinking = false);
      _scrollToEnd();
    }
  }

  void _scrollToEnd() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_scrollController.hasClients) return;
      _scrollController.animateTo(
        _scrollController.position.maxScrollExtent,
        duration: const Duration(milliseconds: 250),
        curve: Curves.easeOut,
      );
    });
  }

  void _sendReport() {
    _ask('Genera un reporte detallado del estado actual del inventario, '
        'las alertas recientes y qué debería reponer primero.');
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Asistente Stockia IA'),
        actions: [
          IconButton(
            icon: const Icon(Icons.description_outlined),
            tooltip: 'Generar reporte',
            onPressed: _thinking ? null : _sendReport,
          ),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: _history.isEmpty
                ? _EmptyState(onSuggestion: _ask)
                : ListView.builder(
                    controller: _scrollController,
                    padding: const EdgeInsets.all(16),
                    itemCount: _history.length,
                    itemBuilder: (context, index) {
                      return _ChatBubble(message: _history[index]);
                    },
                  ),
          ),
          if (_thinking)
            const Padding(
              padding: EdgeInsets.fromLTRB(16, 4, 16, 0),
              child: LinearProgressIndicator(minHeight: 2),
            ),
          Container(
            padding: const EdgeInsets.fromLTRB(12, 8, 8, 8),
            decoration: const BoxDecoration(
              color: Colors.white,
              border: Border(top: BorderSide(color: stockiaLine)),
            ),
            child: SafeArea(
              top: false,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Expanded(
                    child: TextField(
                      controller: _controller,
                      minLines: 1,
                      maxLines: 4,
                      maxLength: 2000,
                      textInputAction: TextInputAction.send,
                      buildCounter: (_, {required int currentLength, required bool isFocused, int? maxLength}) => null,
                      decoration: const InputDecoration(
                        hintText: 'Pregunta sobre proveedores, stock...',
                        border: InputBorder.none,
                        enabledBorder: InputBorder.none,
                        focusedBorder: InputBorder.none,
                      ),
                      onSubmitted: (_) => _ask(),
                    ),
                  ),
                  const SizedBox(width: 4),
                  IconButton.filled(
                    onPressed: _thinking ? null : _ask,
                    tooltip: 'Enviar',
                    icon: const Icon(Icons.send_rounded),
                    style: IconButton.styleFrom(
                      backgroundColor: stockiaPrimary,
                      foregroundColor: Colors.white,
                      disabledBackgroundColor: stockiaLine,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _ChatMessage {
  const _ChatMessage({
    required this.role,
    required this.text,
    this.isError = false,
  });

  final String role;
  final String text;
  final bool isError;
}

class _ChatBubble extends StatelessWidget {
  const _ChatBubble({required this.message});

  final _ChatMessage message;

  @override
  Widget build(BuildContext context) {
    final isUser = message.role == 'user';
    final background = isUser
        ? stockiaPrimary
        : message.isError
            ? const Color(0xFFFDECEC)
            : Colors.white;
    final foreground = isUser
        ? Colors.white
        : message.isError
            ? stockiaDanger
            : stockiaInk;

    return Align(
      alignment: isUser ? Alignment.centerRight : Alignment.centerLeft,
      child: Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
        constraints: const BoxConstraints(maxWidth: 520),
        decoration: BoxDecoration(
          color: background,
          borderRadius: BorderRadius.circular(16).copyWith(
            bottomRight: isUser ? Radius.zero : null,
            bottomLeft: isUser ? null : Radius.zero,
          ),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withOpacity(0.04),
              blurRadius: 5,
              offset: const Offset(0, 2),
            ),
          ],
        ),
        child: Text(
          message.text,
          style: TextStyle(color: foreground, fontSize: 14, height: 1.35),
        ),
      ),
    );
  }
}

class _EmptyState extends StatelessWidget {
  const _EmptyState({required this.onSuggestion});

  final ValueChanged<String> onSuggestion;

  static const List<String> _suggestions = <String>[
    '¿Qué debo reponer primero?',
    'Resume las alertas recientes',
    '¿A qué proveedores debo escribir?',
  ];

  @override
  Widget build(BuildContext context) {
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              width: 72,
              height: 72,
              decoration: BoxDecoration(
                color: stockiaPrimary.withOpacity(0.1),
                shape: BoxShape.circle,
              ),
              child: const Icon(
                Icons.auto_awesome_rounded,
                color: stockiaPrimary,
                size: 36,
              ),
            ),
            const SizedBox(height: 16),
            const Text(
              'Stockia IA',
              style: TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.w700,
                color: stockiaInk,
              ),
            ),
            const SizedBox(height: 6),
            const Text(
              'Consultá el estado real de tu inventario, '
              'los proveedores y las alertas.',
              textAlign: TextAlign.center,
              style: TextStyle(color: stockiaMuted, height: 1.4),
            ),
            const SizedBox(height: 20),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              alignment: WrapAlignment.center,
              children: [
                for (final suggestion in _suggestions)
                  ActionChip(
                    label: Text(suggestion),
                    onPressed: () => onSuggestion(suggestion),
                    backgroundColor: Colors.white,
                    side: const BorderSide(color: stockiaLine),
                    labelStyle: const TextStyle(
                      color: stockiaPrimary,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
