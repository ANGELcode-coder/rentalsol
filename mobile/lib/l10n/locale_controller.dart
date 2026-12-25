import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'translations.dart';

class LocaleController extends ChangeNotifier {
  LocaleController({this.persist = true, String initial = 'en'}) : _lang = initial;

  static const _prefsKey = 'smooth.lang';

  final bool persist;
  String _lang;

  String get lang => _lang;
  bool get isFrench => _lang == 'fr';

  String t(String key) => translate(_lang, key);

  Future<void> bootstrap() async {
    if (!persist) return;
    try {
      final prefs = await SharedPreferences.getInstance();
      final stored = prefs.getString(_prefsKey);
      if (stored == 'en' || stored == 'fr') {
        _lang = stored!;
        notifyListeners();
      }
    } catch (_) {
      // Tests and missing plugins keep the in-memory default.
    }
  }

  Future<void> setLang(String lang) async {
    if (lang != 'en' && lang != 'fr') return;
    if (_lang == lang) return;
    _lang = lang;
    notifyListeners();
    if (!persist) return;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_prefsKey, lang);
    } catch (_) {}
  }

  Future<void> toggle() => setLang(_lang == 'en' ? 'fr' : 'en');
}
