import 'package:file_picker/file_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/config/contact.dart';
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
import '../services/services_screens.dart';

class MoreScreen extends StatelessWidget {
  const MoreScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final t = context.watch<LocaleController>().t;
    return Scaffold(
      appBar: AppBar(title: Text(t('more.title'))),
      body: ListView(
        children: [
          ListTile(
            leading: const Icon(Icons.handshake_outlined),
            title: Text(t('more.concierge')),
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute<void>(builder: (_) => const ConciergeScreen()),
            ),
          ),
          ListTile(
            leading: const Icon(Icons.work_outline),
            title: Text(t('more.jobs')),
            onTap: () => Navigator.of(context).push(
              MaterialPageRoute<void>(builder: (_) => const JobsScreen()),
            ),
          ),
          ListTile(
            leading: const Icon(Icons.event_available_outlined),
            title: Text(t('more.bookings')),
            onTap: () async {
              if (!await ensureLoggedIn(context) || !context.mounted) return;
              Navigator.of(context).push(
                MaterialPageRoute<void>(builder: (_) => const MyBookingsScreen()),
              );
            },
          ),
          const Divider(),
          ListTile(
            leading: const Icon(Icons.support_agent_outlined),
            title: Text(t('contact.title')),
            subtitle: Text(t('contact.body')),
          ),
          ListTile(
            leading: const Icon(Icons.chat_outlined),
            title: Text(t('contact.whatsapp')),
            subtitle: const Text(ContactConfig.phoneDisplay),
            onTap: () => openWhatsApp(
              ContactConfig.whatsappDigits,
              text: ContactConfig.whatsappPrefill(context.read<LocaleController>().lang),
            ),
          ),
          ListTile(
            leading: const Icon(Icons.phone_outlined),
            title: Text(t('contact.call')),
            onTap: () => openPhoneCall(ContactConfig.phoneE164),
          ),
          ListTile(
            leading: const Icon(Icons.email_outlined),
            title: Text(t('contact.email')),
            subtitle: const Text(ContactConfig.email),
            onTap: () => defaultOpenUrl(Uri.parse(ContactConfig.mailtoHref(subject: 'SMOOTH support'))),
          ),
        ],
      ),
    );
  }
}

class ConciergeScreen extends StatefulWidget {
  const ConciergeScreen({super.key});

  @override
  State<ConciergeScreen> createState() => _ConciergeScreenState();
}

class _ConciergeScreenState extends State<ConciergeScreen> {
  String _type = 'errand';
  final _details = TextEditingController();
  final _location = TextEditingController();
  final _city = TextEditingController();
  final _date = TextEditingController();
  final _time = TextEditingController();
  List<ConciergeCatalogItem> _catalog = [];
  List<ConciergeRequest> _mine = [];
  String? _feedback;
  bool _loadingMine = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _loadCatalog();
      _loadMine();
    });
  }

  @override
  void dispose() {
    _details.dispose();
    _location.dispose();
    _city.dispose();
    _date.dispose();
    _time.dispose();
    super.dispose();
  }

  Future<void> _loadCatalog() async {
    try {
      final api = context.read<ApiClient>();
      final envelope = await api.get('/concierge/catalog');
      if (!mounted) return;
      setState(() {
        _catalog = asList(api.dataOf(envelope)['catalog'])
            .map((item) => ConciergeCatalogItem.fromJson(asMap(item)))
            .toList();
      });
    } catch (_) {
      // Catalog display is helpful but booking still uses the server price.
    }
  }

  Future<void> _loadMine() async {
    if (!context.read<AuthController>().isLoggedIn) return;
    setState(() => _loadingMine = true);
    try {
      final api = context.read<ApiClient>();
      final envelope = await api.get('/concierge/mine');
      if (!mounted) return;
      setState(() {
        _mine = asList(api.dataOf(envelope)['requests'])
            .map((item) => ConciergeRequest.fromJson(asMap(item)))
            .toList();
      });
    } catch (_) {
      // Listing own requests is optional on this screen.
    } finally {
      if (mounted) setState(() => _loadingMine = false);
    }
  }

  Future<void> _submit() async {
    final locale = context.read<LocaleController>();
    final t = locale.t;
    if (!await ensureLoggedIn(context) || !mounted) return;
    if (context.read<AuthController>().user?.role != 'client') {
      setState(() => _feedback = t('concierge.loginHint'));
      return;
    }
    try {
      final api = context.read<ApiClient>();
      final envelope = await api.post('/concierge', body: {
        'type': _type,
        'details': _details.text.trim(),
        'location': _location.text.trim(),
        'city': _city.text.trim(),
        'date': _date.text.trim(),
        'time': _time.text.trim(),
      });
      final request = ConciergeRequest.fromJson(asMap(api.dataOf(envelope)['request']));
      setState(() => _feedback = '${t('concierge.created')} ${request.ref}');
      await _loadMine();
    } catch (error) {
      setState(() => _feedback = apiErrorMessage(error, t('common.error')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final locale = context.watch<LocaleController>();
    final t = locale.t;
    return Scaffold(
      appBar: AppBar(title: Text(t('concierge.title'))),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(t('concierge.subtitle'), style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8),
          Text(t('concierge.fr53')),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            initialValue: _type,
            decoration: InputDecoration(labelText: t('concierge.type')),
            items: kConciergeTypes
                .map((type) => DropdownMenuItem(value: type, child: Text(t('concierge.types.$type'))))
                .toList(),
            onChanged: (value) => setState(() => _type = value ?? 'errand'),
          ),
          const SizedBox(height: 8),
          Builder(
            builder: (context) {
              ConciergeCatalogItem? selected;
              for (final item in _catalog) {
                if (item.type == _type) selected = item;
              }
              if (selected == null) return const SizedBox.shrink();
              if (selected.requiresQuote) {
                return Text(t('concierge.awaitingQuote'), key: const Key('concierge-awaiting-quote'));
              }
              return Text(
                '${t('concierge.catalogPrice')}: ${formatFcfa(selected.priceXaf, lang: locale.lang)}',
                key: const Key('concierge-catalog-price'),
              );
            },
          ),
          const SizedBox(height: 8),
          TextField(controller: _details, maxLines: 3, decoration: InputDecoration(labelText: t('concierge.details'))),
          const SizedBox(height: 8),
          TextField(controller: _location, decoration: InputDecoration(labelText: t('concierge.location'))),
          const SizedBox(height: 8),
          TextField(controller: _city, decoration: InputDecoration(labelText: t('common.city'))),
          const SizedBox(height: 8),
          TextField(controller: _date, decoration: InputDecoration(labelText: t('concierge.date'))),
          const SizedBox(height: 8),
          TextField(controller: _time, decoration: InputDecoration(labelText: t('concierge.time'))),
          const SizedBox(height: 12),
          FilledButton(onPressed: _submit, child: Text(t('concierge.submit'))),
          if (_feedback != null) ...[const SizedBox(height: 8), Text(_feedback!)],
          const SizedBox(height: 24),
          Text(t('concierge.mine'), style: Theme.of(context).textTheme.titleMedium),
          if (_loadingMine) const LinearProgressIndicator(),
          ..._mine.map(
            (request) => Card(
              child: ListTile(
                title: Text('${request.ref} · ${t('concierge.types.${request.type}')}'),
                subtitle: Text(
                  request.awaitingQuote
                      ? '${t('status.${request.status}')} · ${t('concierge.awaitingQuote')}'
                      : '${t('status.${request.status}')} · ${formatFcfa(request.cost, lang: locale.lang)}',
                ),
                trailing: request.paymentStatus == 'unpaid' && !request.awaitingQuote
                    ? TextButton(
                        onPressed: () => Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) => CheckoutScreen(
                              amount: request.cost,
                              conciergeRef: request.ref,
                              description: request.type,
                            ),
                          ),
                        ),
                        child: Text(t('pay.payNow')),
                      )
                    : (request.awaitingQuote ? Text(t('concierge.awaitingQuote')) : null),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class JobsScreen extends StatefulWidget {
  const JobsScreen({super.key});

  @override
  State<JobsScreen> createState() => _JobsScreenState();
}

class _JobsScreenState extends State<JobsScreen> {
  List<JobPost> _jobs = [];
  bool _loading = true;
  String? _error;
  final _query = TextEditingController();

  @override
  void initState() {
    super.initState();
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
      final envelope = await api.get('/jobs', query: {'q': _query.text.trim(), 'limit': '20'});
      if (!mounted) return;
      setState(() {
        _jobs = asList(api.dataOf(envelope)['jobs']).map((item) => JobPost.fromJson(asMap(item))).toList();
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
    final t = context.watch<LocaleController>().t;
    return Scaffold(
      appBar: AppBar(title: Text(t('jobs.title'))),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(12),
            child: TextField(
              controller: _query,
              decoration: InputDecoration(labelText: t('common.search')),
              onSubmitted: (_) => _load(),
            ),
          ),
          Expanded(
            child: _loading
                ? LoadingView(label: t('common.loading'))
                : _error != null
                    ? ErrorView(message: _error!, retryLabel: t('common.retry'), onRetry: _load)
                    : _jobs.isEmpty
                        ? EmptyView(message: t('common.empty'))
                        : ListView.builder(
                            itemCount: _jobs.length,
                            itemBuilder: (context, index) {
                              final job = _jobs[index];
                              return Card(
                                margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                                child: ListTile(
                                  title: Text(job.title),
                                  subtitle: Text('${job.location} · ${job.category}'),
                                  onTap: () => Navigator.of(context).push(
                                    MaterialPageRoute<void>(builder: (_) => JobDetailScreen(id: job.id)),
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

class JobDetailScreen extends StatefulWidget {
  const JobDetailScreen({super.key, required this.id, this.pickFile});

  final String id;
  final Future<PlatformFile?> Function()? pickFile;

  @override
  State<JobDetailScreen> createState() => _JobDetailScreenState();
}

class _JobDetailScreenState extends State<JobDetailScreen> {
  JobPost? _job;
  bool _loading = true;
  String? _error;
  final _cover = TextEditingController();
  PlatformFile? _cv;
  String? _feedback;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  @override
  void dispose() {
    _cover.dispose();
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
      final envelope = await api.get('/jobs/${widget.id}');
      if (!mounted) return;
      setState(() => _job = JobPost.fromJson(asMap(api.dataOf(envelope)['job'])));
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = apiErrorMessage(error, t('common.error')));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _pickCv() async {
    if (widget.pickFile != null) {
      final file = await widget.pickFile!();
      if (file != null) setState(() => _cv = file);
      return;
    }
    final result = await FilePicker.platform.pickFiles(withData: true);
    if (result != null && result.files.isNotEmpty) {
      setState(() => _cv = result.files.first);
    }
  }

  Future<void> _apply() async {
    final t = context.read<LocaleController>().t;
    if (!await ensureLoggedIn(context) || !mounted) return;
    if (_cv?.bytes == null) {
      setState(() => _feedback = t('common.required'));
      return;
    }
    try {
      final api = context.read<ApiClient>();
      final uploaded = await api.upload(
        bytes: _cv!.bytes!,
        filename: _cv!.name,
        purpose: 'cv',
      );
      final url = asString(api.dataOf(uploaded)['url']);
      await api.post('/jobs/${widget.id}/apply', body: {
        'cvUrl': url,
        'coverLetter': _cover.text.trim(),
      });
      setState(() => _feedback = t('jobs.applied'));
    } catch (error) {
      setState(() => _feedback = apiErrorMessage(error, t('common.error')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.watch<LocaleController>().t;
    if (_loading) {
      return Scaffold(appBar: AppBar(), body: LoadingView(label: t('common.loading')));
    }
    if (_error != null) {
      return Scaffold(
        appBar: AppBar(),
        body: ErrorView(message: _error!, retryLabel: t('common.retry'), onRetry: _load),
      );
    }
    final job = _job;
    if (job == null) {
      return Scaffold(appBar: AppBar(), body: EmptyView(message: t('common.empty')));
    }
    return Scaffold(
      appBar: AppBar(title: Text(job.title)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text('${job.location}${job.city.isEmpty ? '' : ' · ${job.city}'}'),
          Text('${job.category} · ${job.type}'),
          if (job.salary.isNotEmpty) Text('${t('jobs.salary')}: ${job.salary}'),
          const SizedBox(height: 8),
          Text(job.description),
          if (job.requirements.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text('${t('jobs.requirements')}: ${job.requirements}'),
          ],
          const SizedBox(height: 16),
          TextField(controller: _cover, maxLines: 3, decoration: InputDecoration(labelText: t('jobs.coverLetter'))),
          const SizedBox(height: 8),
          OutlinedButton(onPressed: _pickCv, child: Text(_cv?.name ?? t('jobs.pickCv'))),
          const SizedBox(height: 8),
          FilledButton(onPressed: _apply, child: Text(t('jobs.apply'))),
          if (_feedback != null) ...[const SizedBox(height: 8), Text(_feedback!)],
        ],
      ),
    );
  }
}
