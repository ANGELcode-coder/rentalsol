import 'package:file_picker/file_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/models/models.dart';
import '../../core/network/api_client.dart';
import '../../core/network/api_exception.dart';
import '../../core/theme/app_theme.dart';
import '../../core/utils/cameroon.dart';
import '../../core/widgets/ui.dart';
import '../../l10n/locale_controller.dart';
import '../auth/auth_controller.dart';
import '../auth/auth_screens.dart';

class AccountScreen extends StatefulWidget {
  const AccountScreen({super.key, this.pickFile});

  final Future<PlatformFile?> Function()? pickFile;

  @override
  State<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends State<AccountScreen> {
  final _name = TextEditingController();
  final _phone = TextEditingController();
  String? _feedback;
  bool _busy = false;

  @override
  void dispose() {
    _name.dispose();
    _phone.dispose();
    super.dispose();
  }

  void _sync(UserProfile? user) {
    if (user == null) return;
    if (_name.text.isEmpty) _name.text = user.name;
    if (_phone.text.isEmpty) _phone.text = formatCameroonPhone(user.phone);
  }

  Future<void> _save() async {
    final locale = context.read<LocaleController>();
    setState(() {
      _busy = true;
      _feedback = null;
    });
    try {
      await context.read<AuthController>().updateProfile({
        'name': _name.text.trim(),
        'phone': formatCameroonPhone(_phone.text),
        'language': locale.lang,
      });
      setState(() => _feedback = locale.t('account.saved'));
    } catch (error) {
      setState(() => _feedback = apiErrorMessage(error, locale.t('common.error')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _uploadKyc() async {
    final t = context.read<LocaleController>().t;
    PlatformFile? file;
    if (widget.pickFile != null) {
      file = await widget.pickFile!();
    } else {
      final result = await FilePicker.platform.pickFiles(withData: true);
      if (result != null && result.files.isNotEmpty) file = result.files.first;
    }
    if (file?.bytes == null) return;
    if (!mounted) return;
    setState(() => _busy = true);
    try {
      final api = context.read<ApiClient>();
      await api.upload(bytes: file!.bytes!, filename: file.name, purpose: 'kyc');
      if (!mounted) return;
      await context.read<AuthController>().refresh();
      if (!mounted) return;
      setState(() => _feedback = t('pending.uploaded'));
    } catch (error) {
      setState(() => _feedback = apiErrorMessage(error, t('common.error')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Color _kycColor(String status) {
    switch (status) {
      case 'approved':
        return AppColors.forest;
      case 'pending':
        return AppColors.gold;
      case 'rejected':
        return Colors.red.shade700;
      default:
        return AppColors.earth;
    }
  }

  @override
  Widget build(BuildContext context) {
    final locale = context.watch<LocaleController>();
    final t = locale.t;
    final auth = context.watch<AuthController>();
    _sync(auth.user);

    return Scaffold(
      appBar: AppBar(
        title: Text(t('account.title')),
        actions: [
          LanguageToggle(lang: locale.lang, onToggle: locale.toggle),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(t('account.language')),
            subtitle: Text(locale.lang == 'en' ? 'English' : 'Français'),
            trailing: SegmentedButton<String>(
              segments: const [
                ButtonSegment(value: 'en', label: Text('EN')),
                ButtonSegment(value: 'fr', label: Text('FR')),
              ],
              selected: {locale.lang},
              onSelectionChanged: (value) => locale.setLang(value.first),
            ),
          ),
          const Divider(),
          if (!auth.isLoggedIn) ...[
            Text(t('account.guest')),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute<void>(builder: (_) => const LoginScreen()),
              ),
              child: Text(t('nav.login')),
            ),
            TextButton(
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute<void>(builder: (_) => const RegisterScreen()),
              ),
              child: Text(t('nav.register')),
            ),
          ] else ...[
            Text(auth.user!.email),
            Text('${auth.user!.role} · ${auth.user!.status}'),
            const SizedBox(height: 8),
            Row(
              children: [
                Text('${t('account.kyc')}: '),
                StatusChip(
                  key: const Key('kyc-badge'),
                  label: t('kyc.${auth.user!.kycStatus}'),
                  tone: _kycColor(auth.user!.kycStatus),
                ),
              ],
            ),
            if (auth.user!.status == 'pending') ...[
              const SizedBox(height: 12),
              Text(t('pending.title'), style: const TextStyle(fontWeight: FontWeight.w700)),
              Text(t('pending.body')),
            ],
            const SizedBox(height: 12),
            TextField(controller: _name, decoration: InputDecoration(labelText: t('auth.name'))),
            const SizedBox(height: 8),
            TextField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              decoration: InputDecoration(labelText: t('auth.phone')),
            ),
            const SizedBox(height: 12),
            FilledButton(
              onPressed: _busy ? null : _save,
              child: Text(t('common.save')),
            ),
            const SizedBox(height: 8),
            OutlinedButton(
              onPressed: _busy ? null : _uploadKyc,
              child: Text(t('pending.upload')),
            ),
            const SizedBox(height: 8),
            TextButton(
              onPressed: () => context.read<AuthController>().logout(),
              child: Text(t('nav.logout')),
            ),
          ],
          if (_feedback != null) ...[const SizedBox(height: 12), Text(_feedback!)],
        ],
      ),
    );
  }
}
