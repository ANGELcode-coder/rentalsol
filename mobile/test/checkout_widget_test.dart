import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:smooth_mobile/core/network/api_client.dart';
import 'package:smooth_mobile/core/storage/token_store.dart';
import 'package:smooth_mobile/core/theme/app_theme.dart';
import 'package:smooth_mobile/features/auth/auth_controller.dart';
import 'package:smooth_mobile/features/payments/checkout_screen.dart';
import 'package:smooth_mobile/l10n/locale_controller.dart';

import 'support/fake_api.dart';

Widget wrapCheckout(FakeApiClient api, {required AuthController auth}) {
  return MultiProvider(
    providers: [
      ChangeNotifierProvider(create: (_) => LocaleController(persist: false)),
      ChangeNotifierProvider<AuthController>.value(value: auth),
      Provider<ApiClient>.value(value: api),
    ],
    child: MaterialApp(
      theme: buildSmoothTheme(),
      home: const CheckoutScreen(
        amount: 15000,
        bookingRef: 'BOK-TEST',
        description: 'cleaning',
        pollInterval: Duration(days: 1),
      ),
    ),
  );
}

void main() {
  testWidgets('checkout auto-detects operator and initiates payment with bookingRef', (tester) async {
    final api = FakeApiClient(
      user: {
        '_id': 'user-1',
        'name': 'Pauline Ngo',
        'email': 'pauline@smooth.cm',
        'phone': '+237699000001',
        'role': 'client',
        'language': 'en',
        'status': 'active',
        'verified': false,
        'kycStatus': 'none',
      },
    );
    final store = MemoryTokenStore('jwt-token');
    final auth = AuthController(api: api, tokenStore: store);
    await auth.bootstrap();

    await tester.pumpWidget(wrapCheckout(api, auth: auth));
    await tester.pumpAndSettle();

    await tester.enterText(find.byKey(const Key('checkout-phone')), '670000001');
    await tester.pump();
    expect(find.text('MTN Mobile Money number detected.'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('checkout-phone')), '690000001');
    await tester.pump();
    expect(find.text('Orange Money number detected.'), findsOneWidget);

    await tester.tap(find.byKey(const Key('checkout-pay')));
    await tester.pumpAndSettle();

    expect(api.lastInitiateBody, isNotNull);
    expect(api.lastInitiateBody!['provider'], 'orange_money');
    expect(api.lastInitiateBody!['bookingRef'], 'BOK-TEST');
    expect(api.lastInitiateBody!['amount'], 15000);
    expect(api.lastInitiateBody!['phone'], '+237 690 000 001');
    expect(find.textContaining('PAY-TEST'), findsOneWidget);
  });
}
