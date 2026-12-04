# Rihannat Al Moustafa — Shia (Jafari) Prayer App

Started 2026-11-21 at Mohamad's request as "Noor Prayer"; RENAMED by Mohamad 2026-11-21 to "Rihannat Al Moustafa" (ريحانة المصطفى).
Expo / React Native (SDK 58), one codebase for iPhone + Android, same stack as Harmony.

## V1 — built and verified 2026-11-21
- **Prayer times** — Jafari (Ithna Ashari) calculation, Leva Institute Qom parameters
  (Fajr 16°, Maghrib 4°, Isha 14°, Asr = shadow equal to object), via the `adhan` library.
  Tehran (Institute of Geophysics) method available in Settings.
  Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha + Shia midnight (halfway Maghrib → Fajr).
  Live countdown to the next prayer. Verified for Dearborn, MI on 2026-11-21:
  Fajr 6:03 AM, Dhuhr 12:19 PM, Asr 2:45 PM, Maghrib 5:25 PM, Isha 6:22 PM, Qibla 51.9°.
- **Azan** — per-prayer azan toggles; one tap schedules notification alerts for
  today + tomorrow. NOTE: alerts use the phone's default notification sound in v1;
  a real recorded azan voice is the next step (needs an audio file + a native build
  for Android custom notification sounds).
- **Qibla compass** — live magnetometer compass, Kaaba direction from the chosen
  city/GPS (51.9° from Dearborn), distance to Mecca shown. Best in a native build.
- **Shia events** — 22 occasions (Ashura, Arbaeen, Ghadir, births/martyrdoms of the
  Imams, Laylat al-Qadr nights, Eids) found by scanning the Hijri calendar ahead
  400 days; shown with Gregorian + Hijri dates and days remaining. Moon-sighting
  can shift a date by a day — noted in the app.
- **Location** — GPS ("Use my location") or 14 preset cities (Dearborn default,
  plus Najaf, Karbala, Qom, Tehran, Mashhad, Beirut, Mecca…). Settings persist.

## Run / test
Expo project (his own, separate from Harmony): "Noor Prayer",
id 5372301a-ae7e-45be-aaff-40dae91487d8, owner mohabouds-team, slug noor-prayer.
V1 published 2026-11-21 to branch/channel "preview"
(update group d8fa2cf2-3ab7-4ab9-8d09-d9653302f35d; manifest verified HTTP 200).
Expo Go group link (always send alone, per his copy rule):
exp://u.expo.dev/5372301a-ae7e-45be-aaff-40dae91487d8/group/d8fa2cf2-3ab7-4ab9-8d09-d9653302f35d

Republish after code changes: `npx expo export --output-dir dist-update` first
(the .hbc must change), refresh scripts/exp.json with
`npx expo config --type public --json > scripts/exp.json`, then
`python3 scripts/publish_update.py`.
Local dev: `npx expo start`, then open in Expo Go.

## Verified
- `npx tsc --noEmit` — clean.
- `npx expo export` — iOS, Android and web bundles all built successfully.

## Next steps (in order)
1. Mohamad tests v1 on his iPhone in Expo Go; check Dearborn times against his mosque.
2. Pick the final app name + icon (placeholder Harmony assets for now).
3. Add a recorded azan audio file and a native EAS build so azan plays with sound.
4. Create a NEW Expo project for Noor under his account (do NOT reuse Harmony's
   project id) and an EAS build; publish later under the same Apple Developer
   membership he paid for on 2026-11-21 (unlimited apps, no extra fee).
5. Later features: Duas/Ziyarat, prayer tracker (qadha), Arabic language, widgets.

## Not done yet
- No Expo project created, no EAS build, nothing submitted to any store.
- Icon/assets are placeholders copied from Harmony.
- Harmony remains his first-priority app; this is a separate, new project.
