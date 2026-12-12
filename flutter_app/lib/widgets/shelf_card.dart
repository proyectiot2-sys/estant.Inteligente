import 'package:flutter/material.dart';

import '../core/app_theme.dart';
import '../core/formatters.dart';
import '../models/models.dart';
import 'status_meta.dart';
import 'status_pill.dart';

class ShelfCard extends StatelessWidget {
  const ShelfCard({
    super.key,
    required this.shelf,
    required this.onNotify,
    required this.onAssignProvider,
    this.lastMessage,
  });

  final Shelf shelf;
  final SupplierMessage? lastMessage;
  final VoidCallback onNotify;
  final VoidCallback onAssignProvider;

  @override
  Widget build(BuildContext context) {
    final meta = StatusMeta.of(shelf.status);
    final attention = shelf.status != 'ok';
    final fill = stockFill(shelf);
    final supplier = shelf.supplier;

    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(
          color: attention ? meta.soft : stockiaLine,
          width: attention ? 1.4 : 1,
        ),
        boxShadow: const [
          BoxShadow(
            color: Color(0x0A13231F),
            blurRadius: 16,
            offset: Offset(0, 6),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(
                  color: meta.soft,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(meta.icon, color: meta.color, size: 21),
              ),
              const SizedBox(width: 11),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      shelf.productName,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: stockiaInk,
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.2,
                      ),
                    ),
                    const SizedBox(height: 3),
                    Text(
                      '${shelf.name} · ${shelf.sensorId}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: stockiaMuted,
                        fontSize: 11.5,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              StatusPill(status: shelf.status),
            ],
          ),
          const SizedBox(height: 15),
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${shelf.quantity}',
                    style: TextStyle(
                      color: attention ? meta.color : stockiaInk,
                      fontSize: 30,
                      height: 1,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -1,
                    ),
                  ),
                  const SizedBox(height: 2),
                  const Text(
                    'unidades',
                    style: TextStyle(color: stockiaMuted, fontSize: 10.5),
                  ),
                ],
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(99),
                      child: LinearProgressIndicator(
                        value: fill / 100,
                        minHeight: 8,
                        backgroundColor: const Color(0xFFEDF2F0),
                        valueColor: AlwaysStoppedAnimation<Color>(meta.color),
                      ),
                    ),
                    const SizedBox(height: 5),
                    Text(
                      '${fill.round()}% de ${shelf.capacity} de capacidad',
                      style: const TextStyle(
                        color: stockiaMuted,
                        fontSize: 10.5,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 14),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(
                    '${shelf.minStock}',
                    style: const TextStyle(
                      color: stockiaInk,
                      fontSize: 18,
                      height: 1,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 2),
                  const Text(
                    'mínimo',
                    style: TextStyle(color: stockiaMuted, fontSize: 10.5),
                  ),
                ],
              ),
            ],
          ),
          const SizedBox(height: 13),
          Wrap(
            spacing: 7,
            runSpacing: 7,
            children: [
              _Tag(icon: Icons.scale_outlined, label: weightLabel(shelf.weight)),
              _Tag(
                icon: Icons.inventory_2_outlined,
                label: '${weightLabel(shelf.unitWeight)} por unidad',
              ),
              _Tag(label: 'SKU ${shelf.sku}'),
              if (!shelf.online)
                const _Tag(
                  icon: Icons.wifi_off_rounded,
                  label: 'Sensor sin señal',
                  danger: true,
                ),
            ],
          ),
          const SizedBox(height: 13),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 9),
            decoration: BoxDecoration(
              color: supplier == null
                  ? const Color(0xFFFDF7EA)
                  : const Color(0xFFF5F8F7),
              borderRadius: BorderRadius.circular(11),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(
                  Icons.local_shipping_outlined,
                  size: 16,
                  color: supplier == null ? stockiaWarning : stockiaMuted,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        supplier?.name ?? 'Sin proveedor asignado',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: supplier == null ? stockiaWarning : stockiaInk,
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 1),
                      Text(
                        supplier == null
                            ? 'Asígnalo para poder enviar el aviso de reposición.'
                            : [
                                supplier.contactName.isEmpty
                                    ? 'Sin contacto'
                                    : supplier.contactName,
                                if (supplier.phone.isNotEmpty) supplier.phone,
                              ].join(' · '),
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: stockiaMuted,
                          fontSize: 10.5,
                          height: 1.35,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          if (lastMessage != null) ...[
            const SizedBox(height: 9),
            Text(
              'Último aviso ${relativeTime(lastMessage!.createdAt)} · ${_channelLabel(lastMessage!.channel)}',
              style: const TextStyle(
                color: stockiaMuted,
                fontSize: 10.5,
                fontStyle: FontStyle.italic,
              ),
            ),
          ],
          const SizedBox(height: 13),
          Row(
            children: [
              Expanded(
                child: supplier != null
                    ? FilledButton.icon(
                        onPressed: onNotify,
                        icon: const Icon(Icons.send_rounded, size: 16),
                        label: const Text('Avisar al proveedor'),
                        style: FilledButton.styleFrom(
                          minimumSize: const Size(0, 42),
                          textStyle: const TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      )
                    : OutlinedButton.icon(
                        onPressed: onAssignProvider,
                        icon: const Icon(Icons.add_rounded, size: 16),
                        label: const Text('Asignar proveedor'),
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size(0, 42),
                          textStyle: const TextStyle(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
              ),
              if (attention) ...[
                const SizedBox(width: 10),
                Text(
                  'Pedir ~${suggestedRestock(shelf)} u.',
                  style: TextStyle(
                    color: meta.color,
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ],
            ],
          ),
        ],
      ),
    );
  }

  String _channelLabel(String channel) {
    switch (channel) {
      case 'whatsapp':
        return 'WhatsApp';
      case 'email':
        return 'correo';
      default:
        return 'registro';
    }
  }
}

class _Tag extends StatelessWidget {
  const _Tag({this.icon, required this.label, this.danger = false});

  final IconData? icon;
  final String label;
  final bool danger;

  @override
  Widget build(BuildContext context) {
    final color = danger ? stockiaDanger : stockiaMuted;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: const Color(0xFFF5F8F7),
        borderRadius: BorderRadius.circular(99),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 12, color: color),
            const SizedBox(width: 4),
          ],
          Text(
            label,
            style: TextStyle(
              color: color,
              fontSize: 10.5,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}
