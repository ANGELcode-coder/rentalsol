import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/constants.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/api_exception.dart';
import '../../core/utils/cameroon.dart';
import '../../core/widgets/ui.dart';
import '../../l10n/locale_controller.dart';

class PropertiesScreen extends StatefulWidget {
  const PropertiesScreen({super.key, this.initialCity, this.initialQuery});

  final String? initialCity;
  final String? initialQuery;

  @override
  State<PropertiesScreen> createState() => _PropertiesScreenState();
}

class _PropertiesScreenState extends State<PropertiesScreen> {
  final _query = TextEditingController();
  String _city = '';
  String _status = '';
  String _category = '';
  List<Listing> _listings = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _city = widget.initialCity ?? '';
    _query.text = widget.initialQuery ?? '';
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  @override
  void dispose() {
    _query.dispose();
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
      final envelope = await api.get('/listings', query: {
        'q': _query.text.trim(),
        'city': _city,
        'status': _status,
        'category': _category,
        'limit': '20',
      });
      final listings = asList(api.dataOf(envelope)['listings'])
          .map((item) => Listing.fromJson(asMap(item)))
          .toList();
      if (!mounted) return;
      setState(() => _listings = listings);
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
      appBar: AppBar(title: Text(t('property.title'))),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              children: [
                TextField(
                  controller: _query,
                  decoration: InputDecoration(labelText: t('common.search')),
                  onSubmitted: (_) => _load(),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: DropdownButtonFormField<String>(
                        initialValue: _city,
                        decoration: InputDecoration(labelText: t('common.city')),
                        items: [
                          DropdownMenuItem(value: '', child: Text(t('common.all'))),
                          ...kCities.map((city) => DropdownMenuItem(value: city, child: Text(city))),
                        ],
                        onChanged: (value) => setState(() => _city = value ?? ''),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: DropdownButtonFormField<String>(
                        key: const Key('properties-listing-type'),
                        initialValue: _status,
                        decoration: InputDecoration(labelText: t('property.listingType')),
                        items: [
                          DropdownMenuItem(value: '', child: Text(t('common.all'))),
                          ...kListingStatuses.map(
                            (status) => DropdownMenuItem(
                              value: status,
                              child: Text(t('property.types.$status')),
                            ),
                          ),
                        ],
                        onChanged: (value) => setState(() => _status = value ?? ''),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                DropdownButtonFormField<String>(
                  key: const Key('properties-category'),
                  initialValue: _category,
                  decoration: InputDecoration(labelText: t('property.category')),
                  items: [
                    DropdownMenuItem(value: '', child: Text(t('common.all'))),
                    ...kListingTypes.map((type) => DropdownMenuItem(value: type, child: Text(type))),
                  ],
                  onChanged: (value) => setState(() => _category = value ?? ''),
                ),
                const SizedBox(height: 8),
                FilledButton(onPressed: _load, child: Text(t('common.search'))),
              ],
            ),
          ),
          Expanded(
            child: _loading
                ? LoadingView(label: t('common.loading'))
                : _error != null
                    ? ErrorView(message: _error!, retryLabel: t('common.retry'), onRetry: _load)
                    : _listings.isEmpty
                        ? EmptyView(message: t('common.empty'))
                        : ListView.builder(
                            itemCount: _listings.length,
                            itemBuilder: (context, index) {
                              final listing = _listings[index];
                              return Card(
                                key: Key('listing-${listing.id}'),
                                margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                                child: ListTile(
                                  title: Text(listing.title),
                                  subtitle: Text(
                                    '${listing.city}${listing.neighbourhood.isEmpty ? '' : ' · ${listing.neighbourhood}'} · ${t('property.types.${listing.status}')}',
                                  ),
                                  trailing: PriceText(formatFcfa(listing.price, lang: locale.lang)),
                                  onTap: () => Navigator.of(context).push(
                                    MaterialPageRoute<void>(
                                      builder: (_) => PropertyDetailScreen(id: listing.id),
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

class PropertyDetailScreen extends StatefulWidget {
  const PropertyDetailScreen({super.key, required this.id, this.opener = defaultOpenUrl});

  final String id;
  final UrlOpener opener;

  @override
  State<PropertyDetailScreen> createState() => _PropertyDetailScreenState();
}

class _PropertyDetailScreenState extends State<PropertyDetailScreen> {
  Listing? _listing;
  bool _loading = true;
  String? _error;
  final _message = TextEditingController();
  String? _feedback;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  @override
  void dispose() {
    _message.dispose();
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
      final envelope = await api.get('/listings/${widget.id}');
      if (!mounted) return;
      setState(() => _listing = Listing.fromJson(asMap(api.dataOf(envelope)['listing'])));
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = apiErrorMessage(error, t('common.error')));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _enquire() async {
    final locale = context.read<LocaleController>();
    final listing = _listing;
    if (listing == null) return;
    try {
      final api = context.read<ApiClient>();
      await api.post('/listings/${listing.id}/enquiry', body: {
        'channel': 'form',
        'message': _message.text.trim(),
        'phone': listing.owner?.phone,
        'whatsappNumber': listing.owner?.whatsappNumber.isNotEmpty == true
            ? listing.owner!.whatsappNumber
            : listing.owner?.phone,
      });
      setState(() => _feedback = locale.t('property.enquirySent'));
    } catch (error) {
      setState(() => _feedback = apiErrorMessage(error, locale.t('common.error')));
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
    final listing = _listing;
    if (listing == null) {
      return Scaffold(appBar: AppBar(), body: EmptyView(message: t('common.empty')));
    }
    final ownerPhone = listing.owner?.whatsappNumber.isNotEmpty == true
        ? listing.owner!.whatsappNumber
        : listing.owner?.phone;

    return Scaffold(
      appBar: AppBar(title: Text(listing.title)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (listing.photos.isNotEmpty)
            SizedBox(
              height: 180,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: listing.photos.length,
                separatorBuilder: (_, __) => const SizedBox(width: 8),
                itemBuilder: (context, index) {
                  return ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: Image.network(
                      listing.photos[index],
                      width: 240,
                      fit: BoxFit.cover,
                      errorBuilder: (_, __, ___) => Container(
                        width: 240,
                        color: Colors.black12,
                        alignment: Alignment.center,
                        child: Text(t('property.gallery')),
                      ),
                    ),
                  );
                },
              ),
            )
          else
            Container(
              height: 120,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Text(t('property.gallery')),
            ),
          const SizedBox(height: 12),
          PriceText(formatFcfa(listing.price, lang: locale.lang)),
          Text('${listing.city} · ${listing.neighbourhood} · ${listing.address}'),
          if (listing.verified) StatusChip(label: t('common.verified')),
          const SizedBox(height: 12),
          Text(listing.description),
          const SizedBox(height: 12),
          Text(
            '${t('property.bedrooms')}: ${listing.bedrooms} · ${t('property.baths')}: ${listing.bathrooms}'
            '${listing.size > 0 ? ' · ${t('property.size')}: ${listing.size} m²' : ''}',
          ),
          if (listing.amenities.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text('${t('property.amenities')}: ${listing.amenities.join(', ')}'),
          ],
          if (listing.owner != null) ...[
            const SizedBox(height: 8),
            Text('${t('property.owner')}: ${listing.owner!.name}'),
          ],
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: FilledButton(
                  onPressed: () => openWhatsApp(
                    ownerPhone,
                    text: whatsappEnquiryText(locale.lang, listing.title),
                    opener: widget.opener,
                  ),
                  child: Text(t('property.whatsapp')),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: OutlinedButton(
                  onPressed: () => openPhoneCall(listing.owner?.phone, opener: widget.opener),
                  child: Text(t('property.call')),
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _message,
            maxLines: 3,
            decoration: InputDecoration(labelText: t('property.enquiryMessage')),
          ),
          const SizedBox(height: 8),
          FilledButton(onPressed: _enquire, child: Text(t('property.enquire'))),
          if (_feedback != null) ...[const SizedBox(height: 8), Text(_feedback!)],
        ],
      ),
    );
  }
}
