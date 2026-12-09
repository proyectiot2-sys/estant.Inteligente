import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../app_state.dart';
import '../core/app_theme.dart';
import '../core/formatters.dart';
import '../models/models.dart';
import '../services/api_client.dart';

Future<bool?> showSupplierPrompt(BuildContext context, Shelf shelf) {
  return showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
    ),
    builder: (_) => SupplierPromptSheet(shelf: shelf),
  );
}

class SupplierPromptSheet extends StatefulWidget {
  const SupplierPromptSheet({super.key, required this.shelf});

  final Shelf shelf;

  @override
  State<SupplierPromptSheet> createState() => _SupplierPromptSheetState();
}

class _SupplierPromptSheetState extends State<SupplierPromptSheet> {
  late final TextEditingController _controller = TextEditingController(
    text: supplierDraft(
      widget.shelf,
      context.read<AppState>().settings.companyName,
    ),
  );
  String? _sending;
  String? _error;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  Future<void> _send(String channel) async {
    if (_sending != null) return;
    setState(() {
      _sending = channel;
      _error = null;
    });
    final state = context.read<AppState>();
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);
    try {
      final result =
          await state.sendSupplierMessage(widget.shelf, channel, _controller.text);
      final link = channel == 'whatsapp'
          ? result.links.whatsapp
          : channel == 'email'
              ? result.links.email
              : null;
      if (!mounted) return;
      navigator.pop(true);
      if (link != null && link.isNotEmpty) {
        final uri = Uri.tryParse(link);
        var opened = false;
        if (uri != null) {
          try {
            opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
          } catch (_) {
            opened = false;
          }
        }
        messenger.showSnackBar(
          SnackBar(
            content: Text(
              opened
                  ? 'Aviso registrado. Abriendo ${channel == 'whatsapp' ? 'WhatsApp' : 'tu correo'}…'
                  : 'Aviso registrado en el historial.',
            ),
          ),
        );
      } else {
        messenger.showSnackBar(
          const SnackBar(content: Text('Aviso registrado en el historial.')),
        );
      }
    } on ApiException catch (err) {
      if (mounted) {
        setState(() {
          _error = err.message;
          _sending = null;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _error = 'No se pudo enviar el aviso. Inténtalo de nuevo.';
          _sending = null;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final shelf = widget.shelf;
    final supplier = shelf.supplier;
    final hasPhone = supplier?.phone.isNotEmpty ?? false;
    final hasEmail = supplier?.email.isNotEmpty ?? false;
    final bottom = MediaQuery.of(context).viewInsets.bottom;

    return Padding(
      padding: EdgeInsets.only(bottom: bottom),
      child: SingleChildScrollView(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 10, 20, 22),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Center(
                child: Container(
                  width: 42,
                  height: 4,
                  decoration: BoxDecoration(
                    color: const Color(0xFFD5DFDB),
                    borderRadius: BorderRadius.circular(99),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          '¿Deseas enviar el mensaje al proveedor?',
                          style: TextStyle(
                            color: stockiaInk,
                            fontSize: 18,
                            height: 1.25,
                            fontWeight: FontWeight.w800,
                            letterSpacing: -0.3,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${shelf.productName} · ${shelf.name}',
                          style: const TextStyle(
                            color: stockiaMuted,
                            fontSize: 12,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    onPressed: _sending == null
                        ? () => Navigator.of(context).pop(false)
                        : null,
                    icon: const Icon(Icons.close_rounded, size: 20),
                    color: stockiaMuted,
                    tooltip: 'Cerrar',
                  ),
                ],
              ),
              const SizedBox(height: 14),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFF5F8F7),
                  borderRadius: BorderRadius.circular(13),
                ),
                child: Row(
                  children: [
                    Container(
                      width: 38,
                      height: 38,
                      decoration: BoxDecoration(
                        color: const Color(0xFFE4F2EC),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Icon(
                        Icons.local_shipping_outlined,
                        color: stockiaPrimary,
                        size: 19,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            supplier?.name ?? 'Proveedor sin asignar',
                            style: const TextStyle(
                              color: stockiaInk,
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            [
                              if (supplier == null)
                                'Sin contacto'
                              else
                                supplier.contactName.isEmpty
                                    ? 'Sin contacto'
                                    : supplier.contactName,
                              if (supplier != null && supplier.phone.isNotEmpty)
                                supplier.phone,
                              if (supplier != null && supplier.email.isNotEmpty)
                                supplier.email,
                            ].join(' · '),
                            style: const TextStyle(
                              color: stockiaMuted,
                              fontSize: 11,
                              height: 1.4,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  _StockStat(label: 'Stock actual', value: '${shelf.quantity} u.'),
                  const SizedBox(width: 8),
                  _StockStat(label: 'Mínimo', value: '${shelf.minStock} u.'),
                  const SizedBox(width: 8),
                  _StockStat(label: 'Repisa', value: shelf.name, flex: 2),
                ],
              ),
              const SizedBox(height: 14),
              const Text(
                'Mensaje para el proveedor',
                style: TextStyle(
                  color: stockiaMuted,
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 6),
              TextField(
                controller: _controller,
                enabled: _sending == null,
                minLines: 6,
                maxLines: 9,
                maxLength: 1000,
                textInputAction: TextInputAction.newline,
                style: const TextStyle(
                  color: stockiaInk,
                  fontSize: 13,
                  height: 1.45,
                ),
                decoration: const InputDecoration(
                  hintText: 'Escribe el mensaje de reposición…',
                  counterStyle: TextStyle(color: stockiaMuted, fontSize: 10.5),
                ),
              ),
              if (!hasPhone && !hasEmail) ...[
                const SizedBox(height: 4),
                const _InlineNotice(
                  icon: Icons.warning_amber_rounded,
                  color: stockiaWarning,
                  text:
                      'Este proveedor no tiene teléfono ni correo. Puedes registrar el aviso y completar sus datos en Proveedores.',
                ),
              ],
              if (_error != null) ...[
                const SizedBox(height: 8),
                _InlineNotice(
                  icon: Icons.error_outline_rounded,
                  color: stockiaDanger,
                  text: _error!,
                ),
              ],
              const SizedBox(height: 10),
              const Text(
                'El aviso quedará guardado en el historial. Para WhatsApp o correo se abrirá la aplicación correspondiente con el mensaje listo para enviar.',
                style: TextStyle(
                  color: stockiaMuted,
                  fontSize: 10.5,
                  height: 1.4,
                ),
              ),
              const SizedBox(height: 16),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                alignment: WrapAlignment.end,
                children: [
                  TextButton(
                    onPressed: _sending == null
                        ? () => Navigator.of(context).pop(false)
                        : null,
                    child: const Text('Cancelar'),
                  ),
                  OutlinedButton.icon(
                    onPressed: supplier == null || _sending != null
                        ? null
                        : () => _send('record'),
                    icon: const Icon(Icons.history_rounded, size: 16),
                    label: Text(
                      _sending == 'record' ? 'Guardando…' : 'Solo registrar',
                    ),
                  ),
                  if (hasEmail)
                    OutlinedButton.icon(
                      onPressed:
                          _sending != null ? null : () => _send('email'),
                      icon: const Icon(Icons.mail_outline_rounded, size: 16),
                      label: Text(
                        _sending == 'email' ? 'Enviando…' : 'Correo',
                      ),
                    ),
                  if (hasPhone)
                    FilledButton.icon(
                      onPressed:
                          _sending != null ? null : () => _send('whatsapp'),
                      icon: const Icon(Icons.chat_bubble_outline_rounded, size: 16),
                      label: Text(
                        _sending == 'whatsapp' ? 'Enviando…' : 'WhatsApp',
                      ),
                    ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _StockStat extends StatelessWidget {
  const _StockStat({
    required this.label,
    required this.value,
    this.flex = 1,
  });

  final String label;
  final String value;
  final int flex;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      flex: flex,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(11),
          border: Border.all(color: stockiaLine),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              label,
              style: const TextStyle(color: stockiaMuted, fontSize: 9.5),
            ),
            const SizedBox(height: 2),
            Text(
              value,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(
                color: stockiaInk,
                fontSize: 12.5,
                fontWeight: FontWeight.w800,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _InlineNotice extends StatelessWidget {
  const _InlineNotice({
    required this.icon,
    required this.color,
    required this.text,
  });

  final IconData icon;
  final Color color;
  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.07),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: color.withValues(alpha: 0.25)),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 17, color: color),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              text,
              style: TextStyle(color: color, fontSize: 11.5, height: 1.4),
            ),
          ),
        ],
      ),
    );
  }
}
