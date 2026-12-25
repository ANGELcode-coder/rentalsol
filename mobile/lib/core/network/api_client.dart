import 'dart:convert';

import 'package:http/http.dart' as http;

import '../config/app_config.dart';
import '../storage/token_store.dart';
import 'api_exception.dart';

typedef LanguageReader = String Function();

/// Typed HTTP client for the SMOOTH API envelope `{ success, data, error }`.
class ApiClient {
  ApiClient({
    required this.tokenStore,
    http.Client? httpClient,
    String? baseUrl,
    LanguageReader? languageReader,
  })  : _http = httpClient ?? http.Client(),
        baseUrl = _normalizeBase(baseUrl ?? AppConfig.apiBaseUrl),
        _languageReader = languageReader ?? (() => 'en');

  final TokenStore tokenStore;
  final http.Client _http;
  final String baseUrl;
  final LanguageReader _languageReader;

  static String _normalizeBase(String url) {
    return url.endsWith('/') ? url.substring(0, url.length - 1) : url;
  }

  Uri _uri(String path, [Map<String, String>? query]) {
    final normalized = path.startsWith('/') ? path : '/$path';
    final uri = Uri.parse('$baseUrl$normalized');
    if (query == null || query.isEmpty) return uri;
    final filtered = <String, String>{};
    query.forEach((key, value) {
      if (value.isNotEmpty) filtered[key] = value;
    });
    return uri.replace(queryParameters: filtered.isEmpty ? null : filtered);
  }

  Future<Map<String, String>> _headers({bool json = true}) async {
    final headers = <String, String>{
      'Accept': 'application/json',
      'Accept-Language': _languageReader(),
    };
    if (json) headers['Content-Type'] = 'application/json';
    final token = await tokenStore.read();
    if (token != null && token.isNotEmpty) {
      headers['Authorization'] = 'Bearer $token';
    }
    return headers;
  }

  Future<Map<String, dynamic>> get(
    String path, {
    Map<String, String>? query,
  }) {
    return _send(() async {
      return _http
          .get(_uri(path, query), headers: await _headers())
          .timeout(AppConfig.requestTimeout);
    });
  }

  Future<Map<String, dynamic>> post(
    String path, {
    Object? body,
  }) {
    return _send(() async {
      return _http
          .post(
            _uri(path),
            headers: await _headers(),
            body: body == null ? null : jsonEncode(body),
          )
          .timeout(AppConfig.requestTimeout);
    });
  }

  Future<Map<String, dynamic>> put(
    String path, {
    Object? body,
  }) {
    return _send(() async {
      return _http
          .put(
            _uri(path),
            headers: await _headers(),
            body: body == null ? null : jsonEncode(body),
          )
          .timeout(AppConfig.requestTimeout);
    });
  }

  Future<Map<String, dynamic>> upload({
    required List<int> bytes,
    required String filename,
    String? purpose,
  }) {
    return _send(() async {
      final request = http.MultipartRequest('POST', _uri('/uploads'));
      request.headers.addAll(await _headers(json: false));
      request.files.add(
        http.MultipartFile.fromBytes('file', bytes, filename: filename),
      );
      if (purpose != null && purpose.isNotEmpty) {
        request.fields['purpose'] = purpose;
      }
      final streamed = await _http.send(request).timeout(AppConfig.requestTimeout);
      return http.Response.fromStream(streamed);
    });
  }

  Future<Map<String, dynamic>> _send(
    Future<http.Response> Function() run,
  ) async {
    late http.Response response;
    try {
      response = await run();
    } catch (error) {
      throw ApiException(
        message: 'Cannot reach the SMOOTH API.',
        code: 'NETWORK',
      );
    }
    return parseEnvelope(response);
  }

  /// Exposed for unit tests.
  static Map<String, dynamic> parseEnvelope(http.Response response) {
    Map<String, dynamic> decoded = <String, dynamic>{};
    if (response.body.isNotEmpty) {
      try {
        final raw = jsonDecode(response.body);
        if (raw is Map<String, dynamic>) {
          decoded = raw;
        } else if (raw is Map) {
          decoded = Map<String, dynamic>.from(raw);
        }
      } catch (_) {
        throw ApiException(
          message: 'Unexpected server response.',
          statusCode: response.statusCode,
          code: 'PARSE',
        );
      }
    }

    final success = decoded['success'] == true;
    if (response.statusCode >= 200 && response.statusCode < 300 && success) {
      return decoded;
    }

    final error = decoded['error'];
    String message = 'Request failed.';
    String? code;
    Map<String, dynamic>? fields;
    if (error is Map) {
      message = (error['message'] ?? message).toString();
      code = error['code']?.toString();
      if (error['fields'] is Map) {
        fields = Map<String, dynamic>.from(error['fields'] as Map);
      }
    } else if (decoded['message'] is String) {
      message = decoded['message'] as String;
    }
    throw ApiException(
      message: message,
      code: code,
      statusCode: response.statusCode,
      fields: fields,
    );
  }

  Map<String, dynamic> dataOf(Map<String, dynamic> envelope) {
    final data = envelope['data'];
    if (data is Map<String, dynamic>) return data;
    if (data is Map) return Map<String, dynamic>.from(data);
    return <String, dynamic>{};
  }
}
