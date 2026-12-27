import 'package:flutter/foundation.dart';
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

/// Thrown when the platform keystore cannot persist or read the session token.
class TokenStoreException implements Exception {
  TokenStoreException(this.message, [this.cause]);

  final String message;
  final Object? cause;

  @override
  String toString() => 'TokenStoreException: $message';
}

class SecureTokenStore implements TokenStore {
  SecureTokenStore({
    FlutterSecureStorage? storage,
    bool? allowInsecureFallback,
  })  : _storage = storage ?? const FlutterSecureStorage(),
        _allowInsecureFallback = allowInsecureFallback ?? !kReleaseMode;

  static const _key = 'smooth.jwt';
  final FlutterSecureStorage _storage;
  final bool _allowInsecureFallback;
  final MemoryTokenStore _fallback = MemoryTokenStore();
  bool _useFallback = false;

  Never _fail(String action, Object error) {
    throw TokenStoreException(
      'Secure token storage failed while trying to $action. '
      'Release builds keep the JWT in the platform keystore only.',
      error,
    );
  }

  @override
  Future<String?> read() async {
    if (_useFallback) return _fallback.read();
    try {
      return await _storage.read(key: _key);
    } catch (error) {
      if (!_allowInsecureFallback) _fail('read the session token', error);
      _useFallback = true;
      return _fallback.read();
    }
  }

  @override
  Future<void> write(String token) async {
    if (_useFallback) return _fallback.write(token);
    try {
      await _storage.write(key: _key, value: token);
    } catch (error) {
      if (!_allowInsecureFallback) _fail('write the session token', error);
      _useFallback = true;
      await _fallback.write(token);
    }
  }

  @override
  Future<void> clear() async {
    if (_useFallback) return _fallback.clear();
    try {
      await _storage.delete(key: _key);
    } catch (error) {
      if (!_allowInsecureFallback) _fail('clear the session token', error);
      _useFallback = true;
      await _fallback.clear();
    }
  }
}
