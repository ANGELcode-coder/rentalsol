import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/config/contact.dart';
import '../../core/constants.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/api_exception.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/cameroon.dart';
import '../../core/widgets/ui.dart';
import '../../l10n/locale_controller.dart';
import '../more/more_screens.dart';
import '../properties/properties_screens.dart';
import '../services/services_screens.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key, this.onOpenTab});

  final ValueChanged<int>? onOpenTab;

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  List<Listing> _listings = [];
  List<ServiceProvider> _providers = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    final t = context.read<LocaleController>().t;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final api = context.read<ApiClient>();
      final results = await Future.wait([
        api.get('/listings', query: {'limit': '6', 'sort': 'newest'}),
        api.get('/services/providers', query: {'limit': '6'}),
      ]);
      if (!mounted) return;
      setState(() {
        _listings = asList(api.dataOf(results[0])['listings'])
            .map((item) => Listing.fromJson(asMap(item)))
            .toList();
        _providers = asList(api.dataOf(results[1])['providers'])
            .map((item) => ServiceProvider.fromJson(asMap(item)))
            .toList();
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = apiErrorMessage(error, t('errors.network')));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _openCity(String city) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(builder: (_) => PropertiesScreen(initialCity: city)),
    );
  }

  @override
  Widget build(BuildContext context) {
    final locale = context.watch<LocaleController>();
    final t = locale.t;
    return Scaffold(
      appBar: AppBar(title: Text(t('brand'))),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: AppColors.forest,
                borderRadius: BorderRadius.circular(20),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(t('hero.kicker'), style: const TextStyle(color: AppColors.gold)),
                  const SizedBox(height: 8),
                  Text(
                    t('hero.title'),
                    style: const TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.w800),
                  ),
                  const SizedBox(height: 8),
                  Text(t('hero.subtitle'), style: const TextStyle(color: Colors.white70)),
                  const SizedBox(height: 8),
                  Text(t('slogan'), style: const TextStyle(color: Colors.white, fontStyle: FontStyle.italic)),
                ],
              ),
            ),
            const SizedBox(height: 20),
            Text(t('home.cities'), style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: kHomeCities
                  .map(
                    (city) => ActionChip(
                      key: Key('city-$city'),
                      label: Text(city),
                      onPressed: () => _openCity(city),
                    ),
                  )
                  .toList(),
            ),
            const SizedBox(height: 20),
            Text(t('home.verticals'), style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 8),
            GridView.count(
              crossAxisCount: 2,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              childAspectRatio: 1.6,
              crossAxisSpacing: 8,
              mainAxisSpacing: 8,
              children: [
                _VerticalCard(
                  icon: Icons.home_work_outlined,
                  label: t('modules.property'),
                  onTap: () => widget.onOpenTab?.call(1),
                ),
                _VerticalCard(
                  icon: Icons.cleaning_services_outlined,
                  label: t('modules.services'),
                  onTap: () => widget.onOpenTab?.call(2),
                ),
                _VerticalCard(
                  icon: Icons.handshake_outlined,
                  label: t('modules.concierge'),
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(builder: (_) => const ConciergeScreen()),
                  ),
                ),
                _VerticalCard(
                  icon: Icons.work_outline,
                  label: t('modules.jobs'),
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(builder: (_) => const JobsScreen()),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 20),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(t('contact.title'), style: Theme.of(context).textTheme.titleMedium),
                    const SizedBox(height: 6),
                    Text(t('contact.body')),
                    const SizedBox(height: 8),
                    Text('${ContactConfig.phoneDisplay} · ${ContactConfig.email}'),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        FilledButton(
                          onPressed: () => openWhatsApp(
                            ContactConfig.whatsappDigits,
                            text: ContactConfig.whatsappPrefill(locale.lang),
                          ),
                          child: Text(t('contact.whatsapp')),
                        ),
                        OutlinedButton(
                          onPressed: () => openPhoneCall(ContactConfig.phoneE164),
                          child: Text(t('contact.call')),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 20),
            if (_loading) LoadingView(label: t('common.loading')),
            if (_error != null) ErrorView(message: _error!, retryLabel: t('common.retry'), onRetry: _load),
            if (!_loading && _error == null) ...[
              Row(
                children: [
                  Expanded(child: Text(t('home.featuredHomes'), style: Theme.of(context).textTheme.titleMedium)),
                  TextButton(onPressed: () => widget.onOpenTab?.call(1), child: Text(t('home.viewAll'))),
                ],
              ),
              ..._listings.map(
                (listing) => Card(
                  child: ListTile(
                    title: Text(listing.title),
                    subtitle: Text(listing.city),
                    trailing: PriceText(formatFcfa(listing.price, lang: locale.lang)),
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute<void>(builder: (_) => PropertyDetailScreen(id: listing.id)),
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(child: Text(t('home.featuredServices'), style: Theme.of(context).textTheme.titleMedium)),
                  TextButton(onPressed: () => widget.onOpenTab?.call(2), child: Text(t('home.viewAll'))),
                ],
              ),
              ..._providers.map(
                (provider) => Card(
                  child: ListTile(
                    title: Text(provider.displayName),
                    subtitle: Text(provider.type),
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute<void>(builder: (_) => ServiceDetailScreen(id: provider.id)),
                    ),
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _VerticalCard extends StatelessWidget {
  const _VerticalCard({required this.icon, required this.label, required this.onTap});

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(icon, color: AppColors.forest),
              const SizedBox(height: 8),
              Text(label, textAlign: TextAlign.center),
            ],
          ),
        ),
      ),
    );
  }
}
