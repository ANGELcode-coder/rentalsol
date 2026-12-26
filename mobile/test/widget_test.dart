import 'package:flutter_test/flutter_test.dart';
import 'package:smooth_mobile/app.dart';
import 'package:smooth_mobile/core/storage/token_store.dart';
import 'package:smooth_mobile/l10n/locale_controller.dart';

import 'support/fake_api.dart';

void main() {
  testWidgets('SMOOTH shell boots with bilingual home', (tester) async {
    await tester.pumpWidget(
      SmoothApp(
        apiClient: FakeApiClient(
          listings: [sampleListing()],
          providers: [sampleProvider()],
        ),
        tokenStore: MemoryTokenStore(),
        localeController: LocaleController(persist: false),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('SMOOTH'), findsWidgets);
    expect(find.text('Home'), findsWidgets);
    expect(find.text('Douala'), findsWidgets);
  });
}
