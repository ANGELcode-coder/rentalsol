import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:smooth_mobile/core/models/models.dart';
import 'package:smooth_mobile/core/network/api_client.dart';
import 'package:smooth_mobile/core/network/api_exception.dart';
import 'package:smooth_mobile/core/storage/token_store.dart';

class RecordedCall {
  RecordedCall(this.method, this.path, {this.query, this.body});

  final String method;
  final String path;
  final Map<String, String>? query;
  final Object? body;
}

class FakeApiClient extends ApiClient {
  FakeApiClient({
    this.listings = const [],
    this.providers = const [],
    this.categories = const [],
    this.jobs = const [],
    this.bookings = const [],
    this.concierge = const [],
    this.user,
    this.failLogin = false,
  }) : super(
          tokenStore: MemoryTokenStore(),
          baseUrl: 'http://test.local/api/v1',
          httpClient: MockClient((request) async => http.Response('{}', 400)),
        );

  List<Map<String, dynamic>> listings;
  List<Map<String, dynamic>> providers;
  List<Map<String, dynamic>> categories;
  List<Map<String, dynamic>> jobs;
  List<Map<String, dynamic>> bookings;
  List<Map<String, dynamic>> concierge;
  Map<String, dynamic>? user;
  bool failLogin;
  final List<RecordedCall> calls = [];
  Map<String, dynamic>? lastInitiateBody;

  Map<String, dynamic> _ok(Map<String, dynamic> data) => {'success': true, 'data': data};

  @override
  Future<Map<String, dynamic>> get(String path, {Map<String, String>? query}) async {
    calls.add(RecordedCall('GET', path, query: query));
    if (path == '/auth/me' || path == '/users/me') {
      if (user == null) {
        throw ApiException(message: 'Unauthorized', code: 'UNAUTHORIZED', statusCode: 401);
      }
      return _ok({'user': user});
    }
    if (path == '/listings') {
      var items = listings;
      final city = query?['city'];
      if (city != null && city.isNotEmpty) {
        items = items.where((item) => item['city'] == city).toList();
      }
      return _ok({'listings': items});
    }
    if (path.startsWith('/listings/')) {
      final id = path.split('/').last;
      final listing = listings.cast<Map<String, dynamic>?>().firstWhere(
            (item) => item?['_id'] == id,
            orElse: () => listings.isEmpty ? null : listings.first,
          );
      return _ok({'listing': listing});
    }
    if (path == '/services/categories') {
      return _ok({'categories': categories, 'conciergeCatalog': sampleConciergeCatalog()});
    }
    if (path == '/concierge/catalog') {
      return _ok({'catalog': sampleConciergeCatalog()});
    }
    if (path == '/services/providers') {
      var items = providers;
      final type = query?['type'];
      if (type != null && type.isNotEmpty) {
        items = items.where((item) => item['type'] == type).toList();
      }
      return _ok({'providers': items});
    }
    if (path.startsWith('/services/providers/')) {
      final id = path.split('/').last;
      final provider = providers.cast<Map<String, dynamic>?>().firstWhere(
            (item) => item?['_id'] == id,
            orElse: () => providers.isEmpty ? null : providers.first,
          );
      return _ok({'provider': provider});
    }
    if (path == '/jobs') return _ok({'jobs': jobs});
    if (path.startsWith('/jobs/')) {
      return _ok({'job': jobs.isEmpty ? <String, dynamic>{} : jobs.first});
    }
    if (path == '/bookings/mine') return _ok({'bookings': bookings});
    if (path == '/concierge/mine') return _ok({'requests': concierge});
    if (path.startsWith('/payments/') && path.endsWith('/receipt')) {
      return _ok({
        'receipt': {
          'ref': 'PAY-TEST',
          'provider': lastInitiateBody?['provider'] ?? 'mtn_momo',
          'amount': lastInitiateBody?['amount'] ?? 15000,
          'phone': lastInitiateBody?['phone'] ?? '+237 670 000 001',
          'transactionId': 'TXN-1',
          'status': 'completed',
        },
      });
    }
    if (path.startsWith('/payments/')) {
      return _ok({
        'payment': {
          'ref': path.split('/').last,
          'provider': lastInitiateBody?['provider'] ?? 'mtn_momo',
          'amount': lastInitiateBody?['amount'] ?? 15000,
          'status': 'pending',
          'phone': lastInitiateBody?['phone'] ?? '',
        },
      });
    }
    return _ok(<String, dynamic>{});
  }

  @override
  Future<Map<String, dynamic>> post(String path, {Object? body}) async {
    calls.add(RecordedCall('POST', path, body: body));
    if (path == '/auth/login') {
      if (failLogin) {
        throw ApiException(message: 'Invalid credentials', code: 'UNAUTHORIZED', statusCode: 401);
      }
      user ??= {
        '_id': 'user-1',
        'name': 'Pauline Ngo',
        'email': 'pauline@smooth.cm',
        'phone': '+237699000001',
        'role': 'client',
        'language': 'en',
        'status': 'active',
        'verified': false,
        'kycStatus': 'none',
      };
      return _ok({'token': 'jwt-token', 'user': user});
    }
    if (path == '/auth/register') {
      user = asMap(body);
      user!['_id'] = 'user-2';
      user!['status'] = 'active';
      user!['kycStatus'] = 'none';
      user!['verified'] = false;
      return _ok({'token': 'jwt-token', 'user': user});
    }
    if (path == '/auth/forgot-password') {
      return {'success': true, 'message': 'sent'};
    }
    if (path == '/payments/initiate') {
      lastInitiateBody = asMap(body);
      return _ok({
        'payment': {
          'ref': 'PAY-TEST',
          'provider': lastInitiateBody!['provider'],
          'amount': lastInitiateBody!['amount'],
          'status': 'pending',
          'phone': lastInitiateBody!['phone'],
          'bookingRef': lastInitiateBody!['bookingRef'] ?? '',
          'conciergeRef': lastInitiateBody!['conciergeRef'] ?? '',
        },
        'paymentRef': 'PAY-TEST',
        'status': 'pending',
      });
    }
    if (path.startsWith('/listings/') && path.endsWith('/enquiry')) {
      return _ok({
        'enquiry': {'_id': 'enq-1'},
        'contactInfo': {'phone': '+237677000001', 'whatsapp': '+237677000001'},
      });
    }
    if (path == '/bookings') {
      return _ok({
        'booking': {
          'ref': 'BOK-TEST',
          'serviceType': asMap(body)['serviceType'],
          'status': 'submitted',
          'price': 5000,
          'paymentStatus': 'unpaid',
        },
      });
    }
    if (path == '/concierge') {
      return _ok({
        'request': {
          'ref': 'CON-TEST',
          'type': asMap(body)['type'],
          'details': asMap(body)['details'],
          'status': 'submitted',
          'cost': asMap(body)['type'] == 'admin' || asMap(body)['type'] == 'travel' ? 0 : 5000,
          'quoteStatus': asMap(body)['type'] == 'admin' || asMap(body)['type'] == 'travel' ? 'pending_quote' : 'quoted',
          'paymentStatus': 'unpaid',
        },
      });
    }
    return _ok(<String, dynamic>{});
  }

  @override
  Future<Map<String, dynamic>> put(String path, {Object? body}) async {
    calls.add(RecordedCall('PUT', path, body: body));
    if (path == '/users/me' && user != null) {
      user = {...user!, ...asMap(body)};
      return _ok({'user': user});
    }
    return _ok(<String, dynamic>{});
  }

  @override
  Future<Map<String, dynamic>> upload({
    required List<int> bytes,
    required String filename,
    String? purpose,
  }) async {
    calls.add(RecordedCall('UPLOAD', '/uploads', body: {'purpose': purpose, 'filename': filename}));
    if (purpose == 'kyc' && user != null) {
      user = {...user!, 'kycStatus': 'pending'};
    }
    return _ok({'id': 'up-1', 'url': '/api/v1/uploads/up-1', 'purpose': purpose});
  }
}

Map<String, dynamic> sampleListing({
  String id = 'list-1',
  String title = 'Bonapriso studio',
  String city = 'Douala',
}) {
  return {
    '_id': id,
    'title': title,
    'description': 'Bright studio near the mall.',
    'category': 'studio',
    'status': 'rent',
    'city': city,
    'neighbourhood': 'Bonapriso',
    'address': 'Rue Tokoto',
    'price': 150000,
    'bedrooms': 1,
    'bathrooms': 1,
    'photos': <String>[],
    'amenities': ['water', 'electricity'],
    'verified': true,
    'ownerId': {
      '_id': 'owner-1',
      'name': 'Jean Mbarga',
      'email': 'jean@smooth.cm',
      'phone': '+237677000001',
      'whatsappNumber': '+237677000001',
      'role': 'owner',
      'language': 'fr',
      'status': 'active',
      'verified': true,
      'kycStatus': 'approved',
    },
  };
}

Map<String, dynamic> sampleProvider({
  String id = 'prov-1',
  String type = 'caregiver',
  String name = 'Martine Fossi',
  bool verified = true,
}) {
  return {
    '_id': id,
    'type': type,
    'bio': 'Experienced home support.',
    'experienceYears': 5,
    'serviceAreas': ['Douala'],
    'verified': verified,
    'rating': 4.5,
    'pricing': {'hourly': 5000, 'daily': 25000},
    'rateXaf': 5000,
    'rateUnit': 'hour',
    'catalogRateXaf': 6000,
    'userId': {
      '_id': 'prov-user',
      'name': name,
      'email': 'martine@smooth.cm',
      'phone': '+237699000003',
      'role': 'provider',
      'language': 'fr',
      'status': 'active',
      'verified': true,
      'kycStatus': 'approved',
    },
  };
}

List<Map<String, dynamic>> sampleCategories() => [
      {'key': 'cleaning', 'labelEn': 'Cleaning', 'labelFr': 'Nettoyage', 'icon': 'cleaning', 'priceXaf': 5000, 'unit': 'hour'},
      {'key': 'caregiving', 'labelEn': 'Caregiving', 'labelFr': 'Soins à domicile', 'icon': 'caregiving', 'priceXaf': 6000, 'unit': 'hour'},
      {'key': 'chef', 'labelEn': 'House Chef', 'labelFr': 'Cuisinier', 'icon': 'chef', 'priceXaf': 30000, 'unit': 'day'},
    ];

List<Map<String, dynamic>> sampleConciergeCatalog() => [
      {'type': 'errand', 'priceXaf': 5000, 'requiresQuote': false, 'quoteStatus': 'quoted'},
      {'type': 'delivery', 'priceXaf': 4000, 'requiresQuote': false, 'quoteStatus': 'quoted'},
      {'type': 'airport', 'priceXaf': 15000, 'requiresQuote': false, 'quoteStatus': 'quoted'},
      {'type': 'admin', 'priceXaf': 0, 'requiresQuote': true, 'quoteStatus': 'pending_quote'},
      {'type': 'travel', 'priceXaf': 0, 'requiresQuote': true, 'quoteStatus': 'pending_quote'},
      {'type': 'bill', 'priceXaf': 2500, 'requiresQuote': false, 'quoteStatus': 'quoted'},
    ];
