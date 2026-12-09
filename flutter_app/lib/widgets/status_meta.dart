import 'package:flutter/material.dart';

import '../core/app_theme.dart';

class StatusMeta {
  const StatusMeta({
    required this.label,
    required this.color,
    required this.soft,
    required this.icon,
  });

  final String label;
  final Color color;
  final Color soft;
  final IconData icon;

  static StatusMeta of(String status) {
    switch (status) {
      case 'empty':
        return const StatusMeta(
          label: 'Agotado',
          color: stockiaDanger,
          soft: Color(0xFFFBE9E9),
          icon: Icons.error_outline_rounded,
        );
      case 'low':
        return const StatusMeta(
          label: 'Stock bajo',
          color: stockiaWarning,
          soft: Color(0xFFFDF1DF),
          icon: Icons.notifications_active_outlined,
        );
      case 'anomaly':
        return const StatusMeta(
          label: 'Peso irregular',
          color: Color(0xFF6B4E9B),
          soft: Color(0xFFF0EAF9),
          icon: Icons.scale_outlined,
        );
      default:
        return const StatusMeta(
          label: 'Stock OK',
          color: stockiaPrimary,
          soft: Color(0xFFE4F2EC),
          icon: Icons.inventory_2_outlined,
        );
    }
  }
}
