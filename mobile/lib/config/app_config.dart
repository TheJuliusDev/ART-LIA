class AppConfig {
  const AppConfig({
    required this.environment,
    required this.supabaseUrl,
    required this.supabaseAnonKey,
    required this.storageBucket,
  });

  final String environment;
  final String supabaseUrl;
  final String supabaseAnonKey;
  final String storageBucket;

  static const String _rawEnv = String.fromEnvironment(
    'APP_ENV',
    defaultValue: 'development',
  );
  static const String _rawSupabaseUrl = String.fromEnvironment(
    'SUPABASE_URL',
    defaultValue: '',
  );
  static const String _rawSupabaseAnonKey = String.fromEnvironment(
    'SUPABASE_ANON_KEY',
    defaultValue: '',
  );
  static const String _rawStorageBucket = String.fromEnvironment(
    'SUPABASE_STORAGE_BUCKET',
    defaultValue: 'artelia-media',
  );

  factory AppConfig.fromEnvironment() {
    return AppConfig(
      environment: _rawEnv.trim().isEmpty ? 'development' : _rawEnv.trim(),
      supabaseUrl: _rawSupabaseUrl.trim(),
      supabaseAnonKey: _rawSupabaseAnonKey.trim(),
      storageBucket: _rawStorageBucket.trim().isEmpty
          ? 'artelia-media'
          : _rawStorageBucket.trim(),
    );
  }

  bool get isProduction => environment.toLowerCase() == 'production';

  bool get isSupabaseConfigured {
    final uri = Uri.tryParse(supabaseUrl);
    return uri != null &&
        (uri.scheme == 'https' || (!isProduction && uri.scheme == 'http')) &&
        uri.host.isNotEmpty &&
        supabaseAnonKey.isNotEmpty;
  }
}
