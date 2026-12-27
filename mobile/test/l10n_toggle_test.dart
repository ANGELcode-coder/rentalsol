import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:smooth_mobile/app.dart';
import 'package:smooth_mobile/core/storage/token_store.dart';
import 'package:smooth_mobile/l10n/locale_controller.dart';
import 'package:smooth_mobile/l10n/translations.dart';

import 'support/fake_api.dart';

void main() {
  test('EN and FR tables cover the same top-level keys', () {
    expect(translations['en']!.keys.toSet(), translations['fr']!.keys.toSet());
    expect(translate('en', 'nav.home'), 'Home');
    expect(translate('fr', 'nav.home'), 'Accueil');
    expect(translate('fr', 'pay.receiptTitle'), 'Reçu de paiement');
    expect(translate('en', 'hero.title'), contains('Homes'));
    expect(translate('en', 'status.refunded'), 'Refunded');
    expect(translate('fr', 'status.refunded'), 'Remboursé');
    expect(translate('en', 'property.category'), 'Category');
    expect(translate('fr', 'property.category'), 'Catégorie');
    expect(translate('en', 'common.verified'), 'Verified');
    expect(translate('fr', 'common.verified'), 'Vérifié');
  });

  testWidgets('language toggle switches shell labels instantly', (tester) async {
    final locale = LocaleController(persist: false);
    await tester.pumpWidget(
      SmoothApp(
        apiClient: FakeApiClient(
          listings: [sampleListing()],
          providers: [sampleProvider()],
          categories: sampleCategories(),
        ),
        tokenStore: MemoryTokenStore(),
        localeController: locale,
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Home'), findsWidgets);
    expect(find.text('Properties'), findsOneWidget);

    await tester.tap(find.text('Account'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('lang-toggle')));
    await tester.pumpAndSettle();

    expect(locale.lang, 'fr');
    expect(find.text('Accueil'), findsOneWidget);
    expect(find.text('Immobilier'), findsOneWidget);
    expect(find.text('Compte'), findsWidgets);
    expect(find.text('Français'), findsOneWidget);
  });
}
