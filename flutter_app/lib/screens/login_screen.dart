import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../app_state.dart';
import '../core/app_config.dart';
import '../core/app_theme.dart';
import '../widgets/brand_mark.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  late final TextEditingController _server;
  final _emailFocus = FocusNode();
  final _passwordFocus = FocusNode();
  bool _obscure = true;
  bool _showServer = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _server = TextEditingController(text: context.read<AppState>().baseUrl);
  }

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _server.dispose();
    _emailFocus.dispose();
    _passwordFocus.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    FocusScope.of(context).unfocus();
    final email = _email.text.trim();
    final password = _password.text;
    if (email.isEmpty || !email.contains('@')) {
      setState(() => _error = 'Escribe un correo electrónico válido.');
      return;
    }
    if (password.isEmpty) {
      setState(() => _error = 'Escribe tu contraseña.');
      return;
    }
    setState(() => _error = null);
    final state = context.read<AppState>();
    final normalized = AppConfig.normalizeBaseUrl(_server.text);
    if (normalized != state.baseUrl) {
      final serverError = await state.updateBaseUrl(normalized);
      if (serverError != null) {
        setState(() => _error = serverError);
        return;
      }
    }
    final ok = await state.login(email, password);
    if (!mounted) return;
    if (!ok) {
      setState(() => _error = state.error ?? 'No se pudo iniciar sesión.');
    }
  }

  Future<void> _applyServer() async {
    final state = context.read<AppState>();
    final error = await state.updateBaseUrl(_server.text);
    if (!mounted) return;
    if (error != null) {
      setState(() => _error = error);
      return;
    }
    _server.text = state.baseUrl;
    setState(() => _error = null);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('Servidor cambiado a ${state.baseUrl}')),
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final busy = state.loading;

    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [Color(0xFFF2F7F4), Color(0xFFEAF2EE), Color(0xFFF7F9F8)],
          ),
        ),
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 26),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 430),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    AppBrand(name: state.settings.companyName, markSize: 46),
                    const SizedBox(height: 30),
                    const Text(
                      'ALERTAS DE STOCK EN TIEMPO REAL',
                      style: TextStyle(
                        color: stockiaPrimary,
                        fontSize: 10.5,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 1.3,
                      ),
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      'Tu inventario te avisa antes de que falte.',
                      style: TextStyle(
                        color: stockiaInk,
                        fontSize: 29,
                        height: 1.12,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.9,
                      ),
                    ),
                    const SizedBox(height: 10),
                    const Text(
                      'Detecta stock bajo, revisa tus repisas y envía el mensaje de reposición al proveedor en segundos.',
                      style: TextStyle(
                        color: stockiaMuted,
                        fontSize: 13,
                        height: 1.5,
                      ),
                    ),
                    const SizedBox(height: 18),
                    const _Feature(
                      icon: Icons.notifications_active_outlined,
                      text: 'Alertas automáticas por producto y repisa',
                    ),
                    const SizedBox(height: 8),
                    const _Feature(
                      icon: Icons.send_outlined,
                      text: 'Mensaje listo para WhatsApp o correo',
                    ),
                    const SizedBox(height: 8),
                    const _Feature(
                      icon: Icons.local_shipping_outlined,
                      text: 'Proveedores y stock en un solo lugar',
                    ),
                    const SizedBox(height: 24),
                    Container(
                      padding: const EdgeInsets.all(20),
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(22),
                        border: Border.all(color: stockiaLine),
                        boxShadow: const [
                          BoxShadow(
                            color: Color(0x0D13231F),
                            blurRadius: 28,
                            offset: Offset(0, 12),
                          ),
                        ],
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Container(
                            width: 46,
                            height: 46,
                            decoration: BoxDecoration(
                              color: const Color(0xFFE4F2EC),
                              borderRadius: BorderRadius.circular(14),
                            ),
                            child: const Icon(
                              Icons.notifications_active_rounded,
                              color: stockiaPrimary,
                              size: 23,
                            ),
                          ),
                          const SizedBox(height: 12),
                          const Text(
                            'Entra a tus alertas',
                            style: TextStyle(
                              color: stockiaInk,
                              fontSize: 20,
                              fontWeight: FontWeight.w800,
                              letterSpacing: -0.4,
                            ),
                          ),
                          const SizedBox(height: 3),
                          const Text(
                            'Accede con la misma cuenta del panel de administración.',
                            style: TextStyle(
                              color: stockiaMuted,
                              fontSize: 12,
                              height: 1.4,
                            ),
                          ),
                          const SizedBox(height: 18),
                          const _FieldLabel('Correo electrónico'),
                          const SizedBox(height: 6),
                          TextField(
                            controller: _email,
                            focusNode: _emailFocus,
                            enabled: !busy,
                            keyboardType: TextInputType.emailAddress,
                            textInputAction: TextInputAction.next,
                            autofillHints: const [AutofillHints.email],
                            onSubmitted: (_) => _passwordFocus.requestFocus(),
                            decoration: const InputDecoration(
                              hintText: 'admin@tuempresa.com',
                              prefixIcon: Icon(
                                Icons.alternate_email_rounded,
                                size: 18,
                              ),
                            ),
                          ),
                          const SizedBox(height: 12),
                          const _FieldLabel('Contraseña'),
                          const SizedBox(height: 6),
                          TextField(
                            controller: _password,
                            focusNode: _passwordFocus,
                            enabled: !busy,
                            obscureText: _obscure,
                            textInputAction: TextInputAction.done,
                            autofillHints: const [AutofillHints.password],
                            onSubmitted: (_) => _submit(),
                            decoration: InputDecoration(
                              hintText: '••••••••••••',
                              prefixIcon: const Icon(
                                Icons.lock_outline_rounded,
                                size: 18,
                              ),
                              suffixIcon: IconButton(
                                onPressed: () =>
                                    setState(() => _obscure = !_obscure),
                                icon: Icon(
                                  _obscure
                                      ? Icons.visibility_outlined
                                      : Icons.visibility_off_outlined,
                                  size: 19,
                                ),
                                tooltip: _obscure
                                    ? 'Mostrar contraseña'
                                    : 'Ocultar contraseña',
                              ),
                            ),
                          ),
                          if (_error != null) ...[
                            const SizedBox(height: 12),
                            Container(
                              width: double.infinity,
                              padding: const EdgeInsets.all(10),
                              decoration: BoxDecoration(
                                color: const Color(0xFFFBE9E9),
                                borderRadius: BorderRadius.circular(10),
                                border: Border.all(
                                  color: stockiaDanger.withValues(alpha: 0.25),
                                ),
                              ),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Icon(
                                    Icons.error_outline_rounded,
                                    size: 17,
                                    color: stockiaDanger,
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      _error!,
                                      style: const TextStyle(
                                        color: stockiaDanger,
                                        fontSize: 11.5,
                                        height: 1.4,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                          const SizedBox(height: 16),
                          SizedBox(
                            width: double.infinity,
                            child: FilledButton.icon(
                              onPressed: busy ? null : _submit,
                              icon: busy
                                  ? const SizedBox(
                                      width: 16,
                                      height: 16,
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2.2,
                                        color: Colors.white,
                                      ),
                                    )
                                  : const Icon(Icons.login_rounded, size: 18),
                              label: Text(
                                busy ? 'Ingresando…' : 'Entrar a la app',
                              ),
                            ),
                          ),
                          const SizedBox(height: 12),
                          InkWell(
                            onTap: () =>
                                setState(() => _showServer = !_showServer),
                            borderRadius: BorderRadius.circular(8),
                            child: Padding(
                              padding: const EdgeInsets.symmetric(vertical: 4),
                              child: Row(
                                children: [
                                  const Icon(
                                    Icons.dns_outlined,
                                    size: 15,
                                    color: stockiaMuted,
                                  ),
                                  const SizedBox(width: 6),
                                  Expanded(
                                    child: Text(
                                      'Servidor: ${state.baseUrl}',
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        color: stockiaMuted,
                                        fontSize: 11,
                                      ),
                                    ),
                                  ),
                                  Icon(
                                    _showServer
                                        ? Icons.expand_less_rounded
                                        : Icons.expand_more_rounded,
                                    size: 18,
                                    color: stockiaMuted,
                                  ),
                                ],
                              ),
                            ),
                          ),
                          if (_showServer) ...[
                            const SizedBox(height: 8),
                            TextField(
                              controller: _server,
                              enabled: !busy,
                              keyboardType: TextInputType.url,
                              style: const TextStyle(fontSize: 12.5),
                              decoration: const InputDecoration(
                                labelText: 'Dirección del servidor',
                                hintText: 'https://tu-dominio.com',
                                prefixIcon: Icon(Icons.link_rounded, size: 18),
                              ),
                            ),
                            const SizedBox(height: 8),
                            Align(
                              alignment: Alignment.centerRight,
                              child: OutlinedButton(
                                onPressed: busy ? null : _applyServer,
                                child: const Text('Aplicar servidor'),
                              ),
                            ),
                            const Text(
                              'Usa la misma dirección de la web de Stockia. En el emulador Android, http://10.0.2.2:3001 apunta a tu PC.',
                              style: TextStyle(
                                color: stockiaMuted,
                                fontSize: 10.5,
                                height: 1.4,
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(height: 14),
                    const Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(
                          Icons.shield_outlined,
                          size: 14,
                          color: stockiaMuted,
                        ),
                        SizedBox(width: 5),
                        Text(
                          'Sesión segura · operación real',
                          style: TextStyle(color: stockiaMuted, fontSize: 10.5),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _FieldLabel extends StatelessWidget {
  const _FieldLabel(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    return Text(
      text,
      style: const TextStyle(
        color: stockiaMuted,
        fontSize: 12,
        fontWeight: FontWeight.w600,
      ),
    );
  }
}

class _Feature extends StatelessWidget {
  const _Feature({required this.icon, required this.text});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Container(
          width: 28,
          height: 28,
          decoration: BoxDecoration(
            color: const Color(0xFFE0EFE8),
            borderRadius: BorderRadius.circular(9),
          ),
          child: Icon(icon, size: 15, color: stockiaPrimary),
        ),
        const SizedBox(width: 9),
        Expanded(
          child: Text(
            text,
            style: const TextStyle(
              color: stockiaInk,
              fontSize: 12,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ],
    );
  }
}
