import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../app_state.dart';
import '../core/app_theme.dart';
import '../models/models.dart';
import '../widgets/empty_state.dart';
import '../widgets/shelf_card.dart';
import '../widgets/supplier_prompt.dart';

class StockScreen extends StatefulWidget {
  const StockScreen({super.key, required this.onOpenSuppliers});

  final VoidCallback onOpenSuppliers;

  @override
  State<StockScreen> createState() => _StockScreenState();
}

class _StockScreenState extends State<StockScreen> {
  final _search = TextEditingController();
  String _filter = 'all';

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final shelves = _filtered(state.shelves);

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
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'MONITOR DE REPISAS',
                        style: TextStyle(
                          color: stockiaPrimary,
                          fontSize: 10.5,
                          fontWeight: FontWeight.w800,
                          letterSpacing: 1.1,
                        ),
                      ),
                      const SizedBox(height: 4),
                      const Text.rich(
                        TextSpan(
                          children: [
                            TextSpan(
                              text: 'Todo tu stock',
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
                      const SizedBox(height: 6),
                      Text(
                        '${state.shelves.length} repisas conectadas a tus sensores de peso.',
                        style: const TextStyle(
                          color: stockiaMuted,
                          fontSize: 12,
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton.filledTonal(
                  onPressed: state.refreshing ? null : () => state.refresh(),
                  tooltip: 'Actualizar',
                  style: IconButton.styleFrom(
                    backgroundColor: Colors.white,
                    foregroundColor: stockiaInk,
                    side: const BorderSide(color: stockiaLine),
                    minimumSize: const Size(42, 42),
                  ),
                  icon: state.refreshing
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2.2),
                        )
                      : const Icon(Icons.refresh_rounded, size: 20),
                ),
              ],
            ),
            const SizedBox(height: 15),
            TextField(
              controller: _search,
              onChanged: (_) => setState(() {}),
              textInputAction: TextInputAction.search,
              decoration: InputDecoration(
                hintText: 'Buscar producto, SKU, repisa o proveedor…',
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
            const SizedBox(height: 10),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  for (final item in _filters) ...[
                    _FilterPill(
                      label: item.$2,
                      count: _countFor(state.shelves, item.$1),
                      selected: _filter == item.$1,
                      onTap: () => setState(() => _filter = item.$1),
                    ),
                    const SizedBox(width: 7),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 14),
            if (shelves.isEmpty)
              EmptyState(
                icon: Icons.shelves,
                title: state.shelves.isEmpty
                    ? 'Aún no hay repisas registradas'
                    : 'No hay repisas con ese filtro',
                description: state.shelves.isEmpty
                    ? 'Registra tu primera repisa y sensor desde el panel web.'
                    : 'Cambia el filtro o busca otro producto.',
              )
            else
              Column(
                children: [
                  for (var i = 0; i < shelves.length; i++) ...[
                    if (i > 0) const SizedBox(height: 12),
                    ShelfCard(
                      shelf: shelves[i],
                      lastMessage: state.lastMessageFor(shelves[i].id),
                      onNotify: () => showSupplierPrompt(context, shelves[i]),
                      onAssignProvider: widget.onOpenSuppliers,
                    ),
                  ],
                ],
              ),
          ],
        ),
      ),
    );
  }

  static const _filters = [
    ('all', 'Todo'),
    ('attention', 'Por atender'),
    ('low', 'Stock bajo'),
    ('empty', 'Agotado'),
    ('anomaly', 'Irregular'),
    ('ok', 'Stock OK'),
  ];

  int _countFor(List<Shelf> shelves, String filter) {
    if (filter == 'all') return shelves.length;
    if (filter == 'attention') {
      return shelves.where((shelf) => shelf.status != 'ok').length;
    }
    return shelves.where((shelf) => shelf.status == filter).length;
  }

  List<Shelf> _filtered(List<Shelf> shelves) {
    final term = _search.text.trim().toLowerCase();
    var result = shelves.where((shelf) {
      final matchesFilter = _filter == 'all'
          ? true
          : _filter == 'attention'
              ? shelf.status != 'ok'
              : shelf.status == _filter;
      if (!matchesFilter) return false;
      if (term.isEmpty) return true;
      final haystack = [
        shelf.productName,
        shelf.sku,
        shelf.name,
        shelf.sensorId,
        shelf.location,
        shelf.supplier?.name ?? '',
      ].join(' ').toLowerCase();
      return haystack.contains(term);
    }).toList();

    const order = {'empty': 0, 'anomaly': 1, 'low': 2, 'ok': 3};
    result.sort((a, b) {
      final byStatus = (order[a.status] ?? 9).compareTo(order[b.status] ?? 9);
      if (byStatus != 0) return byStatus;
      final aFill = a.quantity / (a.capacity <= 0 ? 1 : a.capacity);
      final bFill = b.quantity / (b.capacity <= 0 ? 1 : b.capacity);
      return aFill.compareTo(bFill);
    });
    return result;
  }
}

class _FilterPill extends StatelessWidget {
  const _FilterPill({
    required this.label,
    required this.count,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final int count;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(99),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
        decoration: BoxDecoration(
          color: selected ? stockiaPrimary : Colors.white,
          borderRadius: BorderRadius.circular(99),
          border: Border.all(
            color: selected ? stockiaPrimary : stockiaLine,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              label,
              style: TextStyle(
                color: selected ? Colors.white : stockiaInk,
                fontSize: 11.5,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(width: 5),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
              decoration: BoxDecoration(
                color: selected
                    ? Colors.white.withValues(alpha: 0.22)
                    : const Color(0xFFF0F3F2),
                borderRadius: BorderRadius.circular(99),
              ),
              child: Text(
                '$count',
                style: TextStyle(
                  color: selected ? Colors.white : stockiaMuted,
                  fontSize: 9.5,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
