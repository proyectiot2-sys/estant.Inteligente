String _text(Object? value, [String fallback = '']) {
  if (value == null) return fallback;
  return value.toString();
}

double _number(Object? value) {
  if (value is num) return value.toDouble();
  return double.tryParse(value?.toString() ?? '') ?? 0;
}

int _integer(Object? value) {
  if (value is num) return value.toInt();
  return int.tryParse(value?.toString() ?? '') ?? 0;
}

DateTime? _date(Object? value) {
  if (value == null) return null;
  return DateTime.tryParse(value.toString());
}

Map<String, dynamic>? _map(Object? value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map) return Map<String, dynamic>.from(value);
  return null;
}

class AppUser {
  const AppUser({
    required this.id,
    required this.name,
    required this.email,
    required this.role,
  });

  final String id;
  final String name;
  final String email;
  final String role;

  bool get canEdit => role == 'admin' || role == 'operator';

  String get initials {
    final parts = name.trim().split(RegExp(r'\s+')).where((part) => part.isNotEmpty);
    return parts.map((part) => part[0]).join().toUpperCase().padRight(2).substring(0, 2);
  }

  factory AppUser.fromJson(Map<String, dynamic> json) => AppUser(
        id: _text(json['id']),
        name: _text(json['name'], 'Usuario'),
        email: _text(json['email']),
        role: _text(json['role'], 'viewer'),
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'email': email,
        'role': role,
      };
}

class AppSettings {
  const AppSettings({this.companyName = 'Stockia', this.primaryColor = '#0D6B56'});

  final String companyName;
  final String primaryColor;

  factory AppSettings.fromJson(Map<String, dynamic> json) => AppSettings(
        companyName: _text(json['companyName'], 'Stockia'),
        primaryColor: _text(json['primaryColor'], '#0D6B56'),
      );
}

class SupplierRef {
  const SupplierRef({
    required this.id,
    required this.name,
    this.contactName = '',
    this.email = '',
    this.phone = '',
  });

  final String id;
  final String name;
  final String contactName;
  final String email;
  final String phone;

  factory SupplierRef.fromJson(Map<String, dynamic> json) => SupplierRef(
        id: _text(json['id']),
        name: _text(json['name']),
        contactName: _text(json['contactName']),
        email: _text(json['email']),
        phone: _text(json['phone']),
      );
}

class Supplier {
  const Supplier({
    required this.id,
    required this.name,
    this.contactName = '',
    this.email = '',
    this.phone = '',
    this.notes = '',
    this.productCount = 0,
  });

  final String id;
  final String name;
  final String contactName;
  final String email;
  final String phone;
  final String notes;
  final int productCount;

  factory Supplier.fromJson(Map<String, dynamic> json) => Supplier(
        id: _text(json['id']),
        name: _text(json['name']),
        contactName: _text(json['contactName']),
        email: _text(json['email']),
        phone: _text(json['phone']),
        notes: _text(json['notes']),
        productCount: _integer(json['productCount']),
      );
}

class Product {
  const Product({
    required this.id,
    required this.name,
    required this.sku,
    required this.category,
    required this.unitWeight,
    this.description = '',
    this.supplierId,
    this.supplier,
  });

  final String id;
  final String name;
  final String sku;
  final String category;
  final double unitWeight;
  final String description;
  final String? supplierId;
  final SupplierRef? supplier;

  factory Product.fromJson(Map<String, dynamic> json) => Product(
        id: _text(json['id']),
        name: _text(json['name']),
        sku: _text(json['sku']),
        category: _text(json['category']),
        unitWeight: _number(json['unitWeight']),
        description: _text(json['description']),
        supplierId: json['supplierId'] == null ? null : _text(json['supplierId']),
        supplier: _map(json['supplier']) == null ? null : SupplierRef.fromJson(_map(json['supplier'])!),
      );
}

class Shelf {
  const Shelf({
    required this.id,
    required this.name,
    required this.sensorId,
    required this.location,
    required this.productId,
    required this.productName,
    required this.sku,
    required this.category,
    required this.unitWeight,
    required this.minStock,
    required this.capacity,
    required this.weight,
    required this.quantity,
    required this.status,
    required this.online,
    this.lastReading,
    this.supplier,
  });

  final String id;
  final String name;
  final String sensorId;
  final String location;
  final String productId;
  final String productName;
  final String sku;
  final String category;
  final double unitWeight;
  final int minStock;
  final int capacity;
  final double weight;
  final int quantity;
  final String status;
  final bool online;
  final DateTime? lastReading;
  final SupplierRef? supplier;

  bool get isCritical => status != 'ok';
  bool get hasSupplier => supplier != null;

  factory Shelf.fromJson(Map<String, dynamic> json) => Shelf(
        id: _text(json['id']),
        name: _text(json['name']),
        sensorId: _text(json['sensorId']),
        location: _text(json['location']),
        productId: _text(json['productId']),
        productName: _text(json['productName']),
        sku: _text(json['sku']),
        category: _text(json['category']),
        unitWeight: _number(json['unitWeight']),
        minStock: _integer(json['minStock']),
        capacity: _integer(json['capacity']),
        weight: _number(json['weight']),
        quantity: _integer(json['quantity']),
        status: _text(json['status'], 'ok'),
        online: json['online'] == true,
        lastReading: _date(json['lastReading']),
        supplier: _map(json['supplier']) == null ? null : SupplierRef.fromJson(_map(json['supplier'])!),
      );
}

class SupplierMessage {
  const SupplierMessage({
    required this.id,
    required this.supplierName,
    required this.productName,
    required this.shelfName,
    required this.channel,
    required this.message,
    this.supplierId = '',
    this.productId = '',
    this.shelfId = '',
    this.createdAt,
    this.createdByName = '',
  });

  final String id;
  final String supplierId;
  final String supplierName;
  final String productId;
  final String productName;
  final String shelfId;
  final String shelfName;
  final String channel;
  final String message;
  final DateTime? createdAt;
  final String createdByName;

  factory SupplierMessage.fromJson(Map<String, dynamic> json) => SupplierMessage(
        id: _text(json['id']),
        supplierId: _text(json['supplierId']),
        supplierName: _text(json['supplierName']),
        productId: _text(json['productId']),
        productName: _text(json['productName']),
        shelfId: _text(json['shelfId']),
        shelfName: _text(json['shelfName']),
        channel: _text(json['channel'], 'record'),
        message: _text(json['message']),
        createdAt: _date(json['createdAt']),
        createdByName: _text(json['createdByName']),
      );
}

class StockAlert {
  const StockAlert({
    required this.id,
    required this.type,
    required this.severity,
    required this.title,
    required this.message,
    required this.shelfName,
    required this.productName,
    required this.read,
    this.createdAt,
  });

  final String id;
  final String type;
  final String severity;
  final String title;
  final String message;
  final String shelfName;
  final String productName;
  final bool read;
  final DateTime? createdAt;

  factory StockAlert.fromJson(Map<String, dynamic> json) => StockAlert(
        id: _text(json['id']),
        type: _text(json['type']),
        severity: _text(json['severity']),
        title: _text(json['title']),
        message: _text(json['message']),
        shelfName: _text(json['shelfName']),
        productName: _text(json['productName']),
        read: json['read'] == true,
        createdAt: _date(json['createdAt']),
      );
}

class MessageLinks {
  const MessageLinks({this.whatsapp, this.email});

  final String? whatsapp;
  final String? email;

  factory MessageLinks.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const MessageLinks();
    return MessageLinks(
      whatsapp: json['whatsapp'] == null ? null : _text(json['whatsapp']),
      email: json['email'] == null ? null : _text(json['email']),
    );
  }
}

class SupplierMessageResult {
  const SupplierMessageResult({required this.message, required this.links});

  final SupplierMessage message;
  final MessageLinks links;

  factory SupplierMessageResult.fromJson(Map<String, dynamic> json) {
    final rawMessage = _map(json['message']);
    return SupplierMessageResult(
      message: rawMessage == null
          ? const SupplierMessage(
              id: '',
              supplierName: '',
              productName: '',
              shelfName: '',
              channel: 'record',
              message: '',
            )
          : SupplierMessage.fromJson(rawMessage),
      links: MessageLinks.fromJson(_map(json['links'])),
    );
  }
}
