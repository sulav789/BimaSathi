# Android build and signing

## Requirements

- Node.js 20 or later
- Android Studio with Android SDK 35
- **JDK 21** (the project compiles with Java 21)

## 1. Build and sync

The `android/` folder is already in the repository, so do **not** run `npx cap add android`.

```bash
npm install
npm run build
npx cap sync android
```

Repeat the last two commands after every change to the web code.

## 2. Debug APK (for testing)

Windows PowerShell:

```powershell
cd android
.\gradlew.bat assembleDebug
```

macOS or Linux:

```bash
cd android
bash gradlew assembleDebug
```

Output: `android/app/build/outputs/apk/debug/app-debug.apk`

## 3. Signed release APK

1. Run `npx cap open android`.
2. Choose **Build → Generate Signed App Bundle / APK**.
3. Select **APK**, then **Create new** to make a keystore, or choose your existing one.
4. Select the **release** variant and finish. Android Studio shows where the APK was saved.

> **Keep the keystore and its passwords safe, and never commit them to Git.** Updates must be signed with the same key.

## Before each new release

In `android/app/build.gradle`, increase `versionCode` and update `versionName`.
