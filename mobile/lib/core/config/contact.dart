/// Official SMOOTH / Angel contact details used across the mobile app.
class ContactConfig {
  const ContactConfig._();

  static const String name = 'Angel';
  static const String phoneDisplay = '+237 681 286 500';
  static const String phoneE164 = '+237681286500';
  static const String whatsappDigits = '237681286500';
  static const String email = 'ngohangelzee@gmail.com';
  static const String whatsappBase = 'https://wa.me/237681286500';

  static String whatsappPrefill(String lang, {String kind = 'supportAndProjects'}) {
    final french = lang == 'fr';
    switch (kind) {
      case 'support':
        return french
            ? "Bonjour Angel, j'ai besoin d'assistance SMOOTH."
            : 'Hello Angel, I need SMOOTH support.';
      case 'projects':
        return french
            ? "Bonjour Angel, je souhaite discuter d'un projet ou d'un support supplémentaire sur WhatsApp."
            : 'Hello Angel, I would like to discuss a project or extra support on WhatsApp.';
      default:
        return french
            ? 'Bonjour Angel, je vous contacte depuis SMOOTH pour du support ou un projet.'
            : 'Hello Angel, I am contacting you from SMOOTH for support or a project.';
    }
  }

  static String whatsappHref({String? text}) {
    final query = (text != null && text.isNotEmpty) ? '?text=${Uri.encodeComponent(text)}' : '';
    return '$whatsappBase$query';
  }

  static String supportWhatsAppHref(String lang, {String kind = 'supportAndProjects'}) {
    return whatsappHref(text: whatsappPrefill(lang, kind: kind));
  }

  static String get telHref => 'tel:$phoneE164';

  static String mailtoHref({String? subject}) {
    final query = (subject != null && subject.isNotEmpty)
        ? '?subject=${Uri.encodeComponent(subject)}'
        : '';
    return 'mailto:$email$query';
  }
}
