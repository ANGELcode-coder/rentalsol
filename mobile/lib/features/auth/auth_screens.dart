import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../../core/constants.dart';
import '../../core/network/api_exception.dart';
import '../../core/utils/cameroon.dart';
import '../../l10n/locale_controller.dart';
import 'auth_controller.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final t = context.read<LocaleController>().t;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<AuthController>().login(_email.text.trim(), _password.text);
      if (mounted) Navigator.of(context).pop(true);
    } catch (error) {
      setState(() => _error = apiErrorMessage(error, t('errors.login')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.watch<LocaleController>().t;
    return Scaffold(
      appBar: AppBar(title: Text(t('auth.loginTitle'))),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          TextField(
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            decoration: InputDecoration(labelText: t('auth.email')),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _password,
            obscureText: true,
            decoration: InputDecoration(labelText: t('auth.password')),
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
          ],
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _busy ? null : _submit,
            child: Text(_busy ? t('common.loading') : t('auth.login')),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(builder: (_) => const ForgotPasswordScreen()),
            ),
            child: Text(t('auth.forgot')),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pushReplacement(
              MaterialPageRoute<void>(builder: (_) => const RegisterScreen()),
            ),
            child: Text('${t('auth.noAccount')} ${t('auth.register')}'),
          ),
        ],
      ),
    );
  }
}

class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _password = TextEditingController();
  String _role = 'client';
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _phone.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final locale = context.read<LocaleController>();
    final t = locale.t;
    if (_password.text.length < 8) {
      setState(() => _error = t('auth.passwordMin'));
      return;
    }
    if (!isValidCameroonMobile(_phone.text)) {
      setState(() => _error = t('auth.invalidPhone'));
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<AuthController>().register({
        'name': _name.text.trim(),
        'email': _email.text.trim(),
        'phone': formatCameroonPhone(_phone.text),
        'password': _password.text,
        'role': _role,
        'language': locale.lang,
      });
      if (mounted) Navigator.of(context).pop(true);
    } catch (error) {
      setState(() => _error = apiErrorMessage(error, t('errors.register')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.watch<LocaleController>().t;
    return Scaffold(
      appBar: AppBar(title: Text(t('auth.registerTitle'))),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          TextField(controller: _name, decoration: InputDecoration(labelText: t('auth.name'))),
          const SizedBox(height: 12),
          TextField(
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            decoration: InputDecoration(labelText: t('auth.email')),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _phone,
            keyboardType: TextInputType.phone,
            decoration: InputDecoration(
              labelText: t('auth.phone'),
              hintText: '+237 6XX XXX XXX',
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _password,
            obscureText: true,
            decoration: InputDecoration(labelText: t('auth.password')),
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            initialValue: _role,
            decoration: InputDecoration(labelText: t('auth.role')),
            items: kRegisterRoles
                .map((role) => DropdownMenuItem(value: role, child: Text(t('auth.roles.$role'))))
                .toList(),
            onChanged: (value) => setState(() => _role = value ?? 'client'),
          ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
          ],
          const SizedBox(height: 16),
          FilledButton(
            onPressed: _busy ? null : _submit,
            child: Text(_busy ? t('common.loading') : t('auth.register')),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pushReplacement(
              MaterialPageRoute<void>(builder: (_) => const LoginScreen()),
            ),
            child: Text('${t('auth.hasAccount')} ${t('auth.login')}'),
          ),
        ],
      ),
    );
  }
}

class ForgotPasswordScreen extends StatefulWidget {
  const ForgotPasswordScreen({super.key});

  @override
  State<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends State<ForgotPasswordScreen> {
  final _email = TextEditingController();
  String? _message;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final t = context.read<LocaleController>().t;
    setState(() {
      _error = null;
      _message = null;
    });
    try {
      await context.read<AuthController>().forgotPassword(_email.text.trim());
      setState(() => _message = t('auth.resetSent'));
    } catch (error) {
      setState(() => _error = apiErrorMessage(error, t('common.error')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.watch<LocaleController>().t;
    return Scaffold(
      appBar: AppBar(title: Text(t('auth.forgotTitle'))),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          TextField(
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            decoration: InputDecoration(labelText: t('auth.email')),
          ),
          if (_message != null) ...[const SizedBox(height: 12), Text(_message!)],
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
          ],
          const SizedBox(height: 16),
          FilledButton(onPressed: _submit, child: Text(t('auth.sendReset'))),
          TextButton(
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(builder: (_) => const ResetPasswordScreen()),
            ),
            child: Text(t('auth.resetTitle')),
          ),
        ],
      ),
    );
  }
}

class ResetPasswordScreen extends StatefulWidget {
  const ResetPasswordScreen({super.key});

  @override
  State<ResetPasswordScreen> createState() => _ResetPasswordScreenState();
}

class _ResetPasswordScreenState extends State<ResetPasswordScreen> {
  final _token = TextEditingController();
  final _password = TextEditingController();
  String? _message;
  String? _error;

  @override
  void dispose() {
    _token.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final t = context.read<LocaleController>().t;
    setState(() {
      _error = null;
      _message = null;
    });
    try {
      await context.read<AuthController>().resetPassword(_token.text.trim(), _password.text);
      setState(() => _message = t('auth.resetOk'));
    } catch (error) {
      setState(() => _error = apiErrorMessage(error, t('common.error')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.watch<LocaleController>().t;
    return Scaffold(
      appBar: AppBar(title: Text(t('auth.resetTitle'))),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          TextField(controller: _token, decoration: InputDecoration(labelText: t('auth.token'))),
          const SizedBox(height: 12),
          TextField(
            controller: _password,
            obscureText: true,
            decoration: InputDecoration(labelText: t('auth.newPassword')),
          ),
          if (_message != null) ...[const SizedBox(height: 12), Text(_message!)],
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
          ],
          const SizedBox(height: 16),
          FilledButton(onPressed: _submit, child: Text(t('auth.reset'))),
        ],
      ),
    );
  }
}

Future<bool> ensureLoggedIn(BuildContext context) async {
  if (context.read<AuthController>().isLoggedIn) return true;
  final result = await Navigator.of(context).push<bool>(
    MaterialPageRoute(builder: (_) => const LoginScreen()),
  );
  if (!context.mounted) return result == true;
  return result == true || context.read<AuthController>().isLoggedIn;
}
