import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../app_state.dart';
import '../core/app_theme.dart';
import '../models/models.dart';
import '../services/api_client.dart';

Future<bool?> showSupplierForm(BuildContext context, {Supplier? supplier}) {
  return showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(26)),
    ),
    builder: (_) => SupplierFormSheet(supplier: supplier),
  );
}

class SupplierFormSheet extends StatefulWidget {
  const SupplierFormSheet({super.key, this.supplier});

  final Supplier? supplier;

  @override
  State<SupplierFormSheet> createState() => _SupplierFormSheetState();
}

class _SupplierFormSheetState extends State<SupplierFormSheet> {
  late final TextEditingController _name;
  late final TextEditingController _contact;
  late final TextEditingController _phone;
  late final TextEditingController _email;
  late final TextEditingController _notes;
  bool _saving = false;
  bool _deleting = false;
  String? _error;

  bool get _editing => widget.supplier != null;

  @override
  void initState() {
    super.initState();
    final supplier = widget.supplier;
    _name = TextEditingController(text: supplier?.name ?? '');
    _contact = TextEditingController(text: supplier?.contactName ?? '');
    _phone = TextEditingController(text: supplier?.phone ?? '');
    _email = TextEditingController(text: supplier?.email ?? '');
    _notes = TextEditingController(text: supplier?.notes ?? '');
  }

  @override
  void dispose() {
    _name.dispose();
    _contact.dispose();
    _phone.dispose();
    _email.dispose();
    _notes.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (_saving || _deleting) return;
    if (_name.text.trim().isEmpty) {
      setState(() => _error = 'Escribe el nombre del proveedor.');
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    final state = context.read<AppState>();
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);
    try {
      await state.saveSupplier(
        id: widget.supplier?.id,
        name: _name.text.trim(),
        contactName: _contact.text.trim(),
        email: _email.text.trim(),
        phone: _phone.text.trim(),
        notes: _notes.text.trim(),
      );
      if (!mounted) return;
      navigator.pop(true);
      messenger.showSnackBar(
        SnackBar(
          content: Text(
            _editing ? 'Proveedor actualizado.' : 'Proveedor creado.',
          ),
        ),
      );
    } on ApiException catch (err) {
      if (mounted) {
        setState(() {
          _error = err.message;
          _saving = false;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _error = 'No se pudo guardar el proveedor.';
          _saving = false;
        });
      }
    }
  }

  Future<void> _delete() async {
    final supplier = widget.supplier;
    if (supplier == null || _saving || _deleting) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text('¿Eliminar a ${supplier.name}?'),
        content: const Text(
          'Los productos asignados quedarán sin proveedor, pero el historial de avisos se conserva.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('No'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: stockiaDanger),
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Sí, eliminar'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;

    setState(() {
      _deleting = true;
      _error = null;
    });
    final state = context.read<AppState>();
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);
    try {
      await state.deleteSupplier(supplier.id);
      if (!mounted) return;
      navigator.pop(true);
      messenger.showSnackBar(
        const SnackBar(
          content: Text(
            'Proveedor eliminado. Sus productos quedaron sin proveedor.',
          ),
        ),
      );
    } on ApiException catch (err) {
      if (mounted) {
        setState(() {
          _error = err.message;
          _deleting = false;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          _error = 'No se pudo eliminar el proveedor.';
          _deleting = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.of(context).viewInsets.bottom;
    final busy = _saving || _deleting;

    return Padding(
      padding: EdgeInsets.only(bottom: bottom),
      child: SingleChildScrollView(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 10, 20, 22),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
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
                        Text(
                          _editing ? 'Editar proveedor' : 'Nuevo proveedor',
                          style: const TextStyle(
                            color: stockiaInk,
                            fontSize: 19,
                            fontWeight: FontWeight.w800,
                            letterSpacing: -0.3,
                          ),
                        ),
                        const SizedBox(height: 3),
                        const Text(
                          'Los datos de contacto se usan para preparar el mensaje de reposición.',
                          style: TextStyle(
                            color: stockiaMuted,
                            fontSize: 11.5,
                            height: 1.4,
                          ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    onPressed:
                        busy ? null : () => Navigator.of(context).pop(false),
                    icon: const Icon(Icons.close_rounded, size: 20),
                    color: stockiaMuted,
                    tooltip: 'Cerrar',
                  ),
                ],
              ),
              const SizedBox(height: 14),
              _Label('Nombre del proveedor'),
              const SizedBox(height: 6),
              TextField(
                controller: _name,
                enabled: !busy,
                maxLength: 120,
                textCapitalization: TextCapitalization.words,
                decoration: const InputDecoration(
                  hintText: 'Distribuidora Andina',
                  counterText: '',
                ),
              ),
              const SizedBox(height: 12),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _Label('Persona de contacto'),
                        const SizedBox(height: 6),
                        TextField(
                          controller: _contact,
                          enabled: !busy,
                          maxLength: 120,
                          textCapitalization: TextCapitalization.words,
                          decoration: const InputDecoration(
                            hintText: 'María Quispe',
                            counterText: '',
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        _Label('Teléfono / WhatsApp'),
                        const SizedBox(height: 6),
                        TextField(
                          controller: _phone,
                          enabled: !busy,
                          maxLength: 40,
                          keyboardType: TextInputType.phone,
                          decoration: const InputDecoration(
                            hintText: '+51 987 654 321',
                            counterText: '',
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              _Label('Correo electrónico'),
              const SizedBox(height: 6),
              TextField(
                controller: _email,
                enabled: !busy,
                maxLength: 254,
                keyboardType: TextInputType.emailAddress,
                decoration: const InputDecoration(
                  hintText: 'ventas@proveedor.com',
                  counterText: '',
                ),
              ),
              const SizedBox(height: 12),
              _Label('Notas'),
              const SizedBox(height: 6),
              TextField(
                controller: _notes,
                enabled: !busy,
                minLines: 2,
                maxLines: 4,
                maxLength: 500,
                textCapitalization: TextCapitalization.sentences,
                decoration: const InputDecoration(
                  hintText: 'Horarios de atención, tiempos de entrega, pedido mínimo…',
                ),
              ),
              if (_error != null) ...[
                const SizedBox(height: 4),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFBE9E9),
                    borderRadius: BorderRadius.circular(10),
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
              const SizedBox(height: 14),
              Row(
                children: [
                  if (_editing)
                    TextButton.icon(
                      onPressed: busy ? null : _delete,
                      style: TextButton.styleFrom(
                        foregroundColor: stockiaDanger,
                      ),
                      icon: const Icon(Icons.delete_outline_rounded, size: 17),
                      label: Text(_deleting ? 'Eliminando…' : 'Eliminar'),
                    ),
                  const Spacer(),
                  TextButton(
                    onPressed:
                        busy ? null : () => Navigator.of(context).pop(false),
                    child: const Text('Cancelar'),
                  ),
                  const SizedBox(width: 6),
                  FilledButton.icon(
                    onPressed: busy ? null : _save,
                    icon: _saving
                        ? const SizedBox(
                            width: 15,
                            height: 15,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          )
                        : const Icon(Icons.check_rounded, size: 18),
                    label: Text(_saving ? 'Guardando…' : 'Guardar proveedor'),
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

class _Label extends StatelessWidget {
  const _Label(this.text);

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
