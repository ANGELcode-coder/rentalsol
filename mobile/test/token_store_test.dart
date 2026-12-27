import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:smooth_mobile/core/storage/token_store.dart';

class _ThrowingSecureStorage extends FlutterSecureStorage {
  const _ThrowingSecureStorage();

  @override
  Future<String?> read({
    required String key,
    IOSOptions? iOptions,
    AndroidOptions? aOptions,
    LinuxOptions? lOptions,
    WebOptions? webOptions,
    MacOsOptions? mOptions,
    WindowsOptions? wOptions,
  }) {
    throw Exception('keystore unavailable');
  }

  @override
  Future<void> write({
    required String key,
    required String? value,
    IOSOptions? iOptions,
    AndroidOptions? aOptions,
    LinuxOptions? lOptions,
    WebOptions? webOptions,
    MacOsOptions? mOptions,
    WindowsOptions? wOptions,
  }) {
    throw Exception('keystore unavailable');
  }

  @override
  Future<void> delete({
    required String key,
    IOSOptions? iOptions,
    AndroidOptions? aOptions,
    LinuxOptions? lOptions,
    WebOptions? webOptions,
    MacOsOptions? mOptions,
    WindowsOptions? wOptions,
  }) {
    throw Exception('keystore unavailable');
  }
}

void main() {
  test('release token store surfaces keystore errors without memory fallback', () async {
    final store = SecureTokenStore(
      storage: const _ThrowingSecureStorage(),
      allowInsecureFallback: false,
    );

    await expectLater(store.write('jwt-token'), throwsA(isA<TokenStoreException>()));
    await expectLater(store.read(), throwsA(isA<TokenStoreException>()));
    await expectLater(store.clear(), throwsA(isA<TokenStoreException>()));
  });

  test('debug token store may fall back to memory after a keystore error', () async {
    final store = SecureTokenStore(
      storage: const _ThrowingSecureStorage(),
      allowInsecureFallback: true,
    );

    await store.write('jwt-token');
    expect(await store.read(), 'jwt-token');
    await store.clear();
    expect(await store.read(), isNull);
  });
}
