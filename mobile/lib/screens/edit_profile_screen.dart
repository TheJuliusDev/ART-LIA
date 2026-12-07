import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import '../core/constants.dart';
import '../core/result.dart';
import '../models/catalog_option.dart';
import '../providers/auth_provider.dart';
import '../providers/profile_provider.dart';
import '../theme/artelia_theme.dart';
import '../widgets/creatable_multi_select.dart';

class EditProfileScreen extends ConsumerStatefulWidget {
  const EditProfileScreen({super.key});

  @override
  ConsumerState<EditProfileScreen> createState() => _EditProfileScreenState();
}

class _EditProfileScreenState extends ConsumerState<EditProfileScreen> {
  final _formKey = GlobalKey<FormState>();
  final _picker = ImagePicker();

  late final TextEditingController _displayNameCtrl;
  late final TextEditingController _usernameCtrl;
  late final TextEditingController _locationCtrl;
  late final TextEditingController _websiteCtrl;
  late final TextEditingController _bioCtrl;
  late final TextEditingController _notesCtrl;

  String _avatarUrl = '';
  String _coverUrl = '';
  String _availability = 'open_to_commissions';
  bool _isEmerging = false;
  List<String> _disciplines = [];
  List<String> _skills = [];
  List<String> _materials = [];
  List<String> _tools = [];
  List<SocialLink> _socialLinks = [];
  List<Achievement> _achievements = [];

  bool _saving = false;
  bool _uploadingMedia = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final p = ref.read(authControllerProvider).profile;
    _displayNameCtrl = TextEditingController(text: p?.displayName ?? '');
    _usernameCtrl = TextEditingController(text: p?.username ?? '');
    _locationCtrl = TextEditingController(text: p?.location ?? '');
    _websiteCtrl = TextEditingController(text: p?.websiteUrl ?? '');
    _bioCtrl = TextEditingController(text: p?.bio ?? '');
    _notesCtrl = TextEditingController(text: p?.creativeNotes ?? '');
    _avatarUrl = p?.avatarUrl ?? '';
    _coverUrl = p?.coverUrl ?? '';
    _availability = p?.availabilityStatus ?? 'open_to_commissions';
    _isEmerging = p?.isEmerging ?? false;
    _disciplines = List<String>.from(p?.displayDisciplines ?? const []);
    _skills = List<String>.from(p?.displaySkills ?? const []);
    _materials = List<String>.from(p?.displayMaterials ?? const []);
    _tools = List<String>.from(p?.displayTools ?? const []);
    _socialLinks = List<SocialLink>.from(p?.socialLinks ?? const []);
    _achievements = List<Achievement>.from(p?.achievements ?? const []);
  }

  @override
  void dispose() {
    _displayNameCtrl.dispose();
    _usernameCtrl.dispose();
    _locationCtrl.dispose();
    _websiteCtrl.dispose();
    _bioCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickAndUploadImage({required bool isAvatar}) async {
    final user = ref.read(authControllerProvider).user;
    if (user == null) return;
    final picked = await _picker.pickImage(
      source: ImageSource.gallery,
      maxWidth: isAvatar ? 800 : 1800,
      imageQuality: 85,
    );
    if (picked == null) return;
    setState(() => _uploadingMedia = true);
    try {
      final bytes = await picked.readAsBytes();
      final url = await ref.read(artworkServiceProvider).uploadMediaBytes(
            userId: user.id,
            bytes: bytes,
            fileName: picked.name,
            mimeType: picked.name.toLowerCase().endsWith('.png')
                ? 'image/png'
                : 'image/jpeg',
            folder: isAvatar ? 'avatars' : 'covers',
          );
      if (!mounted) return;
      setState(() {
        if (isAvatar) {
          _avatarUrl = url;
        } else {
          _coverUrl = url;
        }
      });
    } catch (err) {
      if (!mounted) return;
      setState(() => _error = friendlyErrorMessage(err));
    } finally {
      if (mounted) setState(() => _uploadingMedia = false);
    }
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    final user = ref.read(authControllerProvider).user;
    if (user == null) return;

    setState(() {
      _saving = true;
      _error = null;
    });

    try {
      final updated = await ref.read(profileServiceProvider).updateProfile(
            profileId: user.id,
            displayName: _displayNameCtrl.text,
            username: _usernameCtrl.text,
            bio: _bioCtrl.text,
            location: _locationCtrl.text,
            websiteUrl: _websiteCtrl.text,
            avatarUrl: _avatarUrl,
            coverUrl: _coverUrl,
            availabilityStatus: _availability,
            isEmerging: _isEmerging,
            socialLinks: _socialLinks,
            creativeNotes: _notesCtrl.text,
            disciplines: _disciplines,
            skills: _skills,
            materials: _materials,
            tools: _tools,
          );
      ref.read(authControllerProvider.notifier).setLocalProfile(updated);
      ref.invalidate(profileBundleProvider(user.id));
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Profile updated.')),
      );
      context.pop();
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _error = friendlyErrorMessage(err);
      });
    }
  }

  Future<void> _showAddSocialLinkDialog() async {
    final platformCtrl = TextEditingController();
    final urlCtrl = TextEditingController();
    final link = await showDialog<SocialLink>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Add social or portfolio link'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: platformCtrl,
              decoration: const InputDecoration(
                labelText: 'Platform (e.g. Instagram, Behance)',
              ),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: urlCtrl,
              decoration: const InputDecoration(
                labelText: 'URL (https://...)',
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () {
              final safeUrl = sanitizeHttpUrl(urlCtrl.text);
              final plat = platformCtrl.text.trim();
              if (plat.isEmpty || safeUrl.isEmpty) return;
              Navigator.pop(
                ctx,
                SocialLink(
                  id: '${DateTime.now().microsecondsSinceEpoch}',
                  platform: plat,
                  url: safeUrl,
                ),
              );
            },
            child: const Text('Add'),
          ),
        ],
      ),
    );
    platformCtrl.dispose();
    urlCtrl.dispose();
    if (link != null && mounted) {
      setState(() => _socialLinks = [..._socialLinks, link]);
    }
  }

  Future<void> _showAddAchievementSheet() async {
    final user = ref.read(authControllerProvider).user;
    if (user == null) return;
    final titleCtrl = TextEditingController();
    final orgCtrl = TextEditingController();
    final dateCtrl = TextEditingController(text: '${DateTime.now().year}');
    final descCtrl = TextEditingController();
    final evidenceCtrl = TextEditingController();
    String achType = 'exhibition';

    final created = await showModalBottomSheet<Achievement>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => Padding(
          padding: EdgeInsets.fromLTRB(
            16,
            16,
            16,
            MediaQuery.of(ctx).viewInsets.bottom + 24,
          ),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  'Add Award or Milestone',
                  style: ArteliaTheme.editorialHeading(ctx, fontSize: 26),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: titleCtrl,
                  decoration: const InputDecoration(labelText: 'Title *'),
                ),
                const SizedBox(height: 10),
                DropdownButtonFormField<String>(
                  initialValue: achType,
                  decoration: const InputDecoration(labelText: 'Type'),
                  items: ArteliaConstants.achievementTypes
                      .map(
                        (t) => DropdownMenuItem(
                          value: t,
                          child: Text(t[0].toUpperCase() + t.substring(1)),
                        ),
                      )
                      .toList(),
                  onChanged: (v) =>
                      setSheetState(() => achType = v ?? 'exhibition'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: orgCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Issuing organisation / gallery',
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: dateCtrl,
                  decoration: const InputDecoration(labelText: 'Year or date'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: descCtrl,
                  maxLines: 2,
                  decoration: const InputDecoration(labelText: 'Description'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: evidenceCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Evidence URL (optional)',
                  ),
                ),
                const SizedBox(height: 16),
                ElevatedButton(
                  onPressed: () async {
                    if (titleCtrl.text.trim().isEmpty) return;
                    final saved = await ref
                        .read(profileServiceProvider)
                        .upsertAchievement(
                          Achievement(
                            id: '',
                            profileId: user.id,
                            title: titleCtrl.text.trim(),
                            achievementType: achType,
                            institution: orgCtrl.text.trim(),
                            year: int.tryParse(dateCtrl.text.trim()) ??
                                DateTime.now().year,
                            yearOrDate: dateCtrl.text.trim(),
                            description: descCtrl.text.trim(),
                            evidenceUrl: sanitizeHttpUrl(evidenceCtrl.text),
                          ),
                        );
                    if (ctx.mounted) Navigator.pop(ctx, saved);
                  },
                  child: const Text('Save Achievement'),
                ),
              ],
            ),
          ),
        ),
      ),
    );

    titleCtrl.dispose();
    orgCtrl.dispose();
    dateCtrl.dispose();
    descCtrl.dispose();
    evidenceCtrl.dispose();

    if (created != null && mounted) {
      setState(() => _achievements = [created, ..._achievements]);
      ref.invalidate(profileBundleProvider(user.id));
    }
  }

  @override
  Widget build(BuildContext context) {
    final catalogs = ref.watch(catalogsProvider).valueOrNull;
    final scheme = Theme.of(context).colorScheme;
    final user = ref.watch(authControllerProvider).user;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Edit Studio Profile'),
        actions: [
          TextButton(
            onPressed: (_saving || _uploadingMedia) ? null : _save,
            child: Text(
              _saving ? 'Saving...' : 'Save',
              style: TextStyle(
                fontWeight: FontWeight.w700,
                color: scheme.primary,
              ),
            ),
          ),
        ],
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 40),
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Avatar & Cover pickers
              Row(
                children: [
                  CircleAvatar(
                    radius: 32,
                    backgroundColor: scheme.surfaceContainerHighest,
                    backgroundImage: sanitizeHttpUrl(_avatarUrl).isNotEmpty
                        ? CachedNetworkImageProvider(
                            sanitizeHttpUrl(_avatarUrl),
                          )
                        : null,
                    child: sanitizeHttpUrl(_avatarUrl).isEmpty
                        ? const Icon(Icons.person_outline_rounded)
                        : null,
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: [
                        OutlinedButton(
                          onPressed: _uploadingMedia
                              ? null
                              : () => _pickAndUploadImage(isAvatar: true),
                          child: const Text('Change Avatar'),
                        ),
                        OutlinedButton(
                          onPressed: _uploadingMedia
                              ? null
                              : () => _pickAndUploadImage(isAvatar: false),
                          child: const Text('Change Cover'),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              if (_uploadingMedia) ...[
                const SizedBox(height: 8),
                const LinearProgressIndicator(),
              ],
              const SizedBox(height: 16),
              TextFormField(
                controller: _displayNameCtrl,
                decoration: const InputDecoration(labelText: 'Full / Studio Name *'),
                validator: (v) => (v == null || v.trim().length < 2)
                    ? 'Enter at least 2 characters'
                    : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _usernameCtrl,
                decoration: const InputDecoration(labelText: 'Username *'),
                validator: (v) => (v == null || v.trim().length < 3)
                    ? 'Enter at least 3 characters'
                    : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _locationCtrl,
                decoration: const InputDecoration(labelText: 'Location (optional)'),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _websiteCtrl,
                decoration: const InputDecoration(labelText: 'Website URL (optional)'),
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: ArteliaConstants.availabilityLabels.containsKey(_availability)
                    ? _availability
                    : 'open_to_commissions',
                decoration: const InputDecoration(labelText: 'Availability'),
                items: ArteliaConstants.availabilityLabels.entries
                    .map(
                      (e) => DropdownMenuItem(
                        value: e.key,
                        child: Text(e.value),
                      ),
                    )
                    .toList(),
                onChanged: (v) => setState(
                  () => _availability = v ?? 'open_to_commissions',
                ),
              ),
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                title: const Text(
                  'Highlight as Emerging Talent',
                  style: TextStyle(fontSize: 13),
                ),
                value: _isEmerging,
                onChanged: (v) => setState(() => _isEmerging = v),
              ),
              const SizedBox(height: 8),
              TextFormField(
                controller: _bioCtrl,
                maxLines: 3,
                decoration: const InputDecoration(labelText: 'Bio'),
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _notesCtrl,
                maxLines: 2,
                decoration: const InputDecoration(
                  labelText: 'Practice & Studio Notes (optional)',
                ),
              ),
              const SizedBox(height: 18),
              CreatableMultiSelect(
                label: 'Disciplines',
                placeholder: 'Select or add disciplines...',
                options: catalogs?.disciplines ?? const [],
                selected: _disciplines,
                onChanged: (next) => setState(() => _disciplines = next),
              ),
              const SizedBox(height: 16),
              CreatableMultiSelect(
                label: 'Skills',
                placeholder: 'Select or add skills...',
                options: catalogs?.skills ?? const [],
                selected: _skills,
                onChanged: (next) => setState(() => _skills = next),
              ),
              const SizedBox(height: 16),
              CreatableMultiSelect(
                label: 'Materials',
                placeholder: 'Select or add materials...',
                options: catalogs?.materials ?? const [],
                selected: _materials,
                onChanged: (next) => setState(() => _materials = next),
              ),
              const SizedBox(height: 16),
              CreatableMultiSelect(
                label: 'Tools & Software',
                placeholder: 'Select or add tools...',
                options: catalogs?.tools ?? const [],
                selected: _tools,
                onChanged: (next) => setState(() => _tools = next),
              ),
              const SizedBox(height: 18),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    'Social Links',
                    style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                  ),
                  TextButton.icon(
                    onPressed: _showAddSocialLinkDialog,
                    icon: const Icon(Icons.add_rounded, size: 16),
                    label: const Text('Add link'),
                  ),
                ],
              ),
              if (_socialLinks.isNotEmpty)
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: _socialLinks
                      .map(
                        (s) => InputChip(
                          label: Text(s.platform, style: const TextStyle(fontSize: 12)),
                          onDeleted: () => setState(
                            () => _socialLinks =
                                _socialLinks.where((x) => x.id != s.id).toList(),
                          ),
                        ),
                      )
                      .toList(),
                ),
              const SizedBox(height: 18),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    'Awards & Recognition',
                    style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                  ),
                  TextButton.icon(
                    onPressed: _showAddAchievementSheet,
                    icon: const Icon(Icons.add_rounded, size: 16),
                    label: const Text('Add'),
                  ),
                ],
              ),
              ..._achievements.map(
                (ach) => ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(ach.title, style: const TextStyle(fontSize: 13.5)),
                  subtitle: Text(
                    '${ach.achievementType} · ${ach.yearOrDate}',
                    style: const TextStyle(fontSize: 12),
                  ),
                  trailing: IconButton(
                    icon: const Icon(Icons.delete_outline_rounded, size: 18),
                    onPressed: user == null
                        ? null
                        : () async {
                            await ref
                                .read(profileServiceProvider)
                                .deleteAchievement(user.id, ach.id);
                            setState(
                              () => _achievements = _achievements
                                  .where((a) => a.id != ach.id)
                                  .toList(),
                            );
                            ref.invalidate(profileBundleProvider(user.id));
                          },
                  ),
                ),
              ),
              if (_error != null) ...[
                const SizedBox(height: 12),
                Text(
                  _error!,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: scheme.primary,
                  ),
                ),
              ],
              const SizedBox(height: 20),
              ElevatedButton(
                onPressed: (_saving || _uploadingMedia) ? null : _save,
                child: Text(_saving ? 'Saving changes...' : 'Save Profile'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
