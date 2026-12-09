import 'package:flutter/material.dart';

import '../core/app_theme.dart';
import 'status_meta.dart';

class StatusPill extends StatelessWidget {
  const StatusPill({super.key, required this.status, this.compact = false});

  final String status;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final meta = StatusMeta.of(status);
    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: compact ? 8 : 10,
        vertical: compact ? 4 : 5,
      ),
      decoration: BoxDecoration(
        color: meta.soft,
        borderRadius: BorderRadius.circular(99),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(
              color: meta.color,
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: 5),
          Text(
            meta.label,
            style: TextStyle(
              color: meta.color,
              fontSize: compact ? 10 : 11,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
      ),
    );
  }
}

class ToneBanner extends StatelessWidget {
  const ToneBanner({
    super.key,
    required this.icon,
    required this.title,
    required this.message,
    this.action,
    this.tone = BannerTone.neutral,
  });

  final IconData icon;
  final String title;
  final String message;
  final Widget? action;
  final BannerTone tone;

  @override
  Widget build(BuildContext context) {
    late Color background;
    late Color border;
    late Color foreground;
    switch (tone) {
      case BannerTone.success:
        background = const Color(0xFFE9F6F0);
        border = const Color(0xFFCBE9DC);
        foreground = stockiaPrimary;
        break;
      case BannerTone.warning:
        background = const Color(0xFFFDF5E8);
        border = const Color(0xFFF4E3C4);
        foreground = stockiaWarning;
        break;
      case BannerTone.neutral:
        background = Colors.white;
        border = stockiaLine;
        foreground = stockiaMuted;
        break;
    }
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: background,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: border),
      ),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 21, color: foreground),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(
                    color: stockiaInk,
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  message,
                  style: const TextStyle(
                    color: stockiaMuted,
                    fontSize: 12,
                    height: 1.4,
                  ),
                ),
              ],
            ),
          ),
          if (action != null) ...[
            const SizedBox(width: 8),
            action!,
          ],
        ],
      ),
    );
  }
}

enum BannerTone { success, warning, neutral }
