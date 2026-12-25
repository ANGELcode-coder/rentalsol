import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import 'core/network/api_client.dart';
import 'core/storage/token_store.dart';
import 'core/theme/app_theme.dart';
import 'core/widgets/ui.dart';
import 'features/auth/auth_controller.dart';
import 'features/shell/app_shell.dart';
import 'l10n/locale_controller.dart';

class SmoothApp extends StatefulWidget {
  const SmoothApp({
    super.key,
    this.apiClient,
    this.tokenStore,
    this.localeController,
    this.httpLanguageReader,
  });

  final ApiClient? apiClient;
  final TokenStore? tokenStore;
  final LocaleController? localeController;
  final String Function()? httpLanguageReader;

  @override
  State<SmoothApp> createState() => _SmoothAppState();
}

class _SmoothAppState extends State<SmoothApp> {
  late final TokenStore _tokenStore;
  late final LocaleController _locale;
  late final ApiClient _api;
  late final AuthController _auth;
  late final bool _ownsLocale;

  @override
  void initState() {
    super.initState();
    _ownsLocale = widget.localeController == null;
    _tokenStore = widget.tokenStore ?? SecureTokenStore();
    _locale = widget.localeController ?? LocaleController();
    _api = widget.apiClient ??
        ApiClient(
          tokenStore: _tokenStore,
          languageReader: widget.httpLanguageReader ?? () => _locale.lang,
        );
    _auth = AuthController(api: _api, tokenStore: _tokenStore);
    _bootstrap();
  }

  Future<void> _bootstrap() async {
    await _locale.bootstrap();
    await _auth.bootstrap();
  }

  @override
  void dispose() {
    if (_ownsLocale) _locale.dispose();
    _auth.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider<LocaleController>.value(value: _locale),
        ChangeNotifierProvider<AuthController>.value(value: _auth),
        Provider<ApiClient>.value(value: _api),
        Provider<TokenStore>.value(value: _tokenStore),
      ],
      child: Consumer2<LocaleController, AuthController>(
        builder: (context, locale, auth, _) {
          return MaterialApp(
            title: 'SMOOTH',
            debugShowCheckedModeBanner: false,
            theme: buildSmoothTheme(),
            locale: Locale(locale.lang),
            home: auth.loading
                ? Scaffold(body: LoadingView(label: locale.t('common.loading')))
                : const AppShell(),
          );
        },
      ),
    );
  }
}
