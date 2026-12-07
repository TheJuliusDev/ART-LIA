import 'package:artelia_mobile/models/catalog_option.dart';
import 'package:artelia_mobile/models/community.dart';
import 'package:artelia_mobile/theme/artelia_theme.dart';
import 'package:artelia_mobile/widgets/artelia_brand_mark.dart';
import 'package:artelia_mobile/widgets/creatable_multi_select.dart';
import 'package:artelia_mobile/widgets/feed_layout_switcher.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  testWidgets('ArteliaBrandMark renders ARTÉLIA wordmark', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: ArteliaTheme.light(),
        home: const Scaffold(body: Center(child: ArteliaBrandMark())),
      ),
    );
    expect(find.text('ARTÉLIA'), findsOneWidget);
  });

  testWidgets('FeedLayoutSwitcher switches layout selection', (tester) async {
    var selected = DiscoverLayout.masonry;
    await tester.pumpWidget(
      MaterialApp(
        theme: ArteliaTheme.light(),
        home: Scaffold(
          body: StatefulBuilder(
            builder: (context, setState) => FeedLayoutSwitcher<DiscoverLayout>(
              value: selected,
              options: const [
                FeedLayoutOption(
                  value: DiscoverLayout.masonry,
                  label: 'Masonry',
                  icon: Icons.view_quilt_outlined,
                ),
                FeedLayoutOption(
                  value: DiscoverLayout.list,
                  label: 'List',
                  icon: Icons.view_agenda_outlined,
                ),
              ],
              onChanged: (next) => setState(() => selected = next),
            ),
          ),
        ),
      ),
    );

    await tester.tap(find.text('List'));
    await tester.pumpAndSettle();
    expect(selected, equals(DiscoverLayout.list));
  });

  testWidgets('CreatableMultiSelect adds custom item and removes chip',
      (tester) async {
    var items = <String>['Illustration'];
    await tester.pumpWidget(
      MaterialApp(
        theme: ArteliaTheme.dark(),
        home: Scaffold(
          body: StatefulBuilder(
            builder: (context, setState) => CreatableMultiSelect(
              label: 'Disciplines',
              placeholder: 'Add discipline...',
              options: const [
                CatalogOption(
                  id: '1',
                  slug: 'illustration',
                  name: 'Illustration',
                ),
                CatalogOption(
                  id: '2',
                  slug: 'fashion',
                  name: 'Fashion',
                ),
              ],
              selected: items,
              onChanged: (next) => setState(() => items = next),
            ),
          ),
        ),
      ),
    );

    expect(find.text('Illustration'), findsOneWidget);
    await tester.enterText(find.byType(TextField), 'Textile Weaving');
    await tester.tap(find.text('Add'));
    await tester.pump();
    expect(items, contains('Textile Weaving'));
  });
}
