<div align="center">

<img src="docs/assets/banner.svg" alt="BimaSaathi banner" width="100%" />

<br />

**Track clients, premiums and sales targets. No server, no account.**

[![Download APK](https://img.shields.io/badge/Download-Android_APK-3DDC84?style=for-the-badge&logo=android&logoColor=white)](https://github.com/sulav789/BimaSaathi/releases/latest)
[![Open Web App](https://img.shields.io/badge/Open-Web_App-002F87?style=for-the-badge&logo=googlechrome&logoColor=white)](https://bimaasathi.vercel.app/)

[![CI](https://github.com/sulav789/BimaSaathi/actions/workflows/ci.yml/badge.svg)](https://github.com/sulav789/BimaSaathi/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/sulav789/BimaSaathi)](https://github.com/sulav789/BimaSaathi/releases)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
![Capacitor](https://img.shields.io/badge/Capacitor-7-119EFF?logo=capacitor&logoColor=white)

[Features](#features) · [Screenshots](#screenshots) · [Install](#install) · [Development](#quick-start) · [Docs](#documentation)

</div>

---

## Why BimaSaathi

Agents have to remember who owes what, and when. BimaSaathi puts due premiums, client records and follow-up messages in one place, and keeps the records on the agent's own device.

## Screenshots

Screenshots

<table>
<tr>
<td width="50%">
<img src="https://github.com/user-attachments/assets/c5750a7a-cb17-40d5-993a-46addd07ea64" alt="BimaSaathi Screenshot 1" width="100%" />
</td>
<td width="50%">
<img src="https://github.com/user-attachments/assets/381193d6-d13d-452b-9ffc-4462070b9696" alt="BimaSaathi Screenshot 2" width="100%" />
</td>
</tr>
<tr>
<td width="50%">
<img src="https://github.com/user-attachments/assets/73d52058-ac01-404b-b12e-f753db89b6c1" alt="BimaSaathi Screenshot 3" width="100%" />
</td>
<td width="50%">
<img src="https://github.com/user-attachments/assets/037e7719-f1d8-4e74-b9d2-7c6a9e6d4b72" alt="BimaSaathi Screenshot 4" width="100%" />
</td>
</tr>
</table>

---

## Features

| Area | What you can do |
| --- | --- |
| **Dashboard** | See overdue, due-today and upcoming premiums, monthly collection and target progress |
| **Due Tracker** | Filter by Overdue, This Week, Next 30 Days and Lapsed; mark paid; message on WhatsApp |
| **Clients & Policies** | Add, edit, delete, search and sort; view payment history; print an acknowledgement |
| **Calculator** | Estimate premiums, maturity, surrender, loan and late fee from **your own** rate tables |
| **Targets** | Set monthly or date-range goals for policies, premium, renewals and commission |
| **Backup & Settings** | Auto-backup, JSON import/export, Excel export, PIN lock, message templates |

Also included:

- English and Nepali interface
- Bikram Sambat (BS), AD, or both date formats
- Light and dark themes
- Due reminders as local notifications on Android

## Install

**Android**

1. Open the [latest release](https://github.com/sulav789/BimaSaathi/releases/latest) on your phone.
2. Under **Assets**, download the `.apk` file.
3. Open it and allow installation from your browser when Android asks.

**Web:** open [bimaasathi.vercel.app](https://bimaasathi.vercel.app/).

## How it works

```mermaid
flowchart LR
    UI[React screens] --> Hook[useAppData]
    Hook --> DB[(IndexedDB)]
    Hook --> Backup[Auto-backup snapshots]
    Backup --> File[JSON export / import]
    Hook --> Notify[Android notifications]
    UI --> WA[WhatsApp link]
```

## Platforms

| Platform | Status |
| --- | --- |
| Web | Supported. Not an installable offline PWA |
| Android 6.0 (API 23) and later | Supported through Capacitor |
| iOS | Not set up in this repository |

## Quick start

**Requirements:** Node.js 20 or later.

```bash
git clone https://github.com/sulav789/BimaSaathi.git
cd BimaSaathi
npm install
npm run dev
```

Open <http://localhost:5173>.

To build the Android app, see [ANDROID_BUILD.md](ANDROID_BUILD.md).

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Type-check and build into `dist/` |
| `npm run preview` | Preview the production build |
| `npm test` | Run the tests once |
| `npm run test:watch` | Run tests while you edit |
| `npm run cap:sync` | Copy the built app into the Android project |
| `npm run cap:open` | Open the Android project in Android Studio |

## Project structure

```text
BimaSaathi/
├── android/            Capacitor Android project
├── public/             Static files
├── src/
│   ├── assets/         Images
│   ├── components/     Shared UI components
│   ├── data/           Sample data
│   ├── hooks/          App state (useAppData)
│   ├── screens/        Main screens
│   ├── services/       Storage, backup, merge, dates, exports, PIN, WhatsApp
│   │   └── __tests__/  Unit tests
│   ├── styles/         Design tokens and global CSS
│   ├── types/          Data model
│   ├── App.tsx         Navigation and layout
│   └── main.tsx        Entry point
├── capacitor.config.ts
└── vite.config.ts
```

**Stack:** React, TypeScript, Vite, Capacitor, IndexedDB (`idb`), SheetJS, `nepali-date-converter`, Lucide icons and Vitest.

## Data and backups

- Records are stored in **IndexedDB** on the device.
- A snapshot is saved about 600 ms after a change. The app keeps the latest 10, plus one per day for 30 days.
- On Android, the latest snapshot is also written to `insurance-auto-backup.json` in the app's private storage.
- **Export a JSON backup regularly.** Uninstalling the app or clearing browser data can erase everything, including snapshots.
- Import supports **Smart Merge** (newest record wins) and **Full Replace**. A safety snapshot is taken first.
- Phone and web do not sync. Move data with export and import.

Read [docs/PRIVACY.md](docs/PRIVACY.md) before storing real client data.

## Known limitations

- **Check the rate form before saving.** It is pre-filled with example numbers that are not official rates. Replace every value with your insurer's figures.
- **Mark Paid** records the premium as cash with no late fee.
- If a plan has no late-fee rate of its own, the app uses the rate from another saved rate table.
- The PIN hides the screen but does not encrypt data.
- Printing uses a pop-up window. Test it on your Android device before relying on it.
- Android notifications are refreshed when the app is opened or data changes.
- The notification icon named in `capacitor.config.ts` is a sample name and is not included in the Android resources.

## Documentation

- [Contributing](CONTRIBUTING.md)
- [Changelog](CHANGELOG.md)
- [User guide](docs/USER_GUIDE.md)
- [Android build and signing](ANDROID_BUILD.md)
- [Privacy and security](docs/PRIVACY.md)

## Disclaimer

BimaSaathi is an independent tool for agents. It is not an official product of any insurance company. Calculator results are estimates, and printed acknowledgements are not official company receipts.

## Support

Found a bug or have an idea? [Open an issue](https://github.com/sulav789/BimaSaathi/issues). Do not include real client data.

## Author

**Sulav Thakur** · [GitHub](https://github.com/sulav789) · [Instagram](https://www.instagram.com/5u14v/) · [X](https://x.com/sulavt47_) · <sulavthakur83@gmail.com>

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.

Copyright (c) 2026 Sulav Thakur. All rights reserved.

No permission is granted to copy, modify, distribute, sublicense or sell this
software or its source code without prior written permission from the
copyright holder.
