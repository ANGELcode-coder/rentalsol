import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../l10n/locale_controller.dart';
import '../account/account_screen.dart';
import '../home/home_screen.dart';
import '../more/more_screens.dart';
import '../properties/properties_screens.dart';
import '../services/services_screens.dart';

class AppShell extends StatefulWidget {
  const AppShell({super.key});

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  int _index = 0;

  @override
  Widget build(BuildContext context) {
    final t = context.watch<LocaleController>().t;
    final pages = [
      HomeScreen(onOpenTab: (index) => setState(() => _index = index)),
      const PropertiesScreen(),
      const ServicesScreen(),
      const MoreScreen(),
      const AccountScreen(),
    ];
    return Scaffold(
      body: IndexedStack(index: _index, children: pages),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (index) => setState(() => _index = index),
        destinations: [
          NavigationDestination(icon: const Icon(Icons.home_outlined), label: t('nav.home')),
          NavigationDestination(icon: const Icon(Icons.apartment_outlined), label: t('nav.properties')),
          NavigationDestination(icon: const Icon(Icons.cleaning_services_outlined), label: t('nav.services')),
          NavigationDestination(icon: const Icon(Icons.more_horiz), label: t('nav.more')),
          NavigationDestination(icon: const Icon(Icons.person_outline), label: t('nav.account')),
        ],
      ),
    );
  }
}
