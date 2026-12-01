---
name: release-prep
description: Pre-submission checklist for shipping an SSS Flutter app to the App Store or Google Play, built from past rejections and CI failures. Use before any store upload, version bump for release, or when a store review or CI build fails.
---

# Release Prep Skill

## Objective
Catch the problems that have already cost SSS rejected builds and days of CI
fixes, before the upload instead of after.

## Process
Check each item against the project's actual files and report pass, fail, or
not applicable, with the file and line for each failure. Fix only what the
user asks you to fix.

### Version
- [ ] `pubspec.yaml` version bumped; build number (`+N`) higher than the last upload.
- [ ] Bump is its own commit.

### iOS
- [ ] Minimum iOS identical everywhere: `ios/Podfile` (`platform :ios`),
      `IPHONEOS_DEPLOYMENT_TARGET` in `ios/Runner.xcodeproj/project.pbxproj`
      (all build configurations), and `MinimumOSVersion` in
      `ios/Flutter/AppFrameworkInfo.plist`. Team standard is 15.0.
- [ ] `ITSAppUsesNonExemptEncryption` declared in `Info.plist` (export compliance).
- [ ] Every permission the app requests has a usage string in `Info.plist`
      (location, camera, photos, tracking); no strings for permissions it doesn't use.
- [ ] If ads are served on iOS: App Tracking Transparency prompt shown before the first ad,
      `NSUserTrackingUsageDescription` set, AdMob iOS app ID set.
- [ ] Device family is what you intend to ship (e.g. iPhone-only).
- [ ] EULA and privacy policy links reachable from the app and the listing.

### Android
- [ ] Release build signs with the release config from `android/key.properties`
      (not debug); `key.properties` and keystore are not committed.
- [ ] AGP, Gradle wrapper, and Kotlin meet the current Flutter Gradle plugin
      minimums; Kotlin uses `compilerOptions`.
- [ ] `targetSdk` meets Google Play's current requirement.
- [ ] No unused permissions in `AndroidManifest.xml` (e.g. CAMERA left over from a package).
- [ ] AdMob app ID supplied for release (manifest placeholder); never empty.
- [ ] `google-services.json` is current and includes OAuth clients for every
      signing certificate, including the Play App Signing key. A stale file
      breaks Google sign-in only in Play-signed builds.

### Ads and purchases
- [ ] Release builds use production AdMob unit IDs, never Google's sample IDs
      (`ca-app-pub-3940256099942544`).
- [ ] `app-ads.txt` is published on the developer website.
- [ ] "Remove Ads" hidden when ads aren't served; Pro users see no ads.
- [ ] RevenueCat keys and entitlement name are correct for production; restore purchases works.

### Accounts and data
- [ ] In-app account deletion works end to end (auth user and Firestore data).
- [ ] Firestore and Storage rules are deployed and deny by default; no `if true` on user data.
- [ ] Privacy policy on the SSS website lists this app, its data, and its third parties
      (Firebase, AdMob, RevenueCat, etc.), and the store listing links to it.

### Backend and web (if the app has them)
- [ ] Firestore rules and indexes deployed; rules tests pass.
- [ ] Every Cloud Function secret exists in Secret Manager before the deploy;
      webhooks (e.g. RevenueCat) point at the deployed URL with the auth header set.
- [ ] App Check on for functions that cost money per call, before a public launch.
- [ ] Web hosting cache headers let users get the new build (HTML not cached long).
- [ ] The CI deploy run on `main` is green.

### Store setup
- [ ] Store copy within each store's length limits; listings generated from the
      single source in `store/` (fastlane metadata), not edited by hand in two places.
- [ ] Apple: Paid Applications agreement accepted before creating subscriptions;
      privacy label matches what the app collects.
- [ ] Google Play: subscriptions can only be created after the first AAB is
      uploaded; developer declarations (ads, data safety, target audience) answered.
- [ ] Uploads through the fastlane lanes / release scripts (TestFlight, Play
      internal track) with the release env file, not ad-hoc builds.
- [ ] Desktop builds (Windows/macOS), if shipped: built from CI on demand and
      tested on the real OS.
- [ ] Trademark and fan-content rules respected in the name, listing, and paywall.

### Final check
- [ ] `flutter analyze` clean; tests pass.
- [ ] Release build tested on a real iOS device and a real Android device,
      including sign-in, purchase, and ads.

## Output
A checklist with pass / fail / n/a per item, the exact file and fix for each
failure, and anything that needs manual confirmation in App Store Connect or
the Play Console.

## Constraints
- Don't guess; read the files. Mark anything you can't verify as "confirm manually".
- Never change signing keys, production IDs, or store settings without asking.
