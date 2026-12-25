import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:smooth_mobile/core/network/api_client.dart';
import 'package:smooth_mobile/core/network/api_exception.dart';
import 'package:smooth_mobile/core/storage/token_store.dart';
import 'package:smooth_mobile/features/auth/auth_controller.dart';

void main() {
  test('login stores JWT and bootstrap restores the session', () async {
    final store = MemoryTokenStore();
    final client = ApiClient(
      tokenStore: store,
      baseUrl: 'http://api.test/api/v1',
      httpClient: MockClient((request) async {
        if (request.url.path.endsWith('/auth/login')) {
          expect(request.headers['Authorization'], isNull);
          return http.Response(
            jsonEncode({
              'success': true,
              'data': {
                'token': 'abc.jwt',
                'user': {
                  '_id': 'u1',
                  'name': 'Pauline Ngo',
                  'email': 'pauline@smooth.cm',
                  'phone': '+237699000001',
                  'role': 'client',
                  'language': 'en',
                  'status': 'active',
                  'kycStatus': 'none',
                },
              },
            }),
            200,
            headers: {'content-type': 'application/json'},
          );
        }
        if (request.url.path.endsWith('/auth/me')) {
          expect(request.headers['Authorization'], 'Bearer abc.jwt');
          return http.Response(
            jsonEncode({
              'success': true,
              'data': {
                'user': {
                  '_id': 'u1',
                  'name': 'Pauline Ngo',
                  'email': 'pauline@smooth.cm',
                  'phone': '+237699000001',
                  'role': 'client',
                  'language': 'en',
                  'status': 'active',
                  'kycStatus': 'pending',
                },
              },
            }),
            200,
            headers: {'content-type': 'application/json'},
          );
        }
        return http.Response('not found', 404);
      }),
    );

    final auth = AuthController(api: client, tokenStore: store);
    final user = await auth.login('pauline@smooth.cm', 'Password123!');
    expect(user.email, 'pauline@smooth.cm');
    expect(await store.read(), 'abc.jwt');

    await auth.bootstrap();
    expect(auth.user?.kycStatus, 'pending');
  });

  test('structured API errors surface message and code', () async {
    final store = MemoryTokenStore();
    final client = ApiClient(
      tokenStore: store,
      baseUrl: 'http://api.test/api/v1',
      httpClient: MockClient((request) async {
        return http.Response(
          jsonEncode({
            'success': false,
            'error': {'code': 'UNAUTHORIZED', 'message': 'Invalid credentials'},
          }),
          401,
          headers: {'content-type': 'application/json'},
        );
      }),
    );
    final auth = AuthController(api: client, tokenStore: store);
    expect(
      () => auth.login('bad@smooth.cm', 'wrong'),
      throwsA(
        isA<ApiException>()
            .having((e) => e.code, 'code', 'UNAUTHORIZED')
            .having((e) => e.message, 'message', 'Invalid credentials'),
      ),
    );
  });

  test('bootstrap clears a rejected token', () async {
    final store = MemoryTokenStore('stale');
    final client = ApiClient(
      tokenStore: store,
      baseUrl: 'http://api.test/api/v1',
      httpClient: MockClient((request) async {
        return http.Response(
          jsonEncode({
            'success': false,
            'error': {'code': 'UNAUTHORIZED', 'message': 'Invalid token'},
          }),
          401,
          headers: {'content-type': 'application/json'},
        );
      }),
    );
    final auth = AuthController(api: client, tokenStore: store);
    await auth.bootstrap();
    expect(auth.user, isNull);
    expect(await store.read(), isNull);
  });
}
