import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Persists the JWT. Production uses the platform keystore; tests use memory.
abstract class TokenStore {
  Future<String?> read();
  Future<void> write(String token);
  Future<void> clear();
}

class MemoryTokenStore implements TokenStore {
  MemoryTokenStore([this._token]);

  String? _token;

  @override
  Future<String?> read() async => _token;

  @override
  Future<void> write(String token) async {
    _token = token;
  }

  @override
  Future<void> clear() async {
    _token = null;
  }
}

class SecureTokenStore implements TokenStore {
  SecureTokenStore({FlutterSecureStorage? storage})
      : _storage = storage ?? const FlutterSecureStorage();

  static const _key = 'smooth.jwt';
  final FlutterSecureStorage _storage;
  final MemoryTokenStore _fallback = MemoryTokenStore();
  bool _useFallback = false;

  @override
  Future<String?> read() async {
    if (_useFallback) return _fallback.read();
    try {
      return await _storage.read(key: _key);
    } catch (_) {
      _useFallback = true;
      return _fallback.read();
    }
  }

  @override
  Future<void> write(String token) async {
    if (_useFallback) return _fallback.write(token);
    try {
      await _storage.write(key: _key, value: token);
    } catch (_) {
      _useFallback = true;
      await _fallback.write(token);
    }
  }

  @override
  Future<void> clear() async {
    if (_useFallback) return _fallback.clear();
    try {
      await _storage.delete(key: _key);
    } catch (_) {
      _useFallback = true;
      await _fallback.clear();
    }
  }
}
