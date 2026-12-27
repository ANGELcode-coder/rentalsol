import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:smooth_mobile/core/network/api_client.dart';
import 'package:smooth_mobile/core/theme/app_theme.dart';
import 'package:smooth_mobile/features/auth/auth_controller.dart';
import 'package:smooth_mobile/features/properties/properties_screens.dart';
import 'package:smooth_mobile/features/more/more_screens.dart';
import 'package:smooth_mobile/features/payments/checkout_screen.dart';
import 'package:smooth_mobile/features/services/services_screens.dart';
import 'package:smooth_mobile/core/storage/token_store.dart';
import 'package:smooth_mobile/l10n/locale_controller.dart';

import 'support/fake_api.dart';

Widget wrap(Widget child, FakeApiClient api) {
  final auth = AuthController(api: api, tokenStore: MemoryTokenStore());
  return MultiProvider(
    providers: [
      ChangeNotifierProvider(create: (_) => LocaleController(persist: false)),
      ChangeNotifierProvider<AuthController>.value(value: auth),
      Provider<ApiClient>.value(value: api),
    ],
    child: MaterialApp(theme: buildSmoothTheme(), home: child),
  );
}

void main() {
  testWidgets('properties screen renders listings from the API', (tester) async {
    final api = FakeApiClient(listings: [sampleListing()]);
    await tester.pumpWidget(wrap(const PropertiesScreen(), api));
    await tester.pumpAndSettle();

    expect(find.text('Bonapriso studio'), findsOneWidget);
    expect(find.textContaining('Douala'), findsWidgets);
    expect(find.text('150,000 FCFA'), findsOneWidget);
    expect(find.text('Listing type'), findsOneWidget);
    expect(find.text('Category'), findsOneWidget);
  });

  testWidgets('services screen maps caregiving category to caregiver provider type', (tester) async {
    final api = FakeApiClient(
      categories: sampleCategories(),
      providers: [
        sampleProvider(id: 'prov-care', type: 'caregiver', name: 'Martine Fossi'),
        sampleProvider(id: 'prov-clean', type: 'janitor', name: 'Etienne Bello'),
      ],
    );
    await tester.pumpWidget(wrap(const ServicesScreen(), api));
    await tester.pumpAndSettle();

    expect(find.text('Martine Fossi'), findsOneWidget);
    expect(find.text('Etienne Bello'), findsOneWidget);
    expect(find.textContaining('Verified: true'), findsNothing);
    expect(find.text('Verified'), findsWidgets);

    await tester.tap(find.byKey(const Key('services-category')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Caregiving').last);
    await tester.pumpAndSettle();

    final providerCalls = api.calls.where((call) => call.path == '/services/providers').toList();
    expect(providerCalls, isNotEmpty);
    expect(providerCalls.last.query?['type'], 'caregiver');
    expect(find.text('Martine Fossi'), findsOneWidget);
    expect(find.text('Etienne Bello'), findsNothing);
  });

  testWidgets('services screen hides the verified chip for unverified providers', (tester) async {
    final api = FakeApiClient(
      categories: sampleCategories(),
      providers: [
        sampleProvider(id: 'prov-open', type: 'janitor', name: 'Open Provider', verified: false),
      ],
    );
    await tester.pumpWidget(wrap(const ServicesScreen(), api));
    await tester.pumpAndSettle();

    expect(find.text('Open Provider'), findsOneWidget);
    expect(find.text('Verified'), findsNothing);
    expect(find.textContaining('Verified:'), findsNothing);
  });

  testWidgets('service detail shows catalog price and has no editable price field', (tester) async {
    final api = FakeApiClient(
      providers: [sampleProvider(id: 'prov-care', type: 'caregiver', name: 'Martine Fossi')],
    );
    await tester.pumpWidget(wrap(const ServiceDetailScreen(id: 'prov-care'), api));
    await tester.pumpAndSettle();

    expect(find.text('Price (FCFA)'), findsNothing);
    expect(find.byKey(const Key('booking-catalog-price')), findsOneWidget);
    expect(find.textContaining('5,000 FCFA'), findsWidgets);
  });

  testWidgets('concierge screen shows catalog price or awaiting quote and hides cost input', (tester) async {
    final api = FakeApiClient();
    await tester.pumpWidget(wrap(const ConciergeScreen(), api));
    await tester.pumpAndSettle();

    expect(find.text('Estimated cost (FCFA)'), findsNothing);
    expect(find.byKey(const Key('concierge-catalog-price')), findsOneWidget);
    expect(find.textContaining('5,000 FCFA'), findsOneWidget);

    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Lawful administrative assistance').last);
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('concierge-awaiting-quote')), findsOneWidget);
    expect(find.text('Awaiting admin quote'), findsWidgets);
  });

  testWidgets('checkout disables pay when concierge amount is still unquoted', (tester) async {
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
    final auth = AuthController(api: api, tokenStore: MemoryTokenStore('jwt-token'));
    await auth.bootstrap();
    await tester.pumpWidget(
      MultiProvider(
        providers: [
          ChangeNotifierProvider(create: (_) => LocaleController(persist: false)),
          ChangeNotifierProvider<AuthController>.value(value: auth),
          Provider<ApiClient>.value(value: api),
        ],
        child: MaterialApp(
          theme: buildSmoothTheme(),
          home: const CheckoutScreen(amount: 0, conciergeRef: 'CON-TEST'),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('This request is awaiting an admin price quote before payment.'), findsOneWidget);
    final payButton = tester.widget<FilledButton>(find.byKey(const Key('checkout-pay')));
    expect(payButton.onPressed, isNull);
  });
}
