# Privacy and security

BimaSaathi holds personal information about clients. The agent using it is responsible for protecting it.

## Where data goes

- The app has no server of its own and stores records on the device.
- Data leaves the device when you export or share a file, or open a WhatsApp link. The link contains the phone number and message.
- The Android project allows system backup (`android:allowBackup="true"`), so Android may copy app data to the device owner's cloud backup.

## Limits of the protection

- Stored data and exported files are **not encrypted**.
- The 4–6 digit PIN is a screen lock. Exports can contain its salted hash, and a short PIN can be guessed from that.

## Good practice

- Use a screen lock on the phone or computer.
- Do not use the app on a shared browser or device.
- Never share backup or Excel files in group chats, and never commit them to Git.
- Collect only the information you need, with the client's knowledge.
