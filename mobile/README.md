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

Debug Android builds allow cleartext HTTP so a local API can be reached. Release builds enforce HTTPS only.

## Quality

```bash
flutter analyze
flutter test
```

## Release builds

Always pass the production HTTPS API origin:

```bash
flutter build appbundle --release --dart-define=API_BASE_URL=https://YOUR_API_HOST/api/v1
flutter build ipa --release --dart-define=API_BASE_URL=https://YOUR_API_HOST/api/v1
```

`SecureTokenStore` keeps the JWT in the platform keystore. In release mode a keystore error fails closed and does not fall back to unencrypted in-memory storage.

### Android keystore and AAB signing

1. Create an upload keystore (keep it offline and backed up):

```bash
keytool -genkey -v -keystore upload-keystore.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload
```

2. Create `mobile/android/key.properties` (do not commit this file):

```
storePassword=...
keyPassword=...
keyAlias=upload
storeFile=../upload-keystore.jks
```

3. Point the Android `release` signing config at that keystore instead of the debug keys in `android/app/build.gradle.kts`.
4. Build the Play Store artifact:

```bash
flutter build appbundle --release --dart-define=API_BASE_URL=https://YOUR_API_HOST/api/v1
```

The current application id is `cm.smooth.smooth_mobile`.

### iOS bundle ID and signing

1. Confirm the Runner bundle identifier is `cm.smooth.smoothMobile` in Xcode (`ios/Runner.xcodeproj`).
2. Select your Apple Developer team, distribution certificate, and App Store provisioning profile for the Runner target.
3. Build the archive:

```bash
flutter build ipa --release --dart-define=API_BASE_URL=https://YOUR_API_HOST/api/v1
```

See also [`../docs/DEPLOY.md`](../docs/DEPLOY.md).

## Layout

```
lib/
├── main.dart
├── app.dart
├── core/          # API client, theme, Cameroon helpers, models
├── features/      # auth, home, properties, services, concierge, jobs, payments, account
└── l10n/          # EN/FR copy + instant language toggle
```
