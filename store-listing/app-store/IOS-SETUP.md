# iPhone (App Store) release: what is ready and what is left

## Ready in the project (2026-11-30)
- `app.json` iOS: bundle id `com.pakjobs.daily.mza`, build 1, version 1.0.7, Firebase `GoogleService-Info.plist`
  (Firebase iOS app `1:349850513796:ios:f2a52826dd6ce5eb32add1` created in project pakjobs-daily-sj),
  Google Sign-In URL scheme, photo-permission text, English + Urdu localization, privacy manifest,
  background fetch for new-job alerts, static frameworks for Firebase, no encryption question.
  Checked with `npx expo config --type introspect` (a real iOS prebuild needs macOS, so EAS does it).
- iPhone-only behaviour: Google login hidden (email login only, so Sign in with Apple isn't required),
  no battery screens, Apple's own rating sheet after ~7 min of use, no ads yet.
- User-generated content rules (guideline 1.2): report, **Block this user**, confirm before deleting a comment,
  moderation, account deletion.
- `eas.json`: profile `ios-production` (cloud build on Expo's Macs, no Mac needed) and `ios-simulator`.
- Store texts: `LISTING.md` (EN + UR), `APP-PRIVACY.md`, `REVIEW-NOTES.md`.

## Shahid's steps (only he can do these)
1. **Apple Developer Program**: https://developer.apple.com/programs/enroll/ ($99 per year).
   - As the company **GreenLogic Innovations Ltd** (same as Play): needs a free **D-U-N-S number** (takes a few days) and a company website/email.
   - Or as an individual: faster, but your own name shows as the seller.
2. After approval, send the **Team ID** (developer.apple.com → Membership).
3. At the first build, the Apple ID login and 2-factor code are asked once (EAS then keeps the certificates).

## My steps after that
1. App Store Connect → New App (name, bundle id, SKU from `LISTING.md`); fill `ascAppId` and `appleTeamId` in `eas.json`.
2. `npm run seed`, then `npx eas build -p ios --profile ios-production` (cloud, ~20–30 min), then `npx eas submit -p ios --profile ios-production`.
3. Screenshots (6.9"/6.7", EN + UR), listing, App Privacy, age rating, review notes. **Ask Shahid before "Submit for Review".**
4. Later, for iPhone ad income: AdMob → add iOS app → banner/native/interstitial units → `PROD_AD_UNITS.ios` and `iosAppId` in app.json, add the ATT prompt, update App Privacy.
