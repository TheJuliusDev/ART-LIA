import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../providers/messaging_provider.dart';
import '../screens/artwork_detail_screen.dart';
import '../screens/auth_screen.dart';
import '../screens/chat_screen.dart';
import '../screens/community_post_detail_screen.dart';
import '../screens/community_screen.dart';
import '../screens/create_work_screen.dart';
import '../screens/discover_screen.dart';
import '../screens/edit_profile_screen.dart';
import '../screens/explore_screen.dart';
import '../screens/messages_screen.dart';
import '../screens/notifications_screen.dart';
import '../screens/profile_screen.dart';

final _rootNavigatorKey = GlobalKey<NavigatorState>(debugLabel: 'root');

final routerProvider = Provider<GoRouter>((ref) {
  return GoRouter(
    navigatorKey: _rootNavigatorKey,
    initialLocation: '/discover',
    routes: [
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) {
          return _ArteliaMainShell(navigationShell: navigationShell);
        },
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/discover',
                builder: (_, __) => const DiscoverScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/explore',
                builder: (_, __) => const ExploreScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/create',
                builder: (_, __) => const CreateWorkScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/messages',
                builder: (_, __) => const MessagesScreen(),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/profile',
                builder: (_, __) => const ProfileScreen(),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: '/auth',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (_, __) => const AuthScreen(),
      ),
      GoRoute(
        path: '/artwork/:id',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (_, state) =>
            ArtworkDetailScreen(artworkId: state.pathParameters['id'] ?? ''),
      ),
      GoRoute(
        path: '/creator/:id',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (_, state) =>
            ProfileScreen(profileId: state.pathParameters['id'] ?? ''),
      ),
      GoRoute(
        path: '/community',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (_, __) => const CommunityScreen(),
      ),
      GoRoute(
        path: '/community/:id',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (_, state) => CommunityPostDetailScreen(
          postId: state.pathParameters['id'] ?? '',
        ),
      ),
      GoRoute(
        path: '/chat/:id',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (_, state) =>
            ChatScreen(conversationId: state.pathParameters['id'] ?? ''),
      ),
      GoRoute(
        path: '/notifications',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (_, __) => const NotificationsScreen(),
      ),
      GoRoute(
        path: '/edit-profile',
        parentNavigatorKey: _rootNavigatorKey,
        builder: (_, __) => const EditProfileScreen(),
      ),
    ],
  );
});

class _ArteliaMainShell extends ConsumerWidget {
  const _ArteliaMainShell({required this.navigationShell});

  final StatefulNavigationShell navigationShell;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final unreadMessages = ref.watch(unreadMessagesCountProvider);
    final scheme = Theme.of(context).colorScheme;

    return Scaffold(
      body: navigationShell,
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          border: Border(top: BorderSide(color: scheme.outline)),
        ),
        child: NavigationBar(
          selectedIndex: navigationShell.currentIndex,
          onDestinationSelected: (index) {
            navigationShell.goBranch(
              index,
              initialLocation: index == navigationShell.currentIndex,
            );
          },
          destinations: [
            const NavigationDestination(
              icon: Icon(Icons.auto_awesome_mosaic_outlined),
              selectedIcon: Icon(Icons.auto_awesome_mosaic_rounded),
              label: 'Discover',
            ),
            const NavigationDestination(
              icon: Icon(Icons.search_rounded),
              selectedIcon: Icon(Icons.search_rounded),
              label: 'Explore',
            ),
            const NavigationDestination(
              icon: Icon(Icons.add_box_outlined),
              selectedIcon: Icon(Icons.add_box_rounded),
              label: 'Create',
            ),
            NavigationDestination(
              icon: Badge(
                isLabelVisible: unreadMessages > 0,
                backgroundColor: scheme.primary,
                label: Text('$unreadMessages'),
                child: const Icon(Icons.chat_bubble_outline_rounded),
              ),
              selectedIcon: Badge(
                isLabelVisible: unreadMessages > 0,
                backgroundColor: scheme.primary,
                label: Text('$unreadMessages'),
                child: const Icon(Icons.chat_bubble_rounded),
              ),
              label: 'Messages',
            ),
            const NavigationDestination(
              icon: Icon(Icons.person_outline_rounded),
              selectedIcon: Icon(Icons.person_rounded),
              label: 'Profile',
            ),
          ],
        ),
      ),
    );
  }
}
