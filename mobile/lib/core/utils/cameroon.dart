import 'package:url_launcher/url_launcher.dart';

import '../config/contact.dart';

String digitsOnly(String? phone) {
  return (phone ?? '').replaceAll(RegExp(r'\D'), '');
}

/// Normalizes Cameroon numbers to `2376XXXXXXXX`.
String normalizeCameroonPhone(String? phone) {
  var digits = digitsOnly(phone);
  if (digits.isEmpty) return '';
  if (digits.startsWith('00')) digits = digits.substring(2);
  if (digits.startsWith('0') && digits.length == 10) {
    digits = '237${digits.substring(1)}';
  }
  if (digits.length == 9 && digits.startsWith('6')) {
    digits = '237$digits';
  }
  return digits;
}

bool isValidCameroonMobile(String? phone) {
  return RegExp(r'^2376\d{8}$').hasMatch(normalizeCameroonPhone(phone));
}

/// Formats a valid Cameroon mobile as `+237 6XX XXX XXX`.
String formatCameroonPhone(String? phone) {
  final digits = normalizeCameroonPhone(phone);
  if (!RegExp(r'^2376\d{8}$').hasMatch(digits)) return phone ?? '';
  return '+237 ${digits.substring(3, 6)} ${digits.substring(6, 9)} ${digits.substring(9)}';
}

/// Detects MTN (`mtn_momo`) vs Orange (`orange_money`) from Cameroon prefixes.
///
/// MTN: 67x, 650-654, 680-683. Orange: 69x, 655-659, 685-689.
String? detectCameroonOperator(String? phone) {
  final digits = normalizeCameroonPhone(phone);
  if (!RegExp(r'^2376\d{8}$').hasMatch(digits)) return null;
  final prefix3 = digits.substring(3, 6);
  final prefix2 = digits.substring(3, 5);
  final n = int.parse(prefix3);
  if (prefix2 == '67' || (n >= 650 && n <= 654) || (n >= 680 && n <= 683)) {
    return 'mtn_momo';
  }
  if (prefix2 == '69' || (n >= 655 && n <= 659) || (n >= 685 && n <= 689)) {
    return 'orange_money';
  }
  return null;
}

/// Formats integer XAF amounts as `150,000 FCFA` (EN) or `150 000 FCFA` (FR).
String formatFcfa(num? amount, {String lang = 'en'}) {
  final value = (amount ?? 0).round();
  final negative = value < 0;
  final digits = value.abs().toString();
  final separator = lang == 'fr' ? '\u00a0' : ',';
  final buffer = StringBuffer();
  for (var i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) {
      buffer.write(separator);
    }
    buffer.write(digits[i]);
  }
  return '${negative ? '-' : ''}${buffer.toString()} FCFA';
}

String cameroonWhatsAppDigits(String? phone) {
  var digits = digitsOnly(phone);
  if (digits.startsWith('0')) digits = '237${digits.substring(1)}';
  if (digits.isNotEmpty && !digits.startsWith('237')) digits = '237$digits';
  return digits.isEmpty ? ContactConfig.whatsappDigits : digits;
}

/// Builds a WhatsApp click-to-chat URL: `https://wa.me/237...`.
String whatsappLink(String? phone, {String? text}) {
  final digits = cameroonWhatsAppDigits(phone);
  final query = (text != null && text.isNotEmpty)
      ? '?text=${Uri.encodeComponent(text)}'
      : '';
  return 'https://wa.me/$digits$query';
}

String telLink(String? phone) {
  var digits = digitsOnly(phone).isEmpty ? digitsOnly(ContactConfig.phoneE164) : digitsOnly(phone);
  if (digits.startsWith('0')) digits = digits.substring(1);
  final withCountry = digits.startsWith('237') ? digits : '237$digits';
  return 'tel:+$withCountry';
}

String whatsappEnquiryText(String lang, String title) {
  if (lang == 'fr') {
    return 'Bonjour, je suis intéressé(e) par « $title » sur SMOOTH. Pouvez-vous m\'en dire plus ?';
  }
  return 'Hello, I am interested in "$title" on SMOOTH. Please share more details.';
}

typedef UrlOpener = Future<bool> Function(Uri uri);

Future<bool> defaultOpenUrl(Uri uri) {
  return launchUrl(uri, mode: LaunchMode.externalApplication);
}

Future<bool> openWhatsApp(
  String? phone, {
  String? text,
  UrlOpener opener = defaultOpenUrl,
}) {
  return opener(Uri.parse(whatsappLink(phone, text: text)));
}

Future<bool> openPhoneCall(
  String? phone, {
  UrlOpener opener = defaultOpenUrl,
}) {
  return opener(Uri.parse(telLink(phone)));
}
