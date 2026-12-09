import 'package:flutter/material.dart';

const Color stockiaPrimary = Color(0xFF0D6B56);
const Color stockiaInk = Color(0xFF13231F);
const Color stockiaMuted = Color(0xFF63746F);
const Color stockiaLine = Color(0xFFE0E9E5);
const Color stockiaBg = Color(0xFFF2F6F4);
const Color stockiaWarning = Color(0xFFB26A08);
const Color stockiaDanger = Color(0xFFBB3E3E);
const Color stockiaAmber = Color(0xFFE9B44C);

ThemeData buildAppTheme() {
  final scheme = ColorScheme.fromSeed(
    seedColor: stockiaPrimary,
    brightness: Brightness.light,
  ).copyWith(
    primary: stockiaPrimary,
    secondary: stockiaAmber,
    surface: Colors.white,
    error: stockiaDanger,
  );

  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: stockiaBg,
    visualDensity: VisualDensity.standard,
    appBarTheme: const AppBarTheme(
      backgroundColor: stockiaBg,
      foregroundColor: stockiaInk,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: Colors.white,
      indicatorColor: const Color(0xFFDFF0EA),
      elevation: 0,
      height: 68,
      labelTextStyle: const WidgetStatePropertyAll(
        TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
      ),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: stockiaLine),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: stockiaLine),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: stockiaPrimary, width: 1.6),
      ),
      errorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(12),
        borderSide: const BorderSide(color: stockiaDanger),
      ),
      labelStyle: const TextStyle(color: stockiaMuted, fontSize: 13),
      hintStyle: const TextStyle(color: Color(0xFF9AA8A3), fontSize: 13),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: stockiaPrimary,
        foregroundColor: Colors.white,
        minimumSize: const Size(0, 46),
        padding: const EdgeInsets.symmetric(horizontal: 18),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        textStyle: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: stockiaInk,
        minimumSize: const Size(0, 44),
        side: const BorderSide(color: stockiaLine),
        padding: const EdgeInsets.symmetric(horizontal: 14),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: stockiaMuted,
        textStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
      ),
    ),
    dividerTheme: const DividerThemeData(color: stockiaLine, thickness: 1),
    snackBarTheme: SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: stockiaInk,
      contentTextStyle: const TextStyle(color: Colors.white, fontSize: 13),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: Colors.white,
      selectedColor: const Color(0xFFDFF0EA),
      side: const BorderSide(color: stockiaLine),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(99)),
      labelStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
    ),
  );
}
