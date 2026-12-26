# SMOOTH Mobile (Flutter)

Bilingual EN/FR Flutter app for Android and iOS. It consumes the same `/api/v1` contract as the web MVP (`../docs/API.md`, `../server/src/spec/openapi.json`).

## Setup

```bash
cd mobile
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:5000/api/v1
```

Default API base URL is `http://10.0.2.2:5000/api/v1` (Android emulator → host machine). Override it for iOS Simulator or a device:

```bash
# iOS Simulator
flutter run --dart-define=API_BASE_URL=http://127.0.0.1:5000/api/v1

# Physical device on the same LAN
flutter run --dart-define=API_BASE_URL=http://192.168.x.x:5000/api/v1
```

Start the backend first (`cd ../server && npm run dev`).

## Quality

```bash
flutter analyze
flutter test
```

## Layout

```
lib/
├── main.dart
├── app.dart
├── core/          # API client, theme, Cameroon helpers, models
├── features/      # auth, home, properties, services, concierge, jobs, payments, account
└── l10n/          # EN/FR copy + instant language toggle
```
