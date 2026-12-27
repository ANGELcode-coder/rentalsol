import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/config/app_config.dart';
import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/api_exception.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/cameroon.dart';
import '../../l10n/locale_controller.dart';
import '../auth/auth_controller.dart';
import '../auth/auth_screens.dart';

class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({
    super.key,
    required this.amount,
    this.bookingRef,
    this.conciergeRef,
    this.description,
    this.defaultPhone = '',
    this.pollInterval = AppConfig.paymentPollInterval,
    this.opener = defaultOpenUrl,
  });

  final int amount;
  final String? bookingRef;
  final String? conciergeRef;
  final String? description;
  final String defaultPhone;
  final Duration pollInterval;
  final UrlOpener opener;

  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  late final TextEditingController _phone;
  String _provider = 'mtn_momo';
  bool _useCampay = false;
  PaymentRecord? _payment;
  PaymentReceipt? _receipt;
  String? _error;
  bool _busy = false;
  Timer? _poll;

  @override
  void initState() {
    super.initState();
    _phone = TextEditingController(text: formatCameroonPhone(widget.defaultPhone));
    final detected = detectCameroonOperator(widget.defaultPhone);
    if (detected != null) _provider = detected;
  }

  @override
  void dispose() {
    _poll?.cancel();
    _phone.dispose();
    super.dispose();
  }

  String? get _detected => detectCameroonOperator(_phone.text);

  Future<void> _start() async {
    final locale = context.read<LocaleController>();
    final t = locale.t;
    if (!await ensureLoggedIn(context)) return;
    if (!mounted) return;
    if (!isValidCameroonMobile(_phone.text)) {
      setState(() => _error = t('pay.invalidPhone'));
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final api = context.read<ApiClient>();
      final body = <String, dynamic>{
        'provider': _useCampay ? 'campay' : _provider,
        'amount': widget.amount,
        'phone': formatCameroonPhone(_phone.text),
        'description': widget.description ?? '',
      };
      if (widget.bookingRef != null && widget.bookingRef!.isNotEmpty) {
        body['bookingRef'] = widget.bookingRef;
      }
      if (widget.conciergeRef != null && widget.conciergeRef!.isNotEmpty) {
        body['conciergeRef'] = widget.conciergeRef;
      }
      final envelope = await api.post('/payments/initiate', body: body);
      final data = api.dataOf(envelope);
      final paymentJson = data['payment'] is Map ? asMap(data['payment']) : data;
      setState(() => _payment = PaymentRecord.fromJson(paymentJson));
      _startPolling();
    } catch (error) {
      setState(() => _error = apiErrorMessage(error, t('common.error')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _startPolling() {
    _poll?.cancel();
    _poll = Timer.periodic(widget.pollInterval, (_) => _refreshPayment());
    _refreshPayment();
  }

  Future<void> _refreshPayment() async {
    final payment = _payment;
    if (payment == null || payment.isTerminal) return;
    try {
      final api = context.read<ApiClient>();
      final envelope = await api.get('/payments/${payment.ref}');
      final next = PaymentRecord.fromJson(asMap(api.dataOf(envelope)['payment']));
      if (!mounted) return;
      setState(() => _payment = next);
      if (next.isPaid) {
        _poll?.cancel();
        await _loadReceipt(next.ref);
      } else if (next.isTerminal) {
        _poll?.cancel();
      }
    } catch (_) {
      // Keep polling through transient errors.
    }
  }

  Future<void> _loadReceipt(String ref) async {
    try {
      final api = context.read<ApiClient>();
      final envelope = await api.get('/payments/$ref/receipt');
      if (!mounted) return;
      setState(() {
        _receipt = PaymentReceipt.fromJson(asMap(api.dataOf(envelope)['receipt']));
      });
    } catch (_) {}
  }

  Future<void> _sandboxConfirm() async {
    final payment = _payment;
    if (payment == null) return;
    setState(() => _busy = true);
    try {
      final api = context.read<ApiClient>();
      final envelope = await api.post('/payments/confirm', body: {'paymentRef': payment.ref});
      setState(() => _payment = PaymentRecord.fromJson(asMap(api.dataOf(envelope)['payment'])));
      await _refreshPayment();
    } catch (error) {
      setState(() => _error = apiErrorMessage(error, context.read<LocaleController>().t('common.error')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final locale = context.watch<LocaleController>();
    final t = locale.t;
    final auth = context.watch<AuthController>();
    if (_receipt != null) {
      return ReceiptView(receipt: _receipt!, lang: locale.lang, t: t);
    }

    return Scaffold(
      appBar: AppBar(title: Text(t('pay.title'))),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Text(t('pay.subtitle')),
          const SizedBox(height: 8),
          Text(
            formatFcfa(widget.amount, lang: locale.lang),
            style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800, color: AppColors.forest),
          ),
          if (!auth.isLoggedIn) ...[
            const SizedBox(height: 12),
            Text(t('pay.loginHint')),
          ],
          if (widget.amount <= 0)
            Text(
              widget.conciergeRef != null && widget.conciergeRef!.isNotEmpty
                  ? t('pay.awaitingQuote')
                  : t('pay.missingAmount'),
            ),
          const SizedBox(height: 16),
          if (_payment == null) ...[
            TextField(
              key: const Key('checkout-phone'),
              controller: _phone,
              keyboardType: TextInputType.phone,
              decoration: InputDecoration(
                labelText: t('pay.phone'),
                hintText: '+237 6XX XXX XXX',
              ),
              onChanged: (value) {
                final operator = detectCameroonOperator(value);
                setState(() {
                  if (operator != null && !_useCampay) _provider = operator;
                });
              },
            ),
            const SizedBox(height: 8),
            Text(
              _detected != null ? t('pay.detected.$_detected') : t('pay.detectHint'),
              key: const Key('checkout-operator-hint'),
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              children: [
                for (final item in ['mtn_momo', 'orange_money'])
                  ChoiceChip(
                    key: Key('provider-$item'),
                    label: Text(t('pay.providers.$item')),
                    selected: !_useCampay && _provider == item,
                    onSelected: (_) => setState(() {
                      _useCampay = false;
                      _provider = item;
                    }),
                  ),
              ],
            ),
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              value: _useCampay,
              onChanged: (value) => setState(() => _useCampay = value ?? false),
              title: Text(t('pay.campay')),
            ),
            FilledButton(
              key: const Key('checkout-pay'),
              onPressed: _busy || widget.amount <= 0 ? null : _start,
              child: Text(_busy ? t('common.loading') : t('pay.payNow')),
            ),
          ] else ...[
            Text(t('pay.pendingHint')),
            const SizedBox(height: 8),
            Text('${t('pay.reference')}: ${_payment!.ref}'),
            Text('${t('common.status')}: ${_payment!.status}'),
            if (_payment!.paymentUrl.isNotEmpty)
              FilledButton(
                onPressed: () => widget.opener(Uri.parse(_payment!.paymentUrl)),
                child: Text(t('pay.openWallet')),
              ),
            if (_payment!.simulated)
              FilledButton(
                onPressed: _busy ? null : _sandboxConfirm,
                child: Text(t('pay.sandboxConfirm')),
              ),
          ],
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
          ],
        ],
      ),
    );
  }
}

class ReceiptView extends StatelessWidget {
  const ReceiptView({
    super.key,
    required this.receipt,
    required this.lang,
    required this.t,
  });

  final PaymentReceipt receipt;
  final String lang;
  final String Function(String key) t;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(t('pay.receiptTitle'))),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              formatFcfa(receipt.amount, lang: lang),
              style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800, color: AppColors.forest),
            ),
            const SizedBox(height: 16),
            Text('${t('pay.reference')}: ${receipt.ref}'),
            Text('${t('pay.provider')}: ${t('pay.providers.${receipt.provider}')}'),
            Text('${t('pay.phoneShort')}: ${formatCameroonPhone(receipt.phone)}'),
            Text('${t('pay.transaction')}: ${receipt.transactionId.isEmpty ? '-' : receipt.transactionId}'),
            const SizedBox(height: 16),
            Text(t('pay.receiptThanks')),
          ],
        ),
      ),
    );
  }
}
