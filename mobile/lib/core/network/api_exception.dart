class ApiException implements Exception {
  ApiException({
    required this.message,
    this.code,
    this.statusCode,
    this.fields,
  });

  final String message;
  final String? code;
  final int? statusCode;
  final Map<String, dynamic>? fields;

  bool get isUnauthorized => statusCode == 401 || code == 'UNAUTHORIZED';
  bool get isForbidden => statusCode == 403 || code == 'FORBIDDEN';
  bool get isNetwork => code == 'NETWORK';

  @override
  String toString() => message;
}

String apiErrorMessage(Object error, String fallback) {
  if (error is ApiException && error.message.isNotEmpty) return error.message;
  return fallback;
}
