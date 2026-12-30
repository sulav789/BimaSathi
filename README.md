<div align="center">

<img src="docs/assets/banner.svg" alt="BimaSaathi banner" width="100%" />

<br />

**Track clients, premiums and sales targets. No server, no account.**

Obsidian & Jade design · English and नेपाली · Android and web

[![Download APK](https://img.shields.io/badge/Download-Android_APK-3DDC84?style=for-the-badge&logo=android&logoColor=white)](https://github.com/sulav789/BimaSaathi/releases/latest)
[![Open Web App](https://img.shields.io/badge/Open-Web_App-002F87?style=for-the-badge&logo=googlechrome&logoColor=white)](https://bimaasathi.vercel.app/)

[![CI](https://github.com/sulav789/BimaSaathi/actions/workflows/ci.yml/badge.svg)](https://github.com/sulav789/BimaSaathi/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/sulav789/BimaSaathi)](https://github.com/sulav789/BimaSathi/releases/latest)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)
![Capacitor](https://img.shields.io/badge/Capacitor-7-119EFF?logo=capacitor&logoColor=white)

[Features](#features) · [Screenshots](#screenshots) · [Install](#install) · [Development](#quick-start) · [Docs](#documentation)

</div>

---

## Why BimaSaathi

Agents have to remember who owes what, and when. BimaSaathi puts due premiums, client records and follow-up messages in one place, and keeps the records on the agent's own device.

## Screenshots

<table>
<tr>
<td width="33%">
<img src="https://bimaasathi.vercel.app/1.png" alt="BimaSaathi screenshot 1" width="100%" />
</td>
<td width="33%">
<img src="https://bimaasathi.vercel.app/3.png" alt="BimaSaathi screenshot 2" width="100%" />
</td>
<td width="33%">
<img src="https://bimaasathi.vercel.app/4.png" alt="BimaSaathi screenshot 3" width="100%" />
</td>
</tr>
</table>

---

## Features

| Area | What you can do |
| --- | --- |
| **Welcome** | Set up in 3 steps: language and name, targets, first client |
| **Dashboard** | See due premiums, target progress and a 6-month collection trend chart |
| **Due Tracker** | Switch between list and calendar; filter dues; mark paid; message on WhatsApp |
| **Clients & Policies** | Use policy and client tabs, status and company filters, and a client details panel; enter date of birth in BS or AD |
| **Calculator** | Estimate premiums, maturity, surrender, loan and late fee from **your own** rate tables; print quotes |
| **Targets** | Set monthly or date-range goals for policies, premium, renewals and commission |
| **Reports** | Export Excel or client CSV; print due list, collection and client summary reports |
| **Settings** | Backup, Preferences, Security and Rates |

Also included:

- Redesigned PIN lock with number keypad, shake and vibration feedback, and a 30-second lockout after 5 wrong tries
- Notification bell for overdue and due-today premiums, plus local notifications on Android
- Bikram Sambat (BS), AD, or both date formats
- Light and dark themes, with matching Android status and navigation bars
- Centre **Add** button in the bottom nav, a collapsible desktop sidebar and an offline badge

> [!WARNING]
> **Forgot PIN erases all data on the device.** Keep a recent JSON export somewhere safe.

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
- Nepali text in CSV exports may look garbled in Excel. Use the Excel export instead.
- Printing uses a pop-up window. Test it on your Android device before relying on it.
- Android notifications are refreshed when the app is opened or data changes.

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

Copyright (c) 2026 Sulav Thakur.
