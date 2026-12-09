import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:provider/provider.dart';

import '../app_state.dart';
import '../core/app_theme.dart';
import '../core/formatters.dart';
import '../widgets/empty_state.dart';
import '../widgets/shelf_card.dart';
import '../widgets/status_pill.dart';
import '../widgets/supplier_prompt.dart';

class HomeScreen extends StatelessWidget {
  const HomeScreen({
    super.key,
    required this.onOpenStock,
    required this.onOpenSuppliers,
  });

  final VoidCallback onOpenStock;
  final VoidCallback onOpenSuppliers;

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final user = state.user;
    final attention = state.attentionShelves;
    final online = state.shelves.where((shelf) => shelf.online).length;
    final firstName = (user?.name ?? 'Usuario').split(' ').first;
    final dateText = _capitalize(
      DateFormat("EEEE d 'de' MMMM", 'es').format(DateTime.now()),
    );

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
                      Text(
                        '${greeting()}, $firstName',
                        style: const TextStyle(
                          color: stockiaPrimary,
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                          letterSpacing: 0.2,
                        ),
                      ),
                      const SizedBox(height: 4),
                      const Text.rich(
                        TextSpan(
                          children: [
                            TextSpan(
                              text: 'Alertas de stock',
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
                      const Text(
                        'Revisa lo que necesita reposición y avisa a tus proveedores sin salir de aquí.',
                        style: TextStyle(
                          color: stockiaMuted,
                          fontSize: 12,
                          height: 1.45,
                        ),
                      ),
                      const SizedBox(height: 7),
                      Row(
                        children: [
                          const Icon(
                            Icons.schedule_rounded,
                            size: 13,
                            color: stockiaMuted,
                          ),
                          const SizedBox(width: 4),
                          Text(
                            dateText,
                            style: const TextStyle(
                              color: stockiaMuted,
                              fontSize: 11,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Semantics(
                  button: true,
                  label: 'Actualizar alertas',
                  child: IconButton.filledTonal(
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
                ),
              ],
            ),
            const SizedBox(height: 16),
            ToneBanner(
              icon: state.notificationsEnabled
                  ? Icons.check_circle_outline_rounded
                  : Icons.notifications_active_outlined,
              tone: state.notificationsEnabled
                  ? BannerTone.success
                  : BannerTone.warning,
              title: state.notificationsEnabled
                  ? 'Avisos activados en este dispositivo'
                  : 'Activa los avisos de stock',
              message: state.notificationsEnabled
                  ? 'Te avisaremos cuando una repisa baje del mínimo o se agote.'
                  : 'Recibe una notificación cuando un producto necesite reposición.',
              action: state.notificationsEnabled
                  ? null
                  : FilledButton(
                      onPressed: () => _enableNotifications(context),
                      style: FilledButton.styleFrom(
                        minimumSize: const Size(0, 34),
                        padding: const EdgeInsets.symmetric(horizontal: 11),
                        textStyle: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      child: const Text('Activar avisos'),
                    ),
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                Expanded(
                  child: _SummaryCard(
                    icon: Icons.notifications_active_outlined,
                    value: '${state.attentionCount}',
                    label: 'por reponer',
                    hint: 'Bajo mínimo o agotadas',
                    color: stockiaWarning,
                    soft: const Color(0xFFFDF1DF),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _SummaryCard(
                    icon: Icons.remove_shopping_cart_outlined,
                    value: '${state.emptyCount}',
                    label: 'agotadas',
                    hint: 'Sin ninguna unidad',
                    color: stockiaDanger,
                    soft: const Color(0xFFFBE9E9),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _SummaryCard(
                    icon: Icons.local_shipping_outlined,
                    value: '${state.withoutSupplier}',
                    label: 'sin proveedor',
                    hint: 'No se puede avisar',
                    color: stockiaMuted,
                    soft: const Color(0xFFF0F3F2),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 22),
            Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Prioridad de reposición',
                        style: TextStyle(
                          color: stockiaInk,
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          letterSpacing: -0.3,
                        ),
                      ),
                      SizedBox(height: 2),
                      Text(
                        'Ordenadas por gravedad y nivel de stock.',
                        style: TextStyle(color: stockiaMuted, fontSize: 11),
                      ),
                    ],
                  ),
                ),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                  decoration: BoxDecoration(
                    color: const Color(0xFFE4F2EC),
                    borderRadius: BorderRadius.circular(99),
                  ),
                  child: Text(
                    '${attention.length}',
                    style: const TextStyle(
                      color: stockiaPrimary,
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 11),
            if (attention.isNotEmpty)
              Column(
                children: [
                  for (var i = 0; i < attention.length; i++) ...[
                    if (i > 0) const SizedBox(height: 12),
                    ShelfCard(
                      shelf: attention[i],
                      lastMessage: state.lastMessageFor(attention[i].id),
                      onNotify: () => showSupplierPrompt(context, attention[i]),
                      onAssignProvider: onOpenSuppliers,
                    ),
                  ],
                ],
              )
            else if (state.shelves.isEmpty)
              EmptyState(
                title: 'Todavía no hay repisas',
                description:
                    'Crea una repisa desde el panel web para empezar a monitorear stock en la app.',
                icon: Icons.shelves,
                action: OutlinedButton.icon(
                  onPressed: onOpenStock,
                  icon: const Icon(Icons.inventory_2_outlined, size: 16),
                  label: const Text('Ver stock'),
                ),
              )
            else
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  color: const Color(0xFFE9F6F0),
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: const Color(0xFFCBE9DC)),
                ),
                child: Column(
                  children: [
                    Container(
                      width: 52,
                      height: 52,
                      decoration: BoxDecoration(
                        color: Colors.white,
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: const Icon(
                        Icons.verified_user_outlined,
                        color: stockiaPrimary,
                        size: 27,
                      ),
                    ),
                    const SizedBox(height: 12),
                    const Text(
                      'Todo tu stock está bajo control',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: stockiaInk,
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'No hay repisas por debajo del mínimo en este momento. Te avisaremos en cuanto cambie.',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: stockiaMuted,
                        fontSize: 11.5,
                        height: 1.45,
                      ),
                    ),
                    const SizedBox(height: 14),
                    OutlinedButton.icon(
                      onPressed: onOpenStock,
                      icon: const Icon(Icons.arrow_forward_rounded, size: 16),
                      label: const Text('Ver todo el stock'),
                    ),
                  ],
                ),
              ),
            const SizedBox(height: 18),
            _LinkCard(
              icon: Icons.sensors_rounded,
              color: stockiaPrimary,
              soft: const Color(0xFFE4F2EC),
              title: 'Monitoreo de repisas',
              subtitle:
                  '$online de ${state.shelves.length} sensores reportando.',
              onTap: onOpenStock,
            ),
            const SizedBox(height: 9),
            _LinkCard(
              icon: Icons.local_shipping_rounded,
              color: stockiaWarning,
              soft: const Color(0xFFFDF1DF),
              title: 'Directorio de proveedores',
              subtitle: state.withoutSupplier > 0
                  ? '${state.withoutSupplier} productos necesitan proveedor.'
                  : 'Todos los productos críticos tienen contacto.',
              onTap: onOpenSuppliers,
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _enableNotifications(BuildContext context) async {
    final state = context.read<AppState>();
    final messenger = ScaffoldMessenger.of(context);
    final enabled = await state.enableNotifications();
    messenger.showSnackBar(
      SnackBar(
        content: Text(
          enabled
              ? 'Notificaciones activadas en este dispositivo.'
              : 'No se activaron las notificaciones. Revisa los permisos de Android.',
        ),
      ),
    );
  }

  String _capitalize(String value) {
    if (value.isEmpty) return value;
    return value[0].toUpperCase() + value.substring(1);
  }
}

class _SummaryCard extends StatelessWidget {
  const _SummaryCard({
    required this.icon,
    required this.value,
    required this.label,
    required this.hint,
    required this.color,
    required this.soft,
  });

  final IconData icon;
  final String value;
  final String label;
  final String hint;
  final Color color;
  final Color soft;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(11),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(15),
        border: Border.all(color: stockiaLine),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 30,
            height: 30,
            decoration: BoxDecoration(
              color: soft,
              borderRadius: BorderRadius.circular(9),
            ),
            child: Icon(icon, size: 16, color: color),
          ),
          const SizedBox(height: 8),
          Text(
            value,
            style: TextStyle(
              color: color,
              fontSize: 24,
              height: 1,
              fontWeight: FontWeight.w800,
              letterSpacing: -0.6,
            ),
          ),
          const SizedBox(height: 3),
          Text(
            label,
            maxLines: 2,
            style: const TextStyle(
              color: stockiaInk,
              fontSize: 10.5,
              height: 1.2,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 3),
          Text(
            hint,
            maxLines: 2,
            style: const TextStyle(
              color: stockiaMuted,
              fontSize: 9,
              height: 1.25,
            ),
          ),
        ],
      ),
    );
  }
}

class _LinkCard extends StatelessWidget {
  const _LinkCard({
    required this.icon,
    required this.color,
    required this.soft,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final IconData icon;
  final Color color;
  final Color soft;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(15),
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(15),
          border: Border.all(color: stockiaLine),
        ),
        child: Row(
          children: [
            Container(
              width: 38,
              height: 38,
              decoration: BoxDecoration(
                color: soft,
                borderRadius: BorderRadius.circular(11),
              ),
              child: Icon(icon, size: 19, color: color),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      color: stockiaInk,
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 1),
                  Text(
                    subtitle,
                    style: const TextStyle(
                      color: stockiaMuted,
                      fontSize: 10.5,
                      height: 1.3,
                    ),
                  ),
                ],
              ),
            ),
            const Icon(
              Icons.arrow_forward_ios_rounded,
              size: 13,
              color: stockiaMuted,
            ),
          ],
        ),
      ),
    );
  }
}
