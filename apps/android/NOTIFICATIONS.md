# Campus OS notifications

The Android app includes opt-in local study reminders, a test notification, an inbox for notifications handled by the app, and optional Firebase Cloud Messaging announcements.

## Local reminders

Open Profile → Notifications and enable Study reminders. Android will ask for notification permission when required. Saved, incomplete study sessions are scheduled for around 9 AM in the device's local time. Android may delay delivery to conserve battery. Reminders are rebuilt after a restart and when study sessions change.

## Remote announcements

Remote delivery requires a Firebase project. In the Firebase console, register an Android app with package name `com.campusos.mobile`, then download its `google-services.json` and place it in `apps/android/app/`. Sync and rebuild in Android Studio. The Google services plugin is applied when that file is present.

On the device, open Profile → Notifications and enable Campus announcements. The app subscribes to the `campus-announcements` topic after permission is granted. Use Firebase Cloud Messaging to send a notification to that topic. Devices need compatible Google Play services and a network connection.

Foreground messages and messages handled by the app appear in the inbox. Background notification messages may be displayed directly by Android and may not appear in the app inbox. Firebase setup and real remote delivery have not been tested without a configured project.

Official guide: https://firebase.google.com/docs/cloud-messaging/android/get-started
