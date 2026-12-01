# <App Name>

## What this is
<One or two sentences: what the app does and who it's for.>

## Stack
- Flutter <version>, platforms: <iOS / Android / web> (web-only: <React / Vite / ...>)
- FlutterFlow: <still synced with FlutterFlow | exported once, now hand-written | not used>
- Firebase: <Auth, Firestore, Storage, Functions, Crashlytics…>
- Purchases: <RevenueCat entitlement name, or none>
- Ads: <AdMob on Android / iOS, or none>
- Bundle / package ID: `com.schroederssoftwaresolutions.<app>`

## Commands
- Run: `flutter run`
- Analyze: `flutter analyze`
- Test: `flutter test`
- Android release: `flutter build appbundle --release`
- iOS release: `flutter build ipa --release`
- <Code generation, e.g. `dart run build_runner build`>

## Project structure
- `lib/<folder>/`: <what lives here>
- <If synced with FlutterFlow: generated code that must not be hand-edited, and
  where custom code goes (`lib/custom_code/`, `lib/services/`)>

## Setup
- Firebase config: `android/app/google-services.json`, `ios/Runner/GoogleService-Info.plist`
- Signing: copy `android/key.properties.example` to `android/key.properties`

## Conventions
The SSS team standards load automatically at session start from
`.sss-brain/standards.md` (a hook in `.claude/settings.json`, added by the brain
sync). Rules here take precedence where they differ.

Project-specific rules:
- <e.g. All Firestore access goes through lib/services/.>

## Notes for Claude
- <Anything non-obvious: environments, gotchas, areas not to touch.>
