import 'package:flutter/foundation.dart';

import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/api_exception.dart';
import '../../core/storage/token_store.dart';

class AuthController extends ChangeNotifier {
  AuthController({
    required this.api,
    required this.tokenStore,
  });

  final ApiClient api;
  final TokenStore tokenStore;

  UserProfile? user;
  bool loading = true;
  String? error;

  bool get isLoggedIn => user != null;

  Future<void> bootstrap() async {
    loading = true;
    notifyListeners();
    try {
      final token = await tokenStore.read();
      if (token == null || token.isEmpty) {
        user = null;
        return;
      }
      final envelope = await api.get('/auth/me');
      user = UserProfile.fromJson(asMap(api.dataOf(envelope)['user']));
    } catch (_) {
      await tokenStore.clear();
      user = null;
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<UserProfile> login(String email, String password) async {
    error = null;
    final envelope = await api.post('/auth/login', body: {
      'email': email,
      'password': password,
    });
    return _acceptSession(envelope);
  }

  Future<UserProfile> register(Map<String, dynamic> payload) async {
    error = null;
    final envelope = await api.post('/auth/register', body: payload);
    return _acceptSession(envelope);
  }

  Future<void> forgotPassword(String email) {
    return api.post('/auth/forgot-password', body: {'email': email});
  }

  Future<void> resetPassword(String token, String newPassword) {
    return api.post('/auth/reset-password', body: {
      'token': token,
      'newPassword': newPassword,
    });
  }

  Future<UserProfile> refresh() async {
    final envelope = await api.get('/users/me');
    user = UserProfile.fromJson(asMap(api.dataOf(envelope)['user']));
    notifyListeners();
    return user!;
  }

  Future<UserProfile> updateProfile(Map<String, dynamic> payload) async {
    final envelope = await api.put('/users/me', body: payload);
    user = UserProfile.fromJson(asMap(api.dataOf(envelope)['user']));
    notifyListeners();
    return user!;
  }

  Future<void> logout() async {
    await tokenStore.clear();
    user = null;
    notifyListeners();
  }

  Future<UserProfile> _acceptSession(Map<String, dynamic> envelope) async {
    final data = api.dataOf(envelope);
    final token = asString(data['token']);
    if (token.isEmpty) {
      throw ApiException(message: 'Missing session token.', code: 'UNAUTHORIZED');
    }
    await tokenStore.write(token);
    user = UserProfile.fromJson(asMap(data['user']));
    notifyListeners();
    return user!;
  }
}
