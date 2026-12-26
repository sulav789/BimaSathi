# BimaSaathi — Android APK Build & Signing Guide

Everything in **BimaSaathi** runs 100% offline inside the WebView + Capacitor native plugins (`@capacitor/filesystem`, `@capacitor/share`, `@capacitor/local-notifications`, `@capacitor/app`). Only opening WhatsApp (`wa.me`) needs internet.

## 1. Prerequisites
- **Node.js** 20+ (installed)
- **Android Studio** (with Android SDK 34/35 and JDK 17+)

## 2. Build the Web Bundle & Add Android Platform
```powershell
npm.cmd install
npm.cmd run build
npx cap add android
npx cap sync android
```

## 3. Configure Android Permissions (`android/app/src/main/AndroidManifest.xml`)
Inside `<manifest>` (outside `<application>`), add:
```xml
<!-- Local notifications for Android 13+ -->
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />
<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
```
> Scoped storage is used automatically via `Directory.Data` (auto-backups) and `Directory.Cache` + `@capacitor/share` (exporting JSON/Excel). No broad storage permission is required on modern Android.

## 4. Set the App Icon & Splash
Use `public/logo.png` as the launcher icon source in Android Studio:
- Right-click `app` → **New → Image Asset** → choose `public/logo.png` → **Finish**.

## 5. Build a Debug APK (for quick testing on your phone)
```powershell
npx cap sync android
cd android
.\gradlew.bat assembleDebug
```
Output APK:
`android\app\build\outputs\apk\debug\app-debug.apk`

## 6. Create a Release Keystore (one time only)
Keep this file **safely backed up** — you need the exact same keystore for future app updates.
```powershell
keytool -genkey -v -keystore bimasaathi-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias bimasaathi
```

## 7. Build a Signed Release APK
Option A — **Android Studio (easiest)**:
1. Run `npx cap open android`
2. Go to **Build → Generate Signed Bundle / APK...**
3. Select **APK** → Next
4. Choose `bimasaathi-release.jks`, enter keystore password, key alias (`bimasaathi`), and key password
5. Select **release** build variant → **Finish**

Option B — **Command line**:
Add signing config to `android/app/build.gradle` (reading passwords from environment variables or a local git-ignored `keystore.properties`), then run:
```powershell
cd android
.\gradlew.bat assembleRelease
```
Output signed APK:
`android\app\build\outputs\apk\release\app-release.apk`
