import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../app_state.dart';
import '../core/app_theme.dart';
import '../widgets/brand_mark.dart';
import 'activity_screen.dart';
import 'ai_assistant_screen.dart';
import 'home_screen.dart';
import 'stock_screen.dart';
import 'suppliers_screen.dart';

class ShellScreen extends StatefulWidget {
  const ShellScreen({super.key});

  @override
  State<ShellScreen> createState() => _ShellScreenState();
}

class _ShellScreenState extends State<ShellScreen> {
  int _index = 0;

  void _go(int index) {
    if (_index == index) return;
    setState(() => _index = index);
  }

  Future<void> _notifications() async {
    final state = context.read<AppState>();
    final messenger = ScaffoldMessenger.of(context);
    if (state.notificationsEnabled) {
      messenger.showSnackBar(
        const SnackBar(
          content: Text('Los avisos de stock están activos en este dispositivo.'),
        ),
      );
      return;
    }
    final enabled = await state.enableNotifications();
    messenger.showSnackBar(
      SnackBar(
        content: Text(
          enabled
              ? 'Listo: te avisaremos cuando un producto baje del mínimo.'
              : 'No se activaron las notificaciones. Revisa los permisos de la app.',
        ),
      ),
    );
  }

  Future<void> _logout() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('¿Cerrar sesión?'),
        content: const Text(
          'Dejarás de recibir avisos en este dispositivo hasta que vuelvas a entrar.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Cancelar'),
          ),
          FilledButton.icon(
            onPressed: () => Navigator.of(context).pop(true),
            icon: const Icon(Icons.logout_rounded, size: 17),
            label: const Text('Cerrar sesión'),
          ),
        ],
      ),
    );
    if (confirmed == true && mounted) {
      await context.read<AppState>().logout();
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    final user = state.user;

    return Scaffold(
      backgroundColor: stockiaBg,
      body: SafeArea(
        bottom: false,
        child: Column(
          children: [
            Container(
              padding: const EdgeInsets.fromLTRB(16, 8, 8, 8),
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(bottom: BorderSide(color: stockiaLine)),
              ),
              child: Row(
                children: [
                  AppBrand(
                    name: state.settings.companyName,
                    compact: true,
                    markSize: 34,
                    onTap: () => _go(0),
                  ),
                  const Spacer(),
                  Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    decoration: BoxDecoration(
                      color: const Color(0xFFEAF6F0),
                      borderRadius: BorderRadius.circular(99),
                    ),
                    child: const Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        _LiveDot(),
                        SizedBox(width: 5),
                        Text(
                          'En vivo',
                          style: TextStyle(
                            color: stockiaPrimary,
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: 2),
                  IconButton(
                    onPressed: _notifications,
                    tooltip: state.notificationsEnabled
                        ? 'Notificaciones activas'
                        : 'Activar notificaciones',
                    icon: Icon(
                      state.notificationsEnabled
                          ? Icons.notifications_active_rounded
                          : Icons.notifications_none_rounded,
                      size: 21,
                      color: state.notificationsEnabled
                          ? stockiaPrimary
                          : stockiaMuted,
                    ),
                  ),
                  PopupMenuButton<String>(
                    tooltip: 'Cuenta',
                    offset: const Offset(0, 46),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(14),
                    ),
                    onSelected: (value) {
                      if (value == 'logout') _logout();
                    },
                    itemBuilder: (context) => [
                      PopupMenuItem<String>(
                        enabled: false,
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              user?.name ?? 'Usuario',
                              style: const TextStyle(
                                color: stockiaInk,
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              user?.email ?? '',
                              style: const TextStyle(
                                color: stockiaMuted,
                                fontSize: 11,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const PopupMenuDivider(),
                      const PopupMenuItem<String>(
                        value: 'logout',
                        child: Row(
                          children: [
                            Icon(
                              Icons.logout_rounded,
                              size: 17,
                              color: stockiaDanger,
                            ),
                            SizedBox(width: 8),
                            Text(
                              'Cerrar sesión',
                              style: TextStyle(color: stockiaDanger),
                            ),
                          ],
                        ),
                      ),
                    ],
                    child: Container(
                      width: 34,
                      height: 34,
                      margin: const EdgeInsets.symmetric(horizontal: 4),
                      decoration: const BoxDecoration(
                        color: stockiaInk,
                        shape: BoxShape.circle,
                      ),
                      alignment: Alignment.center,
                      child: Text(
                        user?.initials ?? '?',
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            if (state.error != null)
              Container(
                width: double.infinity,
                color: const Color(0xFFFDF5E8),
                padding:
                    const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
                child: Row(
                  children: [
                    const Icon(
                      Icons.wifi_off_rounded,
                      size: 15,
                      color: stockiaWarning,
                    ),
                    const SizedBox(width: 7),
                    Expanded(
                      child: Text(
                        state.error!,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: stockiaWarning,
                          fontSize: 11,
                        ),
                      ),
                    ),
                    TextButton(
                      onPressed: () => state.refresh(),
                      child: const Text('Reintentar'),
                    ),
                  ],
                ),
              ),
            Expanded(
              child: IndexedStack(
                index: _index,
                children: [
                  HomeScreen(
                    onOpenStock: () => _go(1),
                    onOpenSuppliers: () => _go(2),
                  ),
                  StockScreen(onOpenSuppliers: () => _go(2)),
                  const SuppliersScreen(),
                  const ActivityScreen(),     // Posición 3 -> Actividad (Original)
                  const AIAssistantScreen(),   // Posición 4 -> IA (Nueva)
                ],
              ),
            ),
          ],
        ),
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: _go,
        destinations: [
          NavigationDestination(
            icon: _BadgedIcon(
              icon: Icons.notifications_none_rounded,
              count: state.attentionCount,
            ),
            selectedIcon: _BadgedIcon(
              icon: Icons.notifications_active_rounded,
              count: state.attentionCount,
            ),
            label: 'Inicio',
          ),
          const NavigationDestination(
            icon: Icon(Icons.inventory_2_outlined),
            selectedIcon: Icon(Icons.inventory_2_rounded),
            label: 'Stock',
          ),
          const NavigationDestination(
            icon: Icon(Icons.local_shipping_outlined),
            selectedIcon: Icon(Icons.local_shipping_rounded),
            label: 'Proveedores',
          ),
          NavigationDestination(
            icon: _BadgedIcon(
              icon: Icons.history_rounded,
              count: state.unreadAlerts,
            ),
            selectedIcon: _BadgedIcon(
              icon: Icons.history_rounded,
              count: state.unreadAlerts,
            ),
            label: 'Actividad',
          ),
          const NavigationDestination(
            icon: Icon(Icons.auto_awesome_outlined),
            selectedIcon: Icon(Icons.auto_awesome_rounded),
            label: 'IA',
          ),
        ],
      ),
    );
  }
}

class _LiveDot extends StatelessWidget {
  const _LiveDot();

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 6,
      height: 6,
      decoration: const BoxDecoration(
        color: Color(0xFF22A06B),
        shape: BoxShape.circle,
      ),
    );
  }
}

class _BadgedIcon extends StatelessWidget {
  const _BadgedIcon({required this.icon, required this.count});

  final IconData icon;
  final int count;

  @override
  Widget build(BuildContext context) {
    return Badge(
      isLabelVisible: count > 0,
      label: Text(count > 99 ? '99+' : '$count'),
      backgroundColor: stockiaDanger,
      child: Icon(icon),
    );
  }
}
