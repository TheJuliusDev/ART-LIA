import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../providers/auth_provider.dart';
import '../services/supabase_service.dart';
import '../theme/artelia_theme.dart';
import '../widgets/artelia_brand_mark.dart';
import '../widgets/state_views.dart';

enum _AuthMode { signIn, signUp, resetPassword }

class AuthScreen extends ConsumerStatefulWidget {
  const AuthScreen({super.key});

  @override
  ConsumerState<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends ConsumerState<AuthScreen> {
  final _formKey = GlobalKey<FormState>();
  final _emailCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _displayNameCtrl = TextEditingController();
  final _usernameCtrl = TextEditingController();
  final _locationCtrl = TextEditingController();

  _AuthMode _mode = _AuthMode.signIn;
  String? _infoMessage;

  @override
  void dispose() {
    _emailCtrl.dispose();
    _passwordCtrl.dispose();
    _displayNameCtrl.dispose();
    _usernameCtrl.dispose();
    _locationCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _infoMessage = null);

    final auth = ref.read(authControllerProvider.notifier);
    if (_mode == _AuthMode.signIn) {
      final ok = await auth.signIn(_emailCtrl.text, _passwordCtrl.text);
      if (ok && mounted) {
        if (context.canPop()) {
          context.pop();
        } else {
          context.go('/discover');
        }
      }
    } else if (_mode == _AuthMode.signUp) {
      final res = await auth.signUp(
        email: _emailCtrl.text,
        password: _passwordCtrl.text,
        username: _usernameCtrl.text,
        displayName: _displayNameCtrl.text,
        location: _locationCtrl.text,
      );
      if (res != null && mounted) {
        if (res.requiresEmailVerification) {
          setState(() {
            _infoMessage =
                'Account created! Check your email inbox to confirm your address before signing in.';
            _mode = _AuthMode.signIn;
          });
        } else {
          if (context.canPop()) {
            context.pop();
          } else {
            context.go('/discover');
          }
        }
      }
    } else {
      final ok = await auth.resetPassword(_emailCtrl.text);
      if (ok && mounted) {
        setState(() {
          _infoMessage =
              'Password reset instructions sent to ${_emailCtrl.text.trim()}.';
          _mode = _AuthMode.signIn;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final authState = ref.watch(authControllerProvider);

    return Scaffold(
      appBar: AppBar(
        title: const ArteliaBrandMark(fontSize: 20),
        leading: context.canPop()
            ? IconButton(
                icon: const Icon(Icons.close_rounded),
                onPressed: () => context.pop(),
              )
            : null,
      ),
      body: !SupabaseService.isConfigured
          ? const SupabaseSetupNotice()
          : SafeArea(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(24),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        _mode == _AuthMode.signIn
                            ? 'Enter your studio.'
                            : _mode == _AuthMode.signUp
                                ? 'Join the creative ecosystem.'
                                : 'Reset your password.',
                        style: ArteliaTheme.editorialHeading(
                          context,
                          fontSize: 36,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        _mode == _AuthMode.resetPassword
                            ? 'Enter the email associated with your ARTÉLIA account.'
                            : 'Use the same ARTÉLIA account across web and mobile.',
                        style: TextStyle(
                          fontSize: 13,
                          color: scheme.onSurfaceVariant,
                        ),
                      ),
                      const SizedBox(height: 24),
                      if (_mode == _AuthMode.signUp) ...[
                        TextFormField(
                          controller: _displayNameCtrl,
                          textInputAction: TextInputAction.next,
                          decoration: const InputDecoration(
                            labelText: 'Full name or studio name',
                            hintText: 'e.g. Elena Vance',
                          ),
                          validator: (v) => (v == null || v.trim().length < 2)
                              ? 'Enter at least 2 characters'
                              : null,
                        ),
                        const SizedBox(height: 14),
                        TextFormField(
                          controller: _usernameCtrl,
                          textInputAction: TextInputAction.next,
                          decoration: const InputDecoration(
                            labelText: 'Username',
                            hintText: 'e.g. elena_vance',
                          ),
                          validator: (v) => (v == null || v.trim().length < 3)
                              ? 'Enter at least 3 characters'
                              : null,
                        ),
                        const SizedBox(height: 14),
                      ],
                      TextFormField(
                        controller: _emailCtrl,
                        keyboardType: TextInputType.emailAddress,
                        autocorrect: false,
                        textInputAction: _mode == _AuthMode.resetPassword
                            ? TextInputAction.done
                            : TextInputAction.next,
                        decoration: const InputDecoration(
                          labelText: 'Email',
                          hintText: 'you@studio.com',
                        ),
                        validator: (v) {
                          final value = (v ?? '').trim();
                          if (value.isEmpty || !value.contains('@')) {
                            return 'Enter a valid email address';
                          }
                          return null;
                        },
                      ),
                      if (_mode != _AuthMode.resetPassword) ...[
                        const SizedBox(height: 14),
                        TextFormField(
                          controller: _passwordCtrl,
                          obscureText: true,
                          textInputAction: _mode == _AuthMode.signUp
                              ? TextInputAction.next
                              : TextInputAction.done,
                          onFieldSubmitted: (_) {
                            if (_mode == _AuthMode.signIn) _submit();
                          },
                          decoration: const InputDecoration(
                            labelText: 'Password',
                            hintText: 'Minimum 8 characters',
                          ),
                          validator: (v) => (v == null || v.length < 8)
                              ? 'Password must be at least 8 characters'
                              : null,
                        ),
                      ],
                      if (_mode == _AuthMode.signUp) ...[
                        const SizedBox(height: 14),
                        TextFormField(
                          controller: _locationCtrl,
                          textInputAction: TextInputAction.done,
                          decoration: const InputDecoration(
                            labelText: 'Location (optional)',
                            hintText: 'e.g. London, Lagos, Tokyo',
                          ),
                        ),
                      ],
                      if (authState.errorMessage != null) ...[
                        const SizedBox(height: 14),
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: scheme.primary.withValues(alpha: 0.1),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(
                              color: scheme.primary.withValues(alpha: 0.4),
                            ),
                          ),
                          child: Text(
                            authState.errorMessage!,
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w500,
                              color: scheme.primary,
                            ),
                          ),
                        ),
                      ],
                      if (_infoMessage != null) ...[
                        const SizedBox(height: 14),
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: ArteliaColors.accent.withValues(alpha: 0.25),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: scheme.outline),
                          ),
                          child: Text(
                            _infoMessage!,
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                        ),
                      ],
                      const SizedBox(height: 22),
                      ElevatedButton(
                        onPressed: authState.isBusy ? null : _submit,
                        child: authState.isBusy
                            ? const SizedBox(
                                width: 20,
                                height: 20,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              )
                            : Text(
                                _mode == _AuthMode.signIn
                                    ? 'Sign in'
                                    : _mode == _AuthMode.signUp
                                        ? 'Create account'
                                        : 'Send reset link',
                              ),
                      ),
                      const SizedBox(height: 12),
                      if (_mode == _AuthMode.signIn)
                        TextButton(
                          onPressed: () => setState(() {
                            _mode = _AuthMode.resetPassword;
                            _infoMessage = null;
                          }),
                          child: Text(
                            'Forgot password?',
                            style: TextStyle(color: scheme.onSurfaceVariant),
                          ),
                        ),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Text(
                            _mode == _AuthMode.signIn
                                ? 'New to ARTÉLIA?'
                                : 'Already have an account?',
                            style: TextStyle(
                              fontSize: 13,
                              color: scheme.onSurfaceVariant,
                            ),
                          ),
                          TextButton(
                            onPressed: () => setState(() {
                              _mode = _mode == _AuthMode.signIn
                                  ? _AuthMode.signUp
                                  : _AuthMode.signIn;
                              _infoMessage = null;
                            }),
                            child: Text(
                              _mode == _AuthMode.signIn
                                  ? 'Create account'
                                  : 'Sign in',
                              style: TextStyle(
                                color: scheme.primary,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ),
    );
  }
}
