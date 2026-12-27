import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/constants.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/api_exception.dart';
import '../../core/utils/cameroon.dart';
import '../../core/widgets/ui.dart';
import '../../l10n/locale_controller.dart';
import '../auth/auth_controller.dart';
import '../auth/auth_screens.dart';
import '../payments/checkout_screen.dart';

class ServicesScreen extends StatefulWidget {
  const ServicesScreen({super.key, this.initialCity});

  final String? initialCity;

  @override
  State<ServicesScreen> createState() => _ServicesScreenState();
}

class _ServicesScreenState extends State<ServicesScreen> {
  List<ServiceCategory> _categories = [];
  List<ServiceProvider> _providers = [];
  String _categoryKey = '';
  String _city = '';
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _city = widget.initialCity ?? '';
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load({String? categoryKey, String? city}) async {
    final t = context.read<LocaleController>().t;
    final nextCategory = categoryKey ?? _categoryKey;
    final nextCity = city ?? _city;
    setState(() {
      _loading = true;
      _error = null;
      _categoryKey = nextCategory;
      _city = nextCity;
    });
    try {
      final api = context.read<ApiClient>();
      final results = await Future.wait([
        api.get('/services/categories'),
        api.get('/services/providers', query: {
          'type': nextCategory.isEmpty ? '' : providerTypeForCategory(nextCategory),
          'city': nextCity,
          'limit': '20',
        }),
      ]);
      if (!mounted) return;
      setState(() {
        _categories = asList(api.dataOf(results[0])['categories'])
            .map((item) => ServiceCategory.fromJson(asMap(item)))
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

  @override
  Widget build(BuildContext context) {
    final locale = context.watch<LocaleController>();
    final t = locale.t;
    return Scaffold(
      appBar: AppBar(
        title: Text(t('services.title')),
        actions: [
          TextButton(
            onPressed: () async {
              if (!await ensureLoggedIn(context) || !context.mounted) return;
              Navigator.of(context).push(
                MaterialPageRoute<void>(builder: (_) => const MyBookingsScreen()),
              );
            },
            child: Text(t('services.myBookings'), style: const TextStyle(color: Colors.white)),
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              children: [
                DropdownButtonFormField<String>(
                  key: const Key('services-category'),
                  initialValue: _categoryKey,
                  decoration: InputDecoration(labelText: t('services.category')),
                  items: [
                    DropdownMenuItem(value: '', child: Text(t('common.all'))),
                    ..._categories.map(
                      (category) => DropdownMenuItem(
                        value: category.key,
                        child: Text(category.label(locale.lang)),
                      ),
                    ),
                  ],
                  onChanged: (value) => _load(categoryKey: value ?? ''),
                ),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  initialValue: _city,
                  decoration: InputDecoration(labelText: t('common.city')),
                  items: [
                    DropdownMenuItem(value: '', child: Text(t('common.all'))),
                    ...kCities.map((city) => DropdownMenuItem(value: city, child: Text(city))),
                  ],
                  onChanged: (value) => _load(city: value ?? ''),
                ),
              ],
            ),
          ),
          Expanded(
            child: _loading
                ? LoadingView(label: t('common.loading'))
                : _error != null
                    ? ErrorView(message: _error!, retryLabel: t('common.retry'), onRetry: _load)
                    : _providers.isEmpty
                        ? EmptyView(message: t('common.empty'))
                        : ListView.builder(
                            itemCount: _providers.length,
                            itemBuilder: (context, index) {
                              final provider = _providers[index];
                              return Card(
                                key: Key('provider-${provider.id}'),
                                margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                                child: ListTile(
                                  title: Text(provider.displayName),
                                  subtitle: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text('${provider.type} · ${provider.serviceAreas.join(', ')}'),
                                      if (provider.verified) ...[
                                        const SizedBox(height: 4),
                                        StatusChip(
                                          key: Key('provider-verified-${provider.id}'),
                                          label: t('common.verified'),
                                        ),
                                      ],
                                    ],
                                  ),
                                  trailing: provider.displayRate > 0
                                      ? PriceText(formatFcfa(provider.displayRate, lang: locale.lang))
                                      : null,
                                  onTap: () => Navigator.of(context).push(
                                    MaterialPageRoute<void>(
                                      builder: (_) => ServiceDetailScreen(id: provider.id),
                                    ),
                                  ),
                                ),
                              );
                            },
                          ),
          ),
        ],
      ),
    );
  }
}

class ServiceDetailScreen extends StatefulWidget {
  const ServiceDetailScreen({super.key, required this.id});

  final String id;

  @override
  State<ServiceDetailScreen> createState() => _ServiceDetailScreenState();
}

class _ServiceDetailScreenState extends State<ServiceDetailScreen> {
  ServiceProvider? _provider;
  bool _loading = true;
  String? _error;
  final _date = TextEditingController();
  final _time = TextEditingController();
  final _location = TextEditingController();
  final _city = TextEditingController();
  final _requirements = TextEditingController();
  final _duration = TextEditingController(text: '1');
  String? _feedback;
  Booking? _booking;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  @override
  void dispose() {
    _date.dispose();
    _time.dispose();
    _location.dispose();
    _city.dispose();
    _requirements.dispose();
    _duration.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final t = context.read<LocaleController>().t;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final api = context.read<ApiClient>();
      final envelope = await api.get('/services/providers/${widget.id}');
      final provider = ServiceProvider.fromJson(asMap(api.dataOf(envelope)['provider']));
      if (!mounted) return;
      setState(() {
        _provider = provider;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = apiErrorMessage(error, t('common.error')));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  int _bookingDisplayPrice(ServiceProvider provider) {
    final quantity = int.tryParse(_duration.text.trim()) ?? 1;
    if (provider.rateUnit == 'job') return provider.displayRate;
    return provider.displayRate * (quantity < 1 ? 1 : quantity);
  }

  Future<void> _book() async {
    final locale = context.read<LocaleController>();
    final t = locale.t;
    final provider = _provider;
    if (provider == null) return;
    if (!await ensureLoggedIn(context) || !mounted) return;
    final user = context.read<AuthController>().user;
    if (user?.role != 'client') {
      setState(() => _feedback = t('services.loginToBook'));
      return;
    }
    try {
      final api = context.read<ApiClient>();
      final envelope = await api.post('/bookings', body: {
        'serviceType': serviceTypeForProvider(provider.type),
        'providerId': provider.id,
        'location': _location.text.trim(),
        'city': _city.text.trim(),
        'date': _date.text.trim(),
        'time': _time.text.trim(),
        'requirements': _requirements.text.trim(),
        'duration': _duration.text.trim().isEmpty ? '1' : _duration.text.trim(),
      });
      final booking = Booking.fromJson(asMap(api.dataOf(envelope)['booking']));
      setState(() {
        _booking = booking;
        _feedback = '${t('services.booked')} ${booking.ref}';
      });
    } catch (error) {
      setState(() => _feedback = apiErrorMessage(error, t('common.error')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final locale = context.watch<LocaleController>();
    final t = locale.t;
    if (_loading) {
      return Scaffold(appBar: AppBar(), body: LoadingView(label: t('common.loading')));
    }
    if (_error != null) {
      return Scaffold(
        appBar: AppBar(),
        body: ErrorView(message: _error!, retryLabel: t('common.retry'), onRetry: _load),
      );
    }
    final provider = _provider;
    if (provider == null) {
      return Scaffold(appBar: AppBar(), body: EmptyView(message: t('common.empty')));
    }

    // Display-only total; the server remains authoritative at booking time.
    return Scaffold(
      appBar: AppBar(title: Text(provider.displayName)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('${provider.type} · ${provider.serviceAreas.join(', ')}'),
          if (provider.bio.isNotEmpty) Text(provider.bio),
          Text('${provider.experienceYears} ${t('services.experience')}'),
          if (provider.displayRate > 0) PriceText(formatFcfa(provider.displayRate, lang: locale.lang)),
          const SizedBox(height: 16),
          Text(t('services.bookTitle'), style: Theme.of(context).textTheme.titleMedium),
          TextField(controller: _date, decoration: InputDecoration(labelText: t('services.date'), hintText: 'YYYY-MM-DD')),
          const SizedBox(height: 8),
          TextField(controller: _time, decoration: InputDecoration(labelText: t('services.time'), hintText: 'HH:MM')),
          const SizedBox(height: 8),
          TextField(controller: _location, decoration: InputDecoration(labelText: t('services.location'))),
          const SizedBox(height: 8),
          TextField(controller: _city, decoration: InputDecoration(labelText: t('common.city'))),
          const SizedBox(height: 8),
          TextField(controller: _requirements, decoration: InputDecoration(labelText: t('services.requirements'))),
          if (provider.rateUnit != 'job') ...[
            const SizedBox(height: 8),
            TextField(
              key: const Key('booking-duration'),
              controller: _duration,
              keyboardType: TextInputType.number,
              decoration: InputDecoration(
                labelText: provider.rateUnit == 'day' ? t('services.durationDays') : t('services.durationHours'),
              ),
              onChanged: (_) => setState(() {}),
            ),
          ],
          const SizedBox(height: 8),
          Text(
            '${t('services.catalogPrice')}: ${formatFcfa(_bookingDisplayPrice(provider), lang: locale.lang)}',
            key: const Key('booking-catalog-price'),
          ),
          const SizedBox(height: 12),
          FilledButton(onPressed: _book, child: Text(t('services.book'))),
          if (_feedback != null) ...[const SizedBox(height: 8), Text(_feedback!)],
          if (_booking != null) ...[
            const SizedBox(height: 8),
            FilledButton(
              onPressed: _booking!.price <= 0
                  ? null
                  : () => Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => CheckoutScreen(
                            amount: _booking!.price,
                            bookingRef: _booking!.ref,
                            description: _booking!.serviceType,
                            defaultPhone: context.read<AuthController>().user?.phone ?? '',
                          ),
                        ),
                      ),
              child: Text(t('services.pay')),
            ),
          ],
        ],
      ),
    );
  }
}

class MyBookingsScreen extends StatefulWidget {
  const MyBookingsScreen({super.key});

  @override
  State<MyBookingsScreen> createState() => _MyBookingsScreenState();
}

class _MyBookingsScreenState extends State<MyBookingsScreen> {
  List<Booking> _bookings = [];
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
      final envelope = await api.get('/bookings/mine');
      if (!mounted) return;
      setState(() {
        _bookings = asList(api.dataOf(envelope)['bookings'])
            .map((item) => Booking.fromJson(asMap(item)))
            .toList();
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = apiErrorMessage(error, t('common.error')));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final locale = context.watch<LocaleController>();
    final t = locale.t;
    return Scaffold(
      appBar: AppBar(title: Text(t('services.myBookings'))),
      body: _loading
          ? LoadingView(label: t('common.loading'))
          : _error != null
              ? ErrorView(message: _error!, retryLabel: t('common.retry'), onRetry: _load)
              : _bookings.isEmpty
                  ? EmptyView(message: t('common.empty'))
                  : ListView.builder(
                      itemCount: _bookings.length,
                      itemBuilder: (context, index) {
                        final booking = _bookings[index];
                        return Card(
                          margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                          child: ListTile(
                            title: Text('${booking.ref} · ${booking.serviceType}'),
                            subtitle: Text(
                              '${t('status.${booking.status}')} · ${t('status.${booking.paymentStatus}')} · ${formatFcfa(booking.price, lang: locale.lang)}',
                            ),
                            trailing: booking.paymentStatus == 'unpaid' && booking.price > 0
                                ? TextButton(
                                    onPressed: () => Navigator.of(context).push(
                                      MaterialPageRoute<void>(
                                        builder: (_) => CheckoutScreen(
                                          amount: booking.price,
                                          bookingRef: booking.ref,
                                          description: booking.serviceType,
                                          defaultPhone: context.read<AuthController>().user?.phone ?? '',
                                        ),
                                      ),
                                    ),
                                    child: Text(t('services.pay')),
                                  )
                                : null,
                          ),
                        );
                      },
                    ),
    );
  }
}
