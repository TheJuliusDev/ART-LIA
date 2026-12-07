String sanitizeHttpUrl(String? raw) {
  if (raw == null) return '';
  final trimmed = raw.trim();
  if (trimmed.isEmpty) return '';
  final uri = Uri.tryParse(trimmed);
  if (uri == null) return '';
  if ((uri.scheme == 'http' || uri.scheme == 'https') && uri.host.isNotEmpty) {
    return uri.toString();
  }
  return '';
}

String friendlyErrorMessage(Object error) {
  final raw = error.toString();
  final lower = raw.toLowerCase();
  if (lower.contains('socketexception') ||
      lower.contains('failed host lookup') ||
      lower.contains('network')) {
    return 'Network connection unavailable. Check your internet and try again.';
  }
  if (lower.contains('invalid login credentials')) {
    return 'Incorrect email or password.';
  }
  if (lower.contains('email not confirmed')) {
    return 'Please verify your email address before signing in.';
  }
  if (lower.contains('user already registered')) {
    return 'An account with this email already exists.';
  }
  if (lower.contains('row-level security') || lower.contains('42501')) {
    return 'You do not have permission to perform this action.';
  }
  if (raw.startsWith('Exception: ')) {
    return raw.substring('Exception: '.length);
  }
  return raw;
}
