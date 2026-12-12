import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:stockia_mobile/core/app_theme.dart';
import 'package:stockia_mobile/widgets/brand_mark.dart';
import 'package:stockia_mobile/widgets/status_pill.dart';

void main() {
  testWidgets('muestra la marca y el estado de stock', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: buildAppTheme(),
        home: const Scaffold(
          body: Column(
            children: [
              AppBrand(name: 'Stockia'),
              StatusPill(status: 'low'),
            ],
          ),
        ),
      ),
    );

    expect(find.text('Stockia.', findRichText: true), findsOneWidget);
    expect(find.text('Stock bajo'), findsOneWidget);
  });
}
