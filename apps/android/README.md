# Campus OS for Android

A native Kotlin and Jetpack Compose starter app. Open this folder in Android Studio and let Gradle sync. Select an emulator or connected Android phone, then press Run.

## Included

- Midnight theme and four-tab navigation
- Daily briefing with the next exam countdown
- Exam planner with locally saved exam dates
- Weekly timetable with editable recurring classes
- Study plans with previews, saved sessions and completion tracking
- Credit-weighted calculator with 4-point and 5-point scales
- Locally saved student name and profile photo`n- Local class and study reminders

## Build

Use Android Studio's Gradle JDK and install Android SDK Platform 36.1 when prompted. The project includes the Gradle wrapper. From this folder on Windows, run `.\gradlew.bat :app:assembleDebug`.

The debug APK is written to `app/build/outputs/apk/debug/app-debug.apk`.

## Current scope

This starter stores data on the device only. It is not connected to the Campus OS website or backend yet. The web app remains separate and unchanged. Future work includes website data integration.
