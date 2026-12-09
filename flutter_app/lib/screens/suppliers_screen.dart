import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../app_state.dart';
import '../core/app_theme.dart';
import '../models/models.dart';
import '../services/api_client.dart';
import '../widgets/empty_state.dart';
import '../widgets/supplier_form_sheet.dart';

class SuppliersScreen extends StatefulWidget {
  const SuppliersScreen({super.key});

  @override
  State<SuppliersScreen> createState() => _SuppliersScreenState();
}

class _SuppliersScreenState extends State<SuppliersScreen> {
  final _search = TextEditingController();
  String? _savingProduct;

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final term = _search.text.trim().toLowerCase();
    final suppliers = state.suppliers.where((supplier) {
      if (term.isEmpty) return true;
      return [
        supplier.name,
        supplier.contactName,
        supplier.email,
        supplier.phone,
      ].join(' ').toLowerCase().contains(term);
    }).toList();
    final products = state.products.where((product) {
      if (term.isEmpty) return true;
      return [
        product.name,
        product.sku,
        product.category,
        product.supplier?.name ?? '',
      ].join(' ').toLowerCase().contains(term);
    }).toList();
    final assigned = state.products.where((p) => p.supplierId != null).length;

    final attentionBySupplier = <String, int>{};
    for (final shelf in state.shelves) {
      if (shelf.status == 'ok' || shelf.supplier == null) continue;
      attentionBySupplier[shelf.supplier!.id] =
          (attentionBySupplier[shelf.supplier!.id] ?? 0) + 1;
    }

    final unitsByProduct = <String, int>{};
    final attentionProducts = <String>{};
    for (final shelf in state.shelves) {
      unitsByProduct[shelf.productId] =
          (unitsByProduct[shelf.productId] ?? 0) + shelf.quantity;
      if (shelf.status != 'ok') attentionProducts.add(shelf.productId);
    }

    return RefreshIndicator(
      onRefresh: () => state.refresh(),
      color: stockiaPrimary,
      child: SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 18, 16, 26),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'DIRECTORIO Y ASIGNACIONES',
                        style: TextStyle(
                          color: stockiaPrimary,
                          fontSize: 10.5,
                          fontWeight: FontWeight.w800,
                          letterSpacing: 1.1,
                        ),
                      ),
                      SizedBox(height: 4),
                      Text.rich(
                        TextSpan(
                          children: [
                            TextSpan(
                              text: 'Proveedores',
                              style: TextStyle(
                                color: stockiaInk,
                                fontSize: 28,
                                height: 1.1,
                                fontWeight: FontWeight.w800,
                                letterSpacing: -0.9,
                              ),
                            ),
                            TextSpan(
                              text: '.',
                              style: TextStyle(
                                color: stockiaPrimary,
                                fontSize: 28,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ],
                        ),
                      ),
                      SizedBox(height: 5),
                      Text(
                        'Contactos y asignaciones para avisar en un toque.',
                        style: TextStyle(
                          color: stockiaMuted,
                          fontSize: 12,
                          height: 1.4,
                        ),
                      ),
                    ],
                  ),
                ),
                if (state.canEdit) ...[
                  const SizedBox(width: 6),
                  FilledButton.icon(
                    onPressed: () => showSupplierForm(context),
                    icon: const Icon(Icons.add_rounded, size: 17),
                    label: const Text('Nuevo'),
                    style: FilledButton.styleFrom(
                      minimumSize: const Size(0, 42),
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                      textStyle: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ],
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                Expanded(
                  child: _StatCard(
                    icon: Icons.local_shipping_outlined,
                    value: '${state.suppliers.length}',
                    label: 'proveedores',
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _StatCard(
                    icon: Icons.inventory_2_outlined,
                    value: '$assigned',
                    label: 'productos asignados',
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _StatCard(
                    icon: Icons.warning_amber_rounded,
                    value: '${state.products.length - assigned}',
                    label: 'sin proveedor',
                    warning: true,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            TextField(
              controller: _search,
              onChanged: (_) => setState(() {}),
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                hintText: 'Buscar proveedor, producto o SKU…',
                prefixIcon: const Icon(Icons.search_rounded, size: 19),
                suffixIcon: _search.text.isEmpty
                    ? null
                    : IconButton(
                        onPressed: () {
                          _search.clear();
                          setState(() {});
                        },
                        icon: const Icon(Icons.close_rounded, size: 18),
                        tooltip: 'Limpiar búsqueda',
                      ),
              ),
            ),
            const SizedBox(height: 20),
            Row(
              children: [
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Directorio',
                        style: TextStyle(
                          color: stockiaInk,
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          letterSpacing: -0.3,
                        ),
                      ),
                      SizedBox(height: 2),
                      Text(
                        'Toca editar para actualizar teléfono, correo o notas.',
                        style: TextStyle(color: stockiaMuted, fontSize: 11),
                      ),
                    ],
                  ),
                ),
                _CountPill(count: suppliers.length),
              ],
            ),
            const SizedBox(height: 10),
            if (suppliers.isEmpty)
              EmptyState(
                icon: Icons.local_shipping_outlined,
                title: state.suppliers.isEmpty
                    ? 'Aún no tienes proveedores'
                    : 'No encontramos proveedores',
                description: state.suppliers.isEmpty
                    ? 'Crea tu primer proveedor para poder enviar avisos de reposición.'
                    : 'Prueba con otro nombre o correo.',
                action: state.suppliers.isEmpty && state.canEdit
                    ? OutlinedButton.icon(
                        onPressed: () => showSupplierForm(context),
                        icon: const Icon(Icons.add_rounded, size: 16),
                        label: const Text('Crear proveedor'),
                      )
                    : null,
              )
            else
              Column(
                children: [
                  for (var i = 0; i < suppliers.length; i++) ...[
                    if (i > 0) const SizedBox(height: 9),
                    _SupplierCard(
                      supplier: suppliers[i],
                      critical: attentionBySupplier[suppliers[i].id] ?? 0,
                      editable: state.canEdit,
                      onEdit: () =>
                          showSupplierForm(context, supplier: suppliers[i]),
                      onContact: (uri) => _openContact(context, uri),
                    ),
                  ],
                ],
              ),
            const SizedBox(height: 22),
            Row(
              children: [
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Asignaciones por producto',
                        style: TextStyle(
                          color: stockiaInk,
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          letterSpacing: -0.3,
                        ),
                      ),
                      SizedBox(height: 2),
                      Text(
                        'El aviso se envía al proveedor del producto.',
                        style: TextStyle(color: stockiaMuted, fontSize: 11),
                      ),
                    ],
                  ),
                ),
                _CountPill(count: products.length),
              ],
            ),
            const SizedBox(height: 10),
            if (products.isEmpty)
              EmptyState(
                icon: Icons.inventory_2_outlined,
                title: state.products.isEmpty
                    ? 'Aún no hay productos'
                    : 'No hay productos con ese filtro',
                description:
                    'Crea productos desde el panel web para asignarles un proveedor.',
              )
            else
              Container(
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: stockiaLine),
                ),
                child: Column(
                  children: [
                    for (var i = 0; i < products.length; i++) ...[
                      if (i > 0)
                        const Divider(height: 1, color: stockiaLine),
                      _AssignmentRow(
                        product: products[i],
                        suppliers: state.suppliers,
                        units: unitsByProduct[products[i].id] ?? 0,
                        attention:
                            attentionProducts.contains(products[i].id),
                        editable: state.canEdit,
                        saving: _savingProduct == products[i].id,
                        onChanged: (value) => _assign(
                          state,
                          products[i],
                          value.isEmpty ? null : value,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }

  Future<void> _assign(
    AppState state,
    Product product,
    String? supplierId,
  ) async {
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _savingProduct = product.id);
    try {
      await state.assignSupplier(product, supplierId);
      messenger.showSnackBar(
        SnackBar(
          content: Text(
            supplierId == null
                ? 'Producto sin proveedor.'
                : 'Proveedor asignado al producto.',
          ),
        ),
      );
    } on ApiException catch (err) {
      messenger.showSnackBar(SnackBar(content: Text(err.message)));
    } catch (_) {
      messenger.showSnackBar(
        const SnackBar(content: Text('No se pudo guardar la asignación.')),
      );
    } finally {
      if (mounted) setState(() => _savingProduct = null);
    }
  }

  Future<void> _openContact(BuildContext context, Uri uri) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      final opened = await launchUrl(uri);
      if (!opened) throw Exception();
    } catch (_) {
      messenger.showSnackBar(
        const SnackBar(
          content: Text(
            'Este dispositivo no tiene una aplicación para abrir el contacto.',
          ),
        ),
      );
    }
  }
}

class _StatCard extends StatelessWidget {
  const _StatCard({
    required this.icon,
    required this.value,
    required this.label,
    this.warning = false,
  });

  final IconData icon;
  final String value;
  final String label;
  final bool warning;

  @override
  Widget build(BuildContext context) {
    final color = warning ? stockiaWarning : stockiaPrimary;
    final soft =
        warning ? const Color(0xFFFDF1DF) : const Color(0xFFE4F2EC);
    return Container(
      padding: const EdgeInsets.all(11),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: stockiaLine),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 28,
            height: 28,
            decoration: BoxDecoration(
              color: soft,
              borderRadius: BorderRadius.circular(8),
            ),
            child: Icon(icon, size: 15, color: color),
          ),
          const SizedBox(height: 7),
          Text(
            value,
            style: TextStyle(
              color: color,
              fontSize: 21,
              height: 1,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 3),
          Text(
            label,
            maxLines: 2,
            style: const TextStyle(
              color: stockiaMuted,
              fontSize: 9.5,
              height: 1.25,
            ),
          ),
        ],
      ),
    );
  }
}

class _CountPill extends StatelessWidget {
  const _CountPill({required this.count});

  final int count;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(
        color: const Color(0xFFE4F2EC),
        borderRadius: BorderRadius.circular(99),
      ),
      child: Text(
        '$count',
        style: const TextStyle(
          color: stockiaPrimary,
          fontSize: 11,
          fontWeight: FontWeight.w800,
        ),
      ),
    );
  }
}

class _SupplierCard extends StatelessWidget {
  const _SupplierCard({
    required this.supplier,
    required this.critical,
    required this.editable,
    required this.onEdit,
    required this.onContact,
  });

  final Supplier supplier;
  final int critical;
  final bool editable;
  final VoidCallback onEdit;
  final ValueChanged<Uri> onContact;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(13),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(15),
        border: Border.all(color: stockiaLine),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 38,
                height: 38,
                decoration: BoxDecoration(
                  color: const Color(0xFFE4F2EC),
                  borderRadius: BorderRadius.circular(11),
                ),
                alignment: Alignment.center,
                child: Text(
                  _initials(supplier.name),
                  style: const TextStyle(
                    color: stockiaPrimary,
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      supplier.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: stockiaInk,
                        fontSize: 13.5,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      supplier.contactName.isEmpty
                          ? 'Sin persona de contacto'
                          : supplier.contactName,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: stockiaMuted,
                        fontSize: 11,
                      ),
                    ),
                  ],
                ),
              ),
              if (editable)
                IconButton(
                  onPressed: onEdit,
                  tooltip: 'Editar proveedor',
                  visualDensity: VisualDensity.compact,
                  icon: const Icon(
                    Icons.edit_outlined,
                    size: 17,
                    color: stockiaMuted,
                  ),
                ),
            ],
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              _MiniTag(
                text:
                    '${supplier.productCount} ${supplier.productCount == 1 ? 'producto' : 'productos'}',
              ),
              if (critical > 0)
                _MiniTag(
                  text: '$critical por reponer',
                  color: stockiaWarning,
                  soft: const Color(0xFFFDF1DF),
                  icon: Icons.warning_amber_rounded,
                ),
            ],
          ),
          if (supplier.phone.isNotEmpty || supplier.email.isNotEmpty) ...[
            const SizedBox(height: 9),
            Wrap(
              spacing: 12,
              runSpacing: 5,
              children: [
                if (supplier.phone.isNotEmpty)
                  _ContactLink(
                    icon: Icons.phone_outlined,
                    label: supplier.phone,
                    onTap: () => onContact(
                      Uri(
                        scheme: 'tel',
                        path: supplier.phone.replaceAll(RegExp(r'\s+'), ''),
                      ),
                    ),
                  ),
                if (supplier.email.isNotEmpty)
                  _ContactLink(
                    icon: Icons.mail_outline_rounded,
                    label: supplier.email,
                    onTap: () => onContact(
                      Uri(scheme: 'mailto', path: supplier.email),
                    ),
                  ),
              ],
            ),
          ] else ...[
            const SizedBox(height: 8),
            const Text(
              'Sin teléfono ni correo registrado',
              style: TextStyle(
                color: stockiaMuted,
                fontSize: 10.5,
                fontStyle: FontStyle.italic,
              ),
            ),
          ],
          if (supplier.notes.isNotEmpty) ...[
            const SizedBox(height: 8),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 7),
              decoration: BoxDecoration(
                color: const Color(0xFFF7F9F8),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Text(
                supplier.notes,
                maxLines: 3,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  color: stockiaMuted,
                  fontSize: 10.5,
                  height: 1.4,
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  String _initials(String name) {
    final parts = name
        .trim()
        .split(RegExp(r'\s+'))
        .where((part) => part.isNotEmpty)
        .toList();
    if (parts.isEmpty) return '?';
    final initials =
        parts.take(2).map((part) => part[0]).join().toUpperCase();
    return initials.isEmpty ? '?' : initials;
  }
}

class _MiniTag extends StatelessWidget {
  const _MiniTag({
    required this.text,
    this.color = stockiaMuted,
    this.soft = const Color(0xFFF0F3F2),
    this.icon,
  });

  final String text;
  final Color color;
  final Color soft;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: soft,
        borderRadius: BorderRadius.circular(99),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 11, color: color),
            const SizedBox(width: 4),
          ],
          Text(
            text,
            style: TextStyle(
              color: color,
              fontSize: 10,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}

class _ContactLink extends StatelessWidget {
  const _ContactLink({
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(6),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13, color: stockiaPrimary),
          const SizedBox(width: 4),
          Text(
            label,
            style: const TextStyle(
              color: stockiaInk,
              fontSize: 10.5,
              fontWeight: FontWeight.w500,
            ),
          ),
        ],
      ),
    );
  }
}

class _AssignmentRow extends StatelessWidget {
  const _AssignmentRow({
    required this.product,
    required this.suppliers,
    required this.units,
    required this.attention,
    required this.editable,
    required this.saving,
    required this.onChanged,
  });

  final Product product;
  final List<Supplier> suppliers;
  final int units;
  final bool attention;
  final bool editable;
  final bool saving;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    final selected = product.supplierId ?? '';
    final itemExists = selected.isEmpty ||
        suppliers.any((supplier) => supplier.id == selected);

    return Padding(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 32,
                height: 32,
                decoration: BoxDecoration(
                  color: attention
                      ? const Color(0xFFFDF1DF)
                      : const Color(0xFFF0F3F2),
                  borderRadius: BorderRadius.circular(9),
                ),
                child: Icon(
                  Icons.inventory_2_outlined,
                  size: 16,
                  color: attention ? stockiaWarning : stockiaMuted,
                ),
              ),
              const SizedBox(width: 9),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      product.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: stockiaInk,
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      '${product.sku} · ${product.category} · $units u. en stock',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: stockiaMuted,
                        fontSize: 10,
                      ),
                    ),
                  ],
                ),
              ),
              if (saving)
                const SizedBox(
                  width: 16,
                  height: 16,
                  child: CircularProgressIndicator(strokeWidth: 2),
                )
              else if (attention)
                const _MiniTag(
                  text: 'Por reponer',
                  color: stockiaWarning,
                  soft: Color(0xFFFDF1DF),
                ),
            ],
          ),
          const SizedBox(height: 8),
          Container(
            height: 40,
            padding: const EdgeInsets.symmetric(horizontal: 9),
            decoration: BoxDecoration(
              color: const Color(0xFFF7F9F8),
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: stockiaLine),
            ),
            child: Row(
              children: [
                const Icon(
                  Icons.local_shipping_outlined,
                  size: 14,
                  color: stockiaMuted,
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: DropdownButtonHideUnderline(
                    child: DropdownButton<String>(
                      value: itemExists ? selected : '',
                      isExpanded: true,
                      isDense: true,
                      icon: const Icon(
                        Icons.expand_more_rounded,
                        size: 18,
                        color: stockiaMuted,
                      ),
                      style: const TextStyle(
                        color: stockiaInk,
                        fontSize: 11.5,
                        fontWeight: FontWeight.w600,
                      ),
                      hint: const Text('Sin proveedor'),
                      items: [
                        const DropdownMenuItem<String>(
                          value: '',
                          child: Text(
                            'Sin proveedor',
                            style: TextStyle(
                              color: stockiaMuted,
                              fontSize: 11.5,
                            ),
                          ),
                        ),
                        for (final supplier in suppliers)
                          DropdownMenuItem<String>(
                            value: supplier.id,
                            child: Text(
                              supplier.name,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 11.5),
                            ),
                          ),
                      ],
                      onChanged: editable && !saving
                          ? (value) => onChanged(value ?? '')
                          : null,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
