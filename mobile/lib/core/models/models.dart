Map<String, dynamic> asMap(dynamic value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map) return Map<String, dynamic>.from(value);
  return <String, dynamic>{};
}

List<dynamic> asList(dynamic value) {
  if (value is List) return value;
  return const [];
}

String asString(dynamic value, [String fallback = '']) {
  if (value == null) return fallback;
  return value.toString();
}

int asInt(dynamic value, [int fallback = 0]) {
  if (value is int) return value;
  if (value is num) return value.round();
  return int.tryParse(value?.toString() ?? '') ?? fallback;
}

double asDouble(dynamic value, [double fallback = 0]) {
  if (value is double) return value;
  if (value is num) return value.toDouble();
  return double.tryParse(value?.toString() ?? '') ?? fallback;
}

bool asBool(dynamic value, [bool fallback = false]) {
  if (value is bool) return value;
  return fallback;
}

String idOf(dynamic value) {
  if (value is Map) return asString(value['_id'] ?? value['id']);
  return asString(value);
}

class UserProfile {
  UserProfile({
    required this.id,
    required this.name,
    required this.email,
    required this.phone,
    required this.role,
    required this.language,
    required this.status,
    required this.verified,
    required this.kycStatus,
    this.avatar = '',
    this.whatsappNumber = '',
    this.verificationBadge = 'none',
  });

  final String id;
  final String name;
  final String email;
  final String phone;
  final String role;
  final String language;
  final String status;
  final bool verified;
  final String kycStatus;
  final String avatar;
  final String whatsappNumber;
  final String verificationBadge;

  factory UserProfile.fromJson(Map<String, dynamic> json) {
    return UserProfile(
      id: idOf(json),
      name: asString(json['name']),
      email: asString(json['email']),
      phone: asString(json['phone']),
      role: asString(json['role'], 'client'),
      language: asString(json['language'], 'en'),
      status: asString(json['status'], 'active'),
      verified: asBool(json['verified']),
      kycStatus: asString(json['kycStatus'], 'none'),
      avatar: asString(json['avatar']),
      whatsappNumber: asString(json['whatsappNumber']),
      verificationBadge: asString(json['verificationBadge'], 'none'),
    );
  }
}

class Listing {
  Listing({
    required this.id,
    required this.title,
    required this.description,
    required this.category,
    required this.status,
    required this.city,
    required this.price,
    this.address = '',
    this.neighbourhood = '',
    this.bedrooms = 0,
    this.bathrooms = 0,
    this.size = 0,
    this.amenities = const [],
    this.photos = const [],
    this.verified = false,
    this.featured = false,
    this.viewCount = 0,
    this.owner,
  });

  final String id;
  final String title;
  final String description;
  final String category;
  final String status;
  final String city;
  final int price;
  final String address;
  final String neighbourhood;
  final int bedrooms;
  final int bathrooms;
  final int size;
  final List<String> amenities;
  final List<String> photos;
  final bool verified;
  final bool featured;
  final int viewCount;
  final UserProfile? owner;

  factory Listing.fromJson(Map<String, dynamic> json) {
    final ownerRaw = json['ownerId'];
    return Listing(
      id: idOf(json),
      title: asString(json['title']),
      description: asString(json['description']),
      category: asString(json['category']),
      status: asString(json['status'], 'rent'),
      city: asString(json['city']),
      price: asInt(json['price']),
      address: asString(json['address']),
      neighbourhood: asString(json['neighbourhood']),
      bedrooms: asInt(json['bedrooms']),
      bathrooms: asInt(json['bathrooms']),
      size: asInt(json['size']),
      amenities: asList(json['amenities']).map(asString).toList(),
      photos: asList(json['photos']).map(asString).toList(),
      verified: asBool(json['verified']),
      featured: asBool(json['featured']),
      viewCount: asInt(json['viewCount']),
      owner: ownerRaw is Map ? UserProfile.fromJson(asMap(ownerRaw)) : null,
    );
  }
}

class ServiceCategory {
  ServiceCategory({
    required this.key,
    required this.labelEn,
    required this.labelFr,
    this.icon = '',
    this.priceXaf = 0,
    this.unit = 'job',
  });

  final String key;
  final String labelEn;
  final String labelFr;
  final String icon;
  final int priceXaf;
  final String unit;

  String label(String lang) => lang == 'fr' ? labelFr : labelEn;

  factory ServiceCategory.fromJson(Map<String, dynamic> json) {
    return ServiceCategory(
      key: asString(json['key']),
      labelEn: asString(json['labelEn']),
      labelFr: asString(json['labelFr']),
      icon: asString(json['icon']),
      priceXaf: asInt(json['priceXaf']),
      unit: asString(json['unit'], 'job'),
    );
  }
}

class ConciergeCatalogItem {
  ConciergeCatalogItem({
    required this.type,
    required this.priceXaf,
    required this.requiresQuote,
  });

  final String type;
  final int priceXaf;
  final bool requiresQuote;

  factory ConciergeCatalogItem.fromJson(Map<String, dynamic> json) {
    return ConciergeCatalogItem(
      type: asString(json['type']),
      priceXaf: asInt(json['priceXaf']),
      requiresQuote: asBool(json['requiresQuote']),
    );
  }
}

class ServiceProvider {
  ServiceProvider({
    required this.id,
    required this.type,
    this.bio = '',
    this.skills = const [],
    this.experienceYears = 0,
    this.serviceAreas = const [],
    this.hourly = 0,
    this.daily = 0,
    this.rateXaf = 0,
    this.rateUnit = 'hour',
    this.catalogRateXaf = 0,
    this.rating = 0,
    this.verified = false,
    this.user,
  });

  final String id;
  final String type;
  final String bio;
  final List<String> skills;
  final int experienceYears;
  final List<String> serviceAreas;
  final int hourly;
  final int daily;
  final int rateXaf;
  final String rateUnit;
  final int catalogRateXaf;
  final double rating;
  final bool verified;
  final UserProfile? user;

  String get displayName => user?.name.isNotEmpty == true ? user!.name : type;

  int get displayRate {
    if (rateXaf > 0) return rateXaf;
    if (hourly > 0) return hourly;
    if (daily > 0) return daily;
    return catalogRateXaf;
  }

  factory ServiceProvider.fromJson(Map<String, dynamic> json) {
    final pricing = asMap(json['pricing']);
    final userRaw = json['userId'];
    return ServiceProvider(
      id: idOf(json),
      type: asString(json['type']),
      bio: asString(json['bio']),
      skills: asList(json['skills']).map(asString).toList(),
      experienceYears: asInt(json['experienceYears']),
      serviceAreas: asList(json['serviceAreas']).map(asString).toList(),
      hourly: asInt(pricing['hourly'] ?? pricing['amount']),
      daily: asInt(pricing['daily']),
      rateXaf: asInt(json['rateXaf']),
      rateUnit: asString(json['rateUnit'], asInt(pricing['hourly']) > 0 ? 'hour' : (asInt(pricing['daily']) > 0 ? 'day' : 'job')),
      catalogRateXaf: asInt(json['catalogRateXaf']),
      rating: asDouble(json['rating']),
      verified: asBool(json['verified']),
      user: userRaw is Map ? UserProfile.fromJson(asMap(userRaw)) : null,
    );
  }
}

class Booking {
  Booking({
    required this.ref,
    required this.serviceType,
    required this.status,
    required this.price,
    required this.paymentStatus,
    this.location = '',
    this.city = '',
    this.date,
    this.time = '',
    this.requirements = '',
  });

  final String ref;
  final String serviceType;
  final String status;
  final int price;
  final String paymentStatus;
  final String location;
  final String city;
  final DateTime? date;
  final String time;
  final String requirements;

  factory Booking.fromJson(Map<String, dynamic> json) {
    return Booking(
      ref: asString(json['ref']),
      serviceType: asString(json['serviceType']),
      status: asString(json['status'], 'submitted'),
      price: asInt(json['price']),
      paymentStatus: asString(json['paymentStatus'], 'unpaid'),
      location: asString(json['location']),
      city: asString(json['city']),
      date: DateTime.tryParse(asString(json['date'])),
      time: asString(json['time']),
      requirements: asString(json['requirements']),
    );
  }
}

class ConciergeRequest {
  ConciergeRequest({
    required this.ref,
    required this.type,
    required this.details,
    required this.status,
    required this.cost,
    required this.paymentStatus,
    this.quoteStatus = 'quoted',
    this.location = '',
    this.city = '',
  });

  final String ref;
  final String type;
  final String details;
  final String status;
  final int cost;
  final String paymentStatus;
  final String quoteStatus;
  final String location;
  final String city;

  bool get awaitingQuote => cost <= 0 || quoteStatus == 'pending_quote';

  factory ConciergeRequest.fromJson(Map<String, dynamic> json) {
    return ConciergeRequest(
      ref: asString(json['ref']),
      type: asString(json['type']),
      details: asString(json['details']),
      status: asString(json['status'], 'submitted'),
      cost: asInt(json['cost']),
      paymentStatus: asString(json['paymentStatus'], 'unpaid'),
      quoteStatus: asString(json['quoteStatus'], asInt(json['cost']) > 0 ? 'quoted' : 'pending_quote'),
      location: asString(json['location']),
      city: asString(json['city']),
    );
  }
}

class JobPost {
  JobPost({
    required this.id,
    required this.title,
    required this.category,
    required this.location,
    required this.description,
    this.city = '',
    this.type = 'full_time',
    this.requirements = '',
    this.salary = '',
    this.featured = false,
    this.employerName = '',
  });

  final String id;
  final String title;
  final String category;
  final String location;
  final String description;
  final String city;
  final String type;
  final String requirements;
  final String salary;
  final bool featured;
  final String employerName;

  factory JobPost.fromJson(Map<String, dynamic> json) {
    final employer = json['employerId'];
    return JobPost(
      id: idOf(json),
      title: asString(json['title']),
      category: asString(json['category']),
      location: asString(json['location']),
      description: asString(json['description']),
      city: asString(json['city']),
      type: asString(json['type'], 'full_time'),
      requirements: asString(json['requirements']),
      salary: asString(json['salary']),
      featured: asBool(json['featured']),
      employerName: employer is Map ? asString(employer['name']) : '',
    );
  }
}

class PaymentRecord {
  PaymentRecord({
    required this.ref,
    required this.provider,
    required this.amount,
    required this.status,
    this.phone = '',
    this.bookingRef = '',
    this.conciergeRef = '',
    this.transactionId = '',
    this.paymentUrl = '',
    this.simulated = false,
  });

  final String ref;
  final String provider;
  final int amount;
  final String status;
  final String phone;
  final String bookingRef;
  final String conciergeRef;
  final String transactionId;
  final String paymentUrl;
  final bool simulated;

  bool get isPaid => status == 'success' || status == 'completed';
  bool get isTerminal =>
      isPaid || status == 'failed' || status == 'expired' || status == 'refunded';

  factory PaymentRecord.fromJson(Map<String, dynamic> json) {
    final gateway = asMap(json['gatewayResponse']);
    return PaymentRecord(
      ref: asString(json['ref']),
      provider: asString(json['provider']),
      amount: asInt(json['amount']),
      status: asString(json['status'], 'pending'),
      phone: asString(json['phone']),
      bookingRef: asString(json['bookingRef']),
      conciergeRef: asString(json['conciergeRef']),
      transactionId: asString(json['transactionId']),
      paymentUrl: asString(json['paymentUrl']),
      simulated: asBool(gateway['simulated']),
    );
  }
}

class PaymentReceipt {
  PaymentReceipt({
    required this.ref,
    required this.provider,
    required this.amount,
    required this.phone,
    this.transactionId = '',
    this.bookingRef = '',
    this.conciergeRef = '',
    this.status = 'completed',
  });

  final String ref;
  final String provider;
  final int amount;
  final String phone;
  final String transactionId;
  final String bookingRef;
  final String conciergeRef;
  final String status;

  factory PaymentReceipt.fromJson(Map<String, dynamic> json) {
    return PaymentReceipt(
      ref: asString(json['ref']),
      provider: asString(json['provider']),
      amount: asInt(json['amount']),
      phone: asString(json['phone']),
      transactionId: asString(json['transactionId']),
      bookingRef: asString(json['bookingRef']),
      conciergeRef: asString(json['conciergeRef']),
      status: asString(json['status'], 'completed'),
    );
  }
}

class PaginationMeta {
  PaginationMeta({this.page = 1, this.limit = 20, this.total = 0, this.pages = 1});

  final int page;
  final int limit;
  final int total;
  final int pages;

  factory PaginationMeta.fromJson(Map<String, dynamic>? json) {
    if (json == null) return PaginationMeta();
    return PaginationMeta(
      page: asInt(json['page'], 1),
      limit: asInt(json['limit'], 20),
      total: asInt(json['total']),
      pages: asInt(json['pages'], 1),
    );
  }
}
