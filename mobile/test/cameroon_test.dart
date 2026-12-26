import 'package:flutter_test/flutter_test.dart';
import 'package:smooth_mobile/core/config/contact.dart';
import 'package:smooth_mobile/core/constants.dart';
import 'package:smooth_mobile/core/utils/cameroon.dart';

void main() {
  group('Cameroon phone helpers', () {
    test('normalizes local, 0-prefixed, and +237 numbers', () {
      expect(normalizeCameroonPhone('670000001'), '237670000001');
      expect(normalizeCameroonPhone('0670000001'), '237670000001');
      expect(normalizeCameroonPhone('+237 670 000 001'), '237670000001');
      expect(normalizeCameroonPhone('00237670000001'), '237670000001');
    });

    test('validates Cameroon mobile numbers', () {
      expect(isValidCameroonMobile('+237 670 000 001'), isTrue);
      expect(isValidCameroonMobile('690000001'), isTrue);
      expect(isValidCameroonMobile('220000001'), isFalse);
      expect(isValidCameroonMobile('12345'), isFalse);
    });

    test('formats valid numbers as +237 6XX XXX XXX', () {
      expect(formatCameroonPhone('670000001'), '+237 670 000 001');
    });

    test('detects MTN and Orange prefixes', () {
      expect(detectCameroonOperator('670000001'), 'mtn_momo');
      expect(detectCameroonOperator('650000001'), 'mtn_momo');
      expect(detectCameroonOperator('680000001'), 'mtn_momo');
      expect(detectCameroonOperator('690000001'), 'orange_money');
      expect(detectCameroonOperator('655000001'), 'orange_money');
      expect(detectCameroonOperator('685000001'), 'orange_money');
      expect(detectCameroonOperator('640000001'), isNull);
    });
  });

  group('XAF formatting', () {
    test('formats whole FCFA amounts', () {
      expect(formatFcfa(150000, lang: 'en'), '150,000 FCFA');
      expect(formatFcfa(150000, lang: 'fr'), '150\u00a0000 FCFA');
      expect(formatFcfa(0), '0 FCFA');
    });
  });

  group('Phone deep links', () {
    test('strips a leading 0 before prepending +237', () {
      expect(telLink('0670000001'), 'tel:+237670000001');
      expect(telLink('670000001'), 'tel:+237670000001');
      expect(telLink('+237 670 000 001'), 'tel:+237670000001');
    });
  });

  group('WhatsApp deep links', () {
    test('builds wa.me links with Cameroon country code', () {
      expect(whatsappLink('670000001'), 'https://wa.me/237670000001');
      expect(
        whatsappLink('+237 690 000 001', text: 'Hello SMOOTH'),
        'https://wa.me/237690000001?text=Hello%20SMOOTH',
      );
    });

    test('defaults empty support links to Angel WhatsApp', () {
      expect(kSupportPhone, ContactConfig.phoneDisplay);
      expect(kSupportWhatsApp, ContactConfig.whatsappDigits);
      expect(kSupportEmail, ContactConfig.email);
      expect(whatsappLink(null), 'https://wa.me/237681286500');
      expect(
        ContactConfig.supportWhatsAppHref('en'),
        contains('https://wa.me/237681286500?text='),
      );
      expect(ContactConfig.supportWhatsAppHref('fr'), contains('Bonjour'));
    });
  });
}
