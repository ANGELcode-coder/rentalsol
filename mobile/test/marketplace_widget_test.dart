import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:smooth_mobile/core/network/api_client.dart';
import 'package:smooth_mobile/core/theme/app_theme.dart';
import 'package:smooth_mobile/features/auth/auth_controller.dart';
import 'package:smooth_mobile/features/properties/properties_screens.dart';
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
}
