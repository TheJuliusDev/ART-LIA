import 'package:flutter/material.dart';
import '../core/constants.dart';
import '../models/catalog_option.dart';

class CreatableMultiSelect extends StatefulWidget {
  const CreatableMultiSelect({
    super.key,
    required this.label,
    required this.placeholder,
    required this.options,
    required this.selected,
    required this.onChanged,
    this.helperText,
    this.maxItems = 12,
  });

  final String label;
  final String placeholder;
  final List<CatalogOption> options;
  final List<String> selected;
  final ValueChanged<List<String>> onChanged;
  final String? helperText;
  final int maxItems;

  @override
  State<CreatableMultiSelect> createState() => _CreatableMultiSelectState();
}

class _CreatableMultiSelectState extends State<CreatableMultiSelect> {
  final TextEditingController _controller = TextEditingController();
  bool _showSuggestions = false;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _addValue(String raw) {
    final normalized = ArteliaConstants.normalizeLabel(raw);
    if (normalized.isEmpty) return;
    if (widget.selected.length >= widget.maxItems) return;

    final exists = widget.selected.any(
      (item) =>
          item.toLowerCase() == normalized.toLowerCase() ||
          ArteliaConstants.slugify(item) == ArteliaConstants.slugify(normalized),
    );
    if (!exists) {
      widget.onChanged([...widget.selected, normalized]);
    }
    _controller.clear();
    setState(() {});
  }

  void _removeValue(String value) {
    widget.onChanged(widget.selected.where((item) => item != value).toList());
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final query = _controller.text.trim().toLowerCase();

    final available = widget.options.where((opt) {
      final alreadySelected = widget.selected.any(
        (s) =>
            s.toLowerCase() == opt.name.toLowerCase() ||
            ArteliaConstants.slugify(s) == opt.slug,
      );
      if (alreadySelected) return false;
      if (query.isEmpty) return true;
      return opt.name.toLowerCase().contains(query) ||
          opt.slug.toLowerCase().contains(query);
    }).take(8).toList();

    final canAddCustom = query.isNotEmpty &&
        !widget.selected.any(
          (s) => s.toLowerCase() == query,
        ) &&
        !widget.options.any((o) => o.name.toLowerCase() == query);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(
              widget.label,
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
            ),
            Text(
              '${widget.selected.length}/${widget.maxItems}',
              style: TextStyle(fontSize: 11, color: scheme.onSurfaceVariant),
            ),
          ],
        ),
        if (widget.helperText != null) ...[
          const SizedBox(height: 3),
          Text(
            widget.helperText!,
            style: TextStyle(fontSize: 11, color: scheme.onSurfaceVariant),
          ),
        ],
        const SizedBox(height: 8),
        if (widget.selected.isNotEmpty) ...[
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: widget.selected.map((item) {
              return InputChip(
                label: Text(item, style: const TextStyle(fontSize: 12)),
                deleteIcon: const Icon(Icons.close_rounded, size: 15),
                onDeleted: () => _removeValue(item),
                visualDensity: VisualDensity.compact,
                backgroundColor: scheme.surface,
                side: BorderSide(color: scheme.primary.withValues(alpha: 0.4)),
              );
            }).toList(),
          ),
          const SizedBox(height: 8),
        ],
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _controller,
                onTap: () => setState(() => _showSuggestions = true),
                onChanged: (_) => setState(() => _showSuggestions = true),
                onSubmitted: _addValue,
                textInputAction: TextInputAction.done,
                decoration: InputDecoration(
                  hintText: widget.placeholder,
                  isDense: true,
                ),
              ),
            ),
            const SizedBox(width: 8),
            SizedBox(
              height: 46,
              child: OutlinedButton.icon(
                onPressed: () => _addValue(_controller.text),
                icon: const Icon(Icons.add_rounded, size: 16),
                label: const Text('Add'),
              ),
            ),
          ],
        ),
        if (_showSuggestions && (available.isNotEmpty || canAddCustom)) ...[
          const SizedBox(height: 6),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(8),
            decoration: BoxDecoration(
              color: scheme.surface,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: scheme.outline),
            ),
            child: Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                if (canAddCustom)
                  ActionChip(
                    avatar: Icon(Icons.add_rounded, size: 14, color: scheme.primary),
                    label: Text(
                      'Add "${ArteliaConstants.normalizeLabel(_controller.text)}"',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                        color: scheme.primary,
                      ),
                    ),
                    onPressed: () => _addValue(_controller.text),
                  ),
                ...available.map(
                  (opt) => ActionChip(
                    label: Text(opt.name, style: const TextStyle(fontSize: 11)),
                    onPressed: () => _addValue(opt.name),
                  ),
                ),
              ],
            ),
          ),
        ],
      ],
    );
  }
}
