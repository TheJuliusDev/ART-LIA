import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'config/app_config.dart';
import 'navigation/app_router.dart';
import 'providers/theme_provider.dart';
import 'services/supabase_service.dart';
import 'theme/artelia_theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final config = AppConfig.fromEnvironment();
  await SupabaseService.initialize(config);

  runApp(
    const ProviderScope(
      child: ArteliaApp(),
    ),
  );
}

class ArteliaApp extends ConsumerWidget {
  const ArteliaApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final router = ref.watch(routerProvider);
    final themeMode = ref.watch(themeModeProvider);

    return MaterialApp.router(
      title: 'ARTÉLIA',
      debugShowCheckedModeBanner: false,
      theme: ArteliaTheme.light(),
      darkTheme: ArteliaTheme.dark(),
      themeMode: themeMode,
      routerConfig: router,
    );
  }
}
