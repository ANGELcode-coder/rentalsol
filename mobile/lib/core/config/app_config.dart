/// Runtime configuration for the SMOOTH mobile client.
class AppConfig {
  const AppConfig._();

  /// Override with `--dart-define=API_BASE_URL=http://10.0.2.2:5000/api/v1`.
  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:5000/api/v1',
  );

  static const Duration requestTimeout = Duration(seconds: 20);
  static const Duration paymentPollInterval = Duration(milliseconds: 2500);
}
