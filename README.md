# MYSELF

A simple, dark, iPhone-style log of how you feel in the **morning**, at **work**, **after work** and at **night**, so you can see how work affects the rest of your day.

- Four parts of the day, each with 10 feelings (pick as many as you like) and a note: Morning, Work, After Work and Night on work days; Morning, Afternoon, Evening and Night on weekends, vacation days and holidays
- Work: mark **Office**, **WFH** or **Vacation / holiday**
- Stats: a calendar painted from Great to Rough for the part of the day you choose, a day-by-day view, three charts of your average mood through the day (office days, WFH days and days off), and your most logged feelings
- Works offline. Everything is saved on the phone first and synced to **one JSON file in your Google Drive**

## Put it on your iPhone

1. Open https://konstantinospolyzos.github.io/myself/ in **Safari**.
2. Tap **Share**, then **Add to Home Screen**, then **Add**.

## Connect Google Drive

1. In MYSELF, tap **Connect Drive** (top right), then **Continue with Google**.
2. Choose your Google account. If Google asks, tick the box that lets MYSELF use its own files in your Drive.

That's all. MYSELF uses the same Google sign-in as the Savings Tracker, GymBro and Glosor: the OAuth client ID in `config.js`, whose authorized JavaScript origin is `https://konstantinospolyzos.github.io`. There's no server, no API key and no secret. It won't work from `localhost` or another site unless that origin is added in Google Cloud Console › APIs & Services › Credentials.

- **Permission:** `drive.file`, so MYSELF only sees files made with this client ID, never the rest of your Drive. All four apps share the client ID, so MYSELF marks its files with its own tag (`appProperties` `myself`) and always finds them by that tag, never by name.
- **Sign-in:** Google Identity Services, token model. A sign-in lasts about an hour and there's no refresh token. After that, the first tap anywhere in MYSELF signs in again and syncs (a Google window may flash for a second), or tap the sync button at the top.

## How syncing works

- Local first: the log lives in the phone's storage, so the app works fully offline.
- Every change is an operation (a feeling on or off, a note, the day type). It's applied at once and queued.
- About 1 second after a change, when the app comes back to the front, and when the connection comes back, MYSELF syncs. It downloads the Drive file if another device changed it, replays the queued changes on top and uploads the result, so two devices never overwrite each other.
- The first time a phone connects: if both the phone and Drive have a log, MYSELF asks whether to combine them, keep Drive's or keep the phone's. If only one side has a log, that one is used.
- Once a week, a copy of the file is saved next to it (`myself-backup-YYYY-MM-DD.json`), keeping the last 8.

## Your data

`My Drive › MYSELF › myself.json`:

```json
{
  "app": "MYSELF",
  "version": 1,
  "updated": "2026-12-12T15:22:05.123Z",
  "days": {
    "2026-12-11": {
      "dayType": "wfh",
      "updated": "2026-12-11T18:22:05.123Z",
      "morning":   { "feelings": ["happy", "brainfog"], "note": "Slept about 6 hours." },
      "work":      { "feelings": ["light-stress", "stress-headache"], "note": "" },
      "afterWork": { "feelings": ["ok", "happy"], "note": "" },
      "night":     { "feelings": [], "note": "" }
    }
  }
}
```

Feelings: `excited`, `happy`, `ok`, `sad`, `frustrated`, `light-stress`, `too-stressed`, `brainfog`, `stress-headache`, `panic-attack`.
Day types: `office`, `wfh`, `off` (vacation or bank holiday). A weekday with no day type counts as office, a weekend as a day off.
On a day off, `work` holds the afternoon and `afterWork` the evening. They're the same two places, so changing a day's type never hides anything already logged.

## Files

| File | What it is |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | The app |
| `drive.js` | Google sign-in and the Google Drive connector |
| `config.js` | The Google client ID |
| `sw.js`, `manifest.webmanifest` | Offline support and Add to Home Screen |
| `icons/` | App icon |

When you change a file, bump `VERSION` in both `sw.js` and `app.js`, so phones pick up the new version. The service worker only touches MYSELF's own caches: GymBro, Glosor and the Savings Tracker live on the same site.
