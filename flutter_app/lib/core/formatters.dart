import 'package:intl/intl.dart';

import '../models/models.dart';

String numberLabel(num value) => NumberFormat.decimalPattern('es_PE').format(value);

String weightLabel(num grams) {
  final value = grams.toDouble();
  if (value >= 1000) {
    return '${NumberFormat('#,##0.##', 'es_PE').format(value / 1000)} kg';
  }
  return '${numberLabel(value.round())} g';
}

String dateTimeLabel(DateTime? value) {
  if (value == null) return 'Sin lecturas';
  return DateFormat('d MMM, HH:mm', 'es').format(value.toLocal());
}

String relativeTime(DateTime? value) {
  if (value == null) return '';
  final diff = DateTime.now().difference(value);
  final minutes = diff.inMinutes;
  if (minutes < 1) return 'hace un momento';
  if (minutes < 60) return 'hace $minutes min';
  final hours = diff.inHours;
  if (hours < 24) return 'hace $hours h';
  final days = diff.inDays;
  if (days == 1) return 'ayer';
  return 'hace $days días';
}

String greeting([DateTime? date]) {
  final hour = (date ?? DateTime.now()).hour;
  if (hour < 12) return 'Buenos días';
  if (hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

double stockFill(Shelf shelf) {
  final capacity = shelf.capacity <= 0 ? 1 : shelf.capacity;
  return ((shelf.quantity / capacity) * 100).clamp(0, 100).toDouble();
}

int suggestedRestock(Shelf shelf) {
  final target = (shelf.capacity * 0.8).ceil();
  final missing = target - shelf.quantity;
  return missing < 1 ? 1 : missing;
}

String supplierDraft(Shelf shelf, String companyName) {
  final supplier = shelf.supplier;
  final greetingName = (supplier?.contactName.isNotEmpty ?? false)
      ? supplier!.contactName
      : supplier?.name ?? 'equipo de compras';
  final summary = shelf.quantity == 0
      ? 'se agotó (0 unidades) y el mínimo es ${shelf.minStock}'
      : 'está en ${shelf.quantity} unidades, por debajo del mínimo de ${shelf.minStock}';
  return 'Hola $greetingName, te escribimos de $companyName. '
      'El producto ${shelf.productName} (SKU ${shelf.sku}) $summary en ${shelf.name}. '
      '¿Podrías confirmarnos disponibilidad y tiempo de reposición? Gracias.';
}

String statusLabel(String status) {
  switch (status) {
    case 'empty':
      return 'Agotado';
    case 'low':
      return 'Stock bajo';
    case 'anomaly':
      return 'Peso irregular';
    default:
      return 'Stock OK';
  }
}
