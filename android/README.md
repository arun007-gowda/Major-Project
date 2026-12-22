# SAVE BOX Smart Automated Vaccination Enclosure — Android App

Native Kotlin + Jetpack Compose companion app (`com.savebox.monitor`) for real-time ESP32 Wi-Fi WebSocket monitoring (`ws://<ESP32-IP>:81/`).

## Build an Installable APK

### Option 1: Android Studio (Recommended)
1. Open this `android/` folder in **Android Studio** (Jellyfish or newer) with **JDK 17** and **Android SDK API 34**.
2. Wait for Gradle sync to finish.
3. Click **Build -> Build Bundle(s) / APK(s) -> Build APK(s)**.
4. Locate the installable APK at:
   `app/build/outputs/apk/debug/app-debug.apk`

### Option 2: Command Line (Gradle 8.7 + JDK 17 + Android SDK 34)
```bash
gradle assembleDebug
```
Install onto an Android phone connected via USB (with USB Debugging enabled):
```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```
Or copy `app-debug.apk` to your phone's **Downloads** folder and tap it to install on mobile.

### Option 3: Automated Cloud Build (GitHub Actions)
If you push the repository to GitHub, run the **Build SAVE BOX Android APK** workflow under the **Actions** tab and download `savebox-vaccination-enclosure-debug-apk` directly on your phone.
