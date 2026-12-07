import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import '../core/result.dart';
import '../providers/auth_provider.dart';
import '../providers/feed_provider.dart';
import '../services/supabase_service.dart';
import '../theme/artelia_theme.dart';
import '../widgets/creatable_multi_select.dart';
import '../widgets/state_views.dart';

class CreateWorkScreen extends ConsumerStatefulWidget {
  const CreateWorkScreen({super.key});

  @override
  ConsumerState<CreateWorkScreen> createState() => _CreateWorkScreenState();
}

class _CreateWorkScreenState extends ConsumerState<CreateWorkScreen> {
  final _formKey = GlobalKey<FormState>();
  final _titleCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  final _notesCtrl = TextEditingController();
  final ImagePicker _picker = ImagePicker();

  Uint8List? _selectedBytes;
  String _selectedFileName = '';
  String _selectedMimeType = 'image/jpeg';
  String _mediumType = 'image';
  String _aspectRatio = '4:3';
  String _visibility = 'public';
  List<String> _categories = [];
  List<String> _tags = [];
  bool _ownershipDeclared = true;
  bool _previewMode = false;
  bool _publishing = false;
  double _uploadProgress = 0;
  String? _error;

  @override
  void dispose() {
    _titleCtrl.dispose();
    _descCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickImage(ImageSource source) async {
    try {
      final file = await _picker.pickImage(
        source: source,
        maxWidth: 2048,
        imageQuality: 88,
      );
      if (file == null) return;
      final bytes = await file.readAsBytes();
      final decoded = await decodeImageFromList(bytes);
      final ratio = decoded.width / decoded.height;
      String bestAspect = '4:3';
      if (ratio < 0.85) {
        bestAspect = '3:4';
      } else if ((ratio - 1.0).abs() < 0.14) {
        bestAspect = '1:1';
      } else if (ratio > 1.5) {
        bestAspect = '16:9';
      }

      if (!mounted) return;
      setState(() {
        _selectedBytes = bytes;
        _selectedFileName = file.name;
        _selectedMimeType = file.name.toLowerCase().endsWith('.png')
            ? 'image/png'
            : file.name.toLowerCase().endsWith('.webp')
                ? 'image/webp'
                : 'image/jpeg';
        _mediumType = 'image';
        _aspectRatio = bestAspect;
        _error = null;
      });
    } catch (err) {
      if (!mounted) return;
      setState(() => _error = friendlyErrorMessage(err));
    }
  }

  Future<void> _pickVideo() async {
    try {
      final file = await _picker.pickVideo(source: ImageSource.gallery);
      if (file == null) return;
      final bytes = await file.readAsBytes();
      if (!mounted) return;
      setState(() {
        _selectedBytes = bytes;
        _selectedFileName = file.name;
        _selectedMimeType = 'video/mp4';
        _mediumType = 'video';
        _aspectRatio = '16:9';
        _error = null;
      });
    } catch (err) {
      if (!mounted) return;
      setState(() => _error = friendlyErrorMessage(err));
    }
  }

  Future<void> _publish() async {
    final user = ref.read(authControllerProvider).user;
    if (user == null) {
      context.push('/auth');
      return;
    }
    if (!_formKey.currentState!.validate()) return;
    if (_selectedBytes == null) {
      setState(() => _error = 'Please choose an image or video to share.');
      return;
    }
    if (_categories.isEmpty) {
      setState(() => _error = 'Select or add at least one category.');
      return;
    }
    if (!_ownershipDeclared) {
      setState(
        () => _error = 'Please confirm you hold rights to share this work.',
      );
      return;
    }

    setState(() {
      _publishing = true;
      _uploadProgress = 0.05;
      _error = null;
    });

    try {
      final service = ref.read(artworkServiceProvider);
      final mediaUrl = await service.uploadMediaBytes(
        userId: user.id,
        bytes: _selectedBytes!,
        fileName: _selectedFileName,
        mimeType: _selectedMimeType,
        onProgress: (p) {
          if (mounted) setState(() => _uploadProgress = p);
        },
      );

      final created = await service.publishArtwork(
        artistId: user.id,
        title: _titleCtrl.text,
        description: _descCtrl.text,
        processNotes: _notesCtrl.text,
        categoryNames: _categories,
        tagNames: _tags,
        mediaUrl: mediaUrl,
        mimeType: _selectedMimeType,
        aspectRatio: _aspectRatio,
        mediumType: _mediumType,
        visibility: _visibility,
        fileName: _selectedFileName,
        fileSizeBytes: _selectedBytes!.length,
      );

      ref.read(discoverFeedProvider.notifier).prependArtwork(created);
      if (!mounted) return;
      setState(() {
        _publishing = false;
        _uploadProgress = 0;
        _previewMode = false;
        _selectedBytes = null;
        _titleCtrl.clear();
        _descCtrl.clear();
        _notesCtrl.clear();
        _categories = [];
        _tags = [];
      });
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Work published to ARTÉLIA.')),
      );
      context.go('/discover');
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _publishing = false;
        _uploadProgress = 0;
        _error = friendlyErrorMessage(err);
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authControllerProvider);
    final catalogsAsync = ref.watch(catalogsProvider);
    final scheme = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: AppBar(
        title: Text(
          'Share New Work',
          style: ArteliaTheme.editorialHeading(context, fontSize: 28),
        ),
        actions: [
          if (_selectedBytes != null)
            TextButton(
              onPressed: () => setState(() => _previewMode = !_previewMode),
              child: Text(
                _previewMode ? 'Edit' : 'Preview',
                style: TextStyle(
                  color: scheme.primary,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
        ],
      ),
      body: !SupabaseService.isConfigured
          ? const SupabaseSetupNotice()
          : !authState.isAuthenticated
              ? ArteliaEmptyState(
                  icon: Icons.add_photo_alternate_outlined,
                  title: 'Sign in to share your work',
                  subtitle:
                      'Publish across fashion, photography, illustration, film, music, design, and craft.',
                  actionLabel: 'Sign in or create account',
                  onAction: () => context.push('/auth'),
                )
              : _previewMode
                  ? _buildPreview(scheme)
                  : SingleChildScrollView(
                      padding: const EdgeInsets.fromLTRB(16, 8, 16, 36),
                      child: Form(
                        key: _formKey,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            // Media Picker Card
                            Container(
                              padding: const EdgeInsets.all(14),
                              decoration: BoxDecoration(
                                color: scheme.surface,
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(color: scheme.outline),
                              ),
                              child: Column(
                                children: [
                                  if (_selectedBytes != null &&
                                      _mediumType == 'image')
                                    ClipRRect(
                                      borderRadius: BorderRadius.circular(12),
                                      child: Image.memory(
                                        _selectedBytes!,
                                        height: 220,
                                        width: double.infinity,
                                        fit: BoxFit.cover,
                                      ),
                                    )
                                  else if (_selectedBytes != null)
                                    Padding(
                                      padding: const EdgeInsets.symmetric(
                                        vertical: 28,
                                      ),
                                      child: Column(
                                        children: [
                                          Icon(
                                            Icons.videocam_rounded,
                                            size: 40,
                                            color: scheme.primary,
                                          ),
                                          const SizedBox(height: 8),
                                          Text(
                                            _selectedFileName,
                                            style: const TextStyle(
                                              fontSize: 13,
                                              fontWeight: FontWeight.w600,
                                            ),
                                          ),
                                        ],
                                      ),
                                    )
                                  else
                                    Padding(
                                      padding: const EdgeInsets.symmetric(
                                        vertical: 22,
                                      ),
                                      child: Column(
                                        children: [
                                          Icon(
                                            Icons.add_photo_alternate_outlined,
                                            size: 36,
                                            color: scheme.primary,
                                          ),
                                          const SizedBox(height: 8),
                                          const Text(
                                            'Select image or video (max 10 MB)',
                                            style: TextStyle(
                                              fontSize: 13,
                                              fontWeight: FontWeight.w500,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  const SizedBox(height: 12),
                                  Wrap(
                                    spacing: 8,
                                    runSpacing: 8,
                                    children: [
                                      OutlinedButton.icon(
                                        onPressed: () =>
                                            _pickImage(ImageSource.gallery),
                                        icon: const Icon(
                                          Icons.photo_library_outlined,
                                          size: 16,
                                        ),
                                        label: const Text('Gallery'),
                                      ),
                                      OutlinedButton.icon(
                                        onPressed: () =>
                                            _pickImage(ImageSource.camera),
                                        icon: const Icon(
                                          Icons.photo_camera_outlined,
                                          size: 16,
                                        ),
                                        label: const Text('Camera'),
                                      ),
                                      OutlinedButton.icon(
                                        onPressed: _pickVideo,
                                        icon: const Icon(
                                          Icons.videocam_outlined,
                                          size: 16,
                                        ),
                                        label: const Text('Video'),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: 16),
                            TextFormField(
                              controller: _titleCtrl,
                              decoration: const InputDecoration(
                                labelText: 'Title *',
                                hintText: 'Give this piece a clear title',
                              ),
                              validator: (v) =>
                                  (v == null || v.trim().length < 2)
                                      ? 'Title must be at least 2 characters'
                                      : null,
                            ),
                            const SizedBox(height: 14),
                            catalogsAsync.when(
                              data: (cat) => Column(
                                children: [
                                  CreatableMultiSelect(
                                    label: 'Categories *',
                                    placeholder:
                                        'Select or add custom categories...',
                                    helperText:
                                        'Choose all creative fields that fit this work.',
                                    options: cat?.categories ?? const [],
                                    selected: _categories,
                                    onChanged: (next) =>
                                        setState(() => _categories = next),
                                    maxItems: 8,
                                  ),
                                  const SizedBox(height: 16),
                                  CreatableMultiSelect(
                                    label: 'Tags',
                                    placeholder: 'Add or create custom tags...',
                                    options: cat?.tags ?? const [],
                                    selected: _tags,
                                    onChanged: (next) =>
                                        setState(() => _tags = next),
                                    maxItems: 12,
                                  ),
                                ],
                              ),
                              loading: () => const LinearProgressIndicator(),
                              error: (_, __) => const SizedBox.shrink(),
                            ),
                            const SizedBox(height: 16),
                            TextFormField(
                              controller: _descCtrl,
                              maxLines: 3,
                              decoration: const InputDecoration(
                                labelText: 'Description (optional)',
                                hintText:
                                    'Share context, inspiration, or story behind this work...',
                              ),
                            ),
                            const SizedBox(height: 14),
                            TextFormField(
                              controller: _notesCtrl,
                              maxLines: 2,
                              decoration: const InputDecoration(
                                labelText: 'Process notes (optional)',
                                hintText:
                                    'Behind-the-scenes process or collaborators...',
                              ),
                            ),
                            const SizedBox(height: 14),
                            DropdownButtonFormField<String>(
                              initialValue: _visibility,
                              decoration: const InputDecoration(
                                labelText: 'Visibility',
                              ),
                              items: const [
                                DropdownMenuItem(
                                  value: 'public',
                                  child: Text('Public — Discover & profile'),
                                ),
                                DropdownMenuItem(
                                  value: 'unlisted',
                                  child: Text('Unlisted — Direct link only'),
                                ),
                                DropdownMenuItem(
                                  value: 'private',
                                  child: Text('Private — Only you'),
                                ),
                              ],
                              onChanged: (val) => setState(
                                () => _visibility = val ?? 'public',
                              ),
                            ),
                            const SizedBox(height: 10),
                            CheckboxListTile(
                              contentPadding: EdgeInsets.zero,
                              value: _ownershipDeclared,
                              activeColor: scheme.primary,
                              onChanged: (v) => setState(
                                () => _ownershipDeclared = v ?? false,
                              ),
                              title: const Text(
                                'I created this work or hold full rights to share it.',
                                style: TextStyle(fontSize: 12),
                              ),
                            ),
                            if (_error != null) ...[
                              const SizedBox(height: 8),
                              Text(
                                _error!,
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: scheme.primary,
                                ),
                              ),
                            ],
                            if (_publishing) ...[
                              const SizedBox(height: 12),
                              LinearProgressIndicator(
                                value: _uploadProgress > 0
                                    ? _uploadProgress
                                    : null,
                                color: scheme.primary,
                              ),
                              const SizedBox(height: 6),
                              Text(
                                'Uploading to ARTÉLIA storage...',
                                style: TextStyle(
                                  fontSize: 12,
                                  color: scheme.onSurfaceVariant,
                                ),
                              ),
                            ],
                            const SizedBox(height: 18),
                            Row(
                              children: [
                                Expanded(
                                  child: OutlinedButton(
                                    onPressed: _publishing
                                        ? null
                                        : () =>
                                            setState(() => _previewMode = true),
                                    child: const Text('Preview'),
                                  ),
                                ),
                                const SizedBox(width: 12),
                                Expanded(
                                  flex: 2,
                                  child: ElevatedButton(
                                    onPressed: _publishing ? null : _publish,
                                    child: Text(
                                      _publishing ? 'Publishing...' : 'Publish',
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ),
    );
  }

  Widget _buildPreview(ColorScheme scheme) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (_selectedBytes != null && _mediumType == 'image')
          ClipRRect(
            borderRadius: BorderRadius.circular(16),
            child: Image.memory(
              _selectedBytes!,
              fit: BoxFit.cover,
            ),
          ),
        const SizedBox(height: 16),
        Text(
          _categories.isEmpty ? 'Uncategorized' : _categories.join(' · '),
          style: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: scheme.primary,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          _titleCtrl.text.trim().isEmpty
              ? 'Untitled Work'
              : _titleCtrl.text.trim(),
          style: ArteliaTheme.editorialHeading(context, fontSize: 32),
        ),
        if (_descCtrl.text.trim().isNotEmpty) ...[
          const SizedBox(height: 10),
          Text(
            _descCtrl.text.trim(),
            style: const TextStyle(fontSize: 14, height: 1.5),
          ),
        ],
        if (_tags.isNotEmpty) ...[
          const SizedBox(height: 14),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: _tags
                .map(
                  (t) => Chip(
                    label: Text('#$t', style: const TextStyle(fontSize: 11)),
                  ),
                )
                .toList(),
          ),
        ],
        const SizedBox(height: 24),
        ElevatedButton(
          onPressed: _publishing ? null : _publish,
          child: Text(_publishing ? 'Publishing...' : 'Confirm & Publish'),
        ),
      ],
    );
  }
}
