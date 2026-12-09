import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../app_state.dart';
import '../core/app_theme.dart';
import '../core/formatters.dart';
import '../models/models.dart';
import '../services/api_client.dart';
import '../widgets/empty_state.dart';

class ActivityScreen extends StatefulWidget {
  const ActivityScreen({super.key});

  @override
  State<ActivityScreen> createState() => _ActivityScreenState();
}

class _ActivityScreenState extends State<ActivityScreen> {
  String _tab = 'messages';
  bool _marking = false;

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final unread = state.unreadAlerts;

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
                        'TRAZABILIDAD',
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
                              text: 'Actividad',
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
                        'Avisos enviados y alertas detectadas por tus sensores.',
                        style: TextStyle(
                          color: stockiaMuted,
                          fontSize: 12,
                          height: 1.4,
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
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(13),
                border: Border.all(color: stockiaLine),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: _TabButton(
                      label: 'Avisos a proveedores',
                      icon: Icons.send_outlined,
                      count: state.messages.length,
                      selected: _tab == 'messages',
                      onTap: () => setState(() => _tab = 'messages'),
                    ),
                  ),
                  const SizedBox(width: 4),
                  Expanded(
                    child: _TabButton(
                      label: 'Alertas',
                      icon: Icons.notifications_none_rounded,
                      count: state.alerts.length,
                      selected: _tab == 'alerts',
                      dot: unread > 0,
                      onTap: () => setState(() => _tab = 'alerts'),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 14),
            if (_tab == 'messages')
              _MessagesList(messages: state.messages)
            else ...[
              Row(
                children: [
                  Expanded(
                    child: Text(
                      unread > 0
                          ? '$unread alertas sin revisar'
                          : 'Todas las alertas están revisadas',
                      style: const TextStyle(
                        color: stockiaMuted,
                        fontSize: 11,
                      ),
                    ),
                  ),
                  OutlinedButton.icon(
                    onPressed: unread == 0 || _marking
                        ? null
                        : () => _markAll(state),
                    icon: _marking
                        ? const SizedBox(
                            width: 14,
                            height: 14,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.done_all_rounded, size: 16),
                    label: Text(
                      _marking ? 'Guardando…' : 'Marcar todas',
                    ),
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size(0, 36),
                      padding: const EdgeInsets.symmetric(horizontal: 10),
                      textStyle: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              _AlertsList(
                alerts: state.alerts,
                onTapAlert: (alert) => _markOne(state, alert),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Future<void> _markAll(AppState state) async {
    final messenger = ScaffoldMessenger.of(context);
    setState(() => _marking = true);
    try {
      await state.markAllAlertsRead();
      messenger.showSnackBar(
        const SnackBar(
          content: Text('Todas las alertas fueron marcadas como revisadas.'),
        ),
      );
    } on ApiException catch (err) {
      messenger.showSnackBar(SnackBar(content: Text(err.message)));
    } catch (_) {
      messenger.showSnackBar(
        const SnackBar(content: Text('No se pudieron marcar las alertas.')),
      );
    } finally {
      if (mounted) setState(() => _marking = false);
    }
  }

  Future<void> _markOne(AppState state, StockAlert alert) async {
    if (alert.read) return;
    try {
      await state.markAlertRead(alert.id);
    } catch (_) {
      // La alerta se marcará en el siguiente intento.
    }
  }
}

class _TabButton extends StatelessWidget {
  const _TabButton({
    required this.label,
    required this.icon,
    required this.count,
    required this.selected,
    required this.onTap,
    this.dot = false,
  });

  final String label;
  final IconData icon;
  final int count;
  final bool selected;
  final VoidCallback onTap;
  final bool dot;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(9),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 9),
        decoration: BoxDecoration(
          color: selected ? stockiaInk : Colors.transparent,
          borderRadius: BorderRadius.circular(9),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              icon,
              size: 15,
              color: selected ? Colors.white : stockiaMuted,
            ),
            const SizedBox(width: 5),
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: selected ? Colors.white : stockiaMuted,
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
            const SizedBox(width: 4),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
              decoration: BoxDecoration(
                color: selected
                    ? Colors.white.withValues(alpha: 0.2)
                    : const Color(0xFFF0F3F2),
                borderRadius: BorderRadius.circular(99),
              ),
              child: Text(
                '$count',
                style: TextStyle(
                  color: selected ? Colors.white : stockiaMuted,
                  fontSize: 9,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
            if (dot) ...[
              const SizedBox(width: 4),
              Container(
                width: 5,
                height: 5,
                decoration: const BoxDecoration(
                  color: stockiaDanger,
                  shape: BoxShape.circle,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _MessagesList extends StatelessWidget {
  const _MessagesList({required this.messages});

  final List<SupplierMessage> messages;

  @override
  Widget build(BuildContext context) {
    if (messages.isEmpty) {
      return const EmptyState(
        icon: Icons.send_outlined,
        title: 'Aún no hay avisos enviados',
        description:
            'Cuando avises a un proveedor desde una alerta de stock, quedará registrado aquí.',
      );
    }
    return Column(
      children: [
        for (var i = 0; i < messages.length; i++) ...[
          if (i > 0) const SizedBox(height: 9),
          _MessageCard(message: messages[i]),
        ],
      ],
    );
  }
}

class _MessageCard extends StatelessWidget {
  const _MessageCard({required this.message});

  final SupplierMessage message;

  @override
  Widget build(BuildContext context) {
    final meta = _channelMeta(message.channel);
    return Container(
      padding: const EdgeInsets.all(13),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(15),
        border: Border.all(color: stockiaLine),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: 34,
            height: 34,
            decoration: BoxDecoration(
              color: meta.soft,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(meta.icon, size: 17, color: meta.color),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        message.supplierName,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: stockiaInk,
                          fontSize: 12.5,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 7,
                        vertical: 2,
                      ),
                      decoration: BoxDecoration(
                        color: meta.soft,
                        borderRadius: BorderRadius.circular(99),
                      ),
                      child: Text(
                        meta.label,
                        style: TextStyle(
                          color: meta.color,
                          fontSize: 9,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    const SizedBox(width: 6),
                    Text(
                      relativeTime(message.createdAt),
                      style: const TextStyle(
                        color: stockiaMuted,
                        fontSize: 9.5,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 3),
                Text(
                  '${message.productName} · ${message.shelfName}',
                  style: const TextStyle(
                    color: stockiaPrimary,
                    fontSize: 10.5,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 5),
                Text(
                  message.message,
                  style: const TextStyle(
                    color: stockiaInk,
                    fontSize: 11,
                    height: 1.45,
                  ),
                ),
                const SizedBox(height: 6),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        dateTimeLabel(message.createdAt),
                        style: const TextStyle(
                          color: stockiaMuted,
                          fontSize: 9.5,
                        ),
                      ),
                    ),
                    if (message.createdByName.isNotEmpty)
                      Text(
                        'Por ${message.createdByName}',
                        style: const TextStyle(
                          color: stockiaMuted,
                          fontSize: 9.5,
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  _ChannelMeta _channelMeta(String channel) {
    switch (channel) {
      case 'whatsapp':
        return const _ChannelMeta(
          label: 'WhatsApp',
          icon: Icons.chat_bubble_outline_rounded,
          color: Color(0xFF1B8A52),
          soft: Color(0xFFE7F5EE),
        );
      case 'email':
        return const _ChannelMeta(
          label: 'Correo',
          icon: Icons.mail_outline_rounded,
          color: Color(0xFF4A6FA5),
          soft: Color(0xFFEAF0F9),
        );
      default:
        return const _ChannelMeta(
          label: 'Registrado',
          icon: Icons.history_rounded,
          color: stockiaMuted,
          soft: Color(0xFFF0F3F2),
        );
    }
  }
}

class _ChannelMeta {
  const _ChannelMeta({
    required this.label,
    required this.icon,
    required this.color,
    required this.soft,
  });

  final String label;
  final IconData icon;
  final Color color;
  final Color soft;
}

class _AlertsList extends StatelessWidget {
  const _AlertsList({required this.alerts, required this.onTapAlert});

  final List<StockAlert> alerts;
  final ValueChanged<StockAlert> onTapAlert;

  @override
  Widget build(BuildContext context) {
    if (alerts.isEmpty) {
      return const EmptyState(
        icon: Icons.shield_outlined,
        title: 'Sin alertas registradas',
        description:
            'Las alertas de stock, peso irregular o actividad fuera de horario aparecerán aquí.',
      );
    }
    return Column(
      children: [
        for (var i = 0; i < alerts.length; i++) ...[
          if (i > 0) const SizedBox(height: 9),
          _AlertCard(
            alert: alerts[i],
            onTap: () => onTapAlert(alerts[i]),
          ),
        ],
      ],
    );
  }
}

class _AlertCard extends StatelessWidget {
  const _AlertCard({required this.alert, required this.onTap});

  final StockAlert alert;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final critical = alert.severity == 'critical';
    final color = critical ? stockiaDanger : stockiaWarning;
    final soft = critical
        ? const Color(0xFFFBE9E9)
        : const Color(0xFFFDF1DF);
    final icon = _alertIcon(alert.type);

    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(15),
      child: Container(
        padding: const EdgeInsets.all(13),
        decoration: BoxDecoration(
          color: alert.read ? const Color(0xFFFAFBFB) : Colors.white,
          borderRadius: BorderRadius.circular(15),
          border: Border.all(color: alert.read ? stockiaLine : soft),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 34,
              height: 34,
              decoration: BoxDecoration(
                color: soft,
                borderRadius: BorderRadius.circular(10),
              ),
              child: Icon(icon, size: 17, color: color),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          alert.title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: stockiaInk,
                            fontSize: 12.5,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 7,
                          vertical: 2,
                        ),
                        decoration: BoxDecoration(
                          color: soft,
                          borderRadius: BorderRadius.circular(99),
                        ),
                        child: Text(
                          critical ? 'Crítica' : 'Aviso',
                          style: TextStyle(
                            color: color,
                            fontSize: 9,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      if (!alert.read) ...[
                        const SizedBox(width: 5),
                        Container(
                          width: 6,
                          height: 6,
                          decoration: const BoxDecoration(
                            color: stockiaDanger,
                            shape: BoxShape.circle,
                          ),
                        ),
                      ],
                      const SizedBox(width: 6),
                      Text(
                        relativeTime(alert.createdAt),
                        style: const TextStyle(
                          color: stockiaMuted,
                          fontSize: 9.5,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    alert.message,
                    style: TextStyle(
                      color: alert.read ? stockiaMuted : stockiaInk,
                      fontSize: 11,
                      height: 1.45,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          '${alert.productName} · ${alert.shelfName}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: stockiaMuted,
                            fontSize: 9.5,
                          ),
                        ),
                      ),
                      Text(
                        dateTimeLabel(alert.createdAt),
                        style: const TextStyle(
                          color: stockiaMuted,
                          fontSize: 9.5,
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  IconData _alertIcon(String type) {
    switch (type) {
      case 'empty':
        return Icons.remove_shopping_cart_outlined;
      case 'unknown_weight':
        return Icons.scale_outlined;
      case 'out_of_hours':
        return Icons.schedule_rounded;
      default:
        return Icons.warning_amber_rounded;
    }
  }
}
