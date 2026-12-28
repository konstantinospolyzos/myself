# MYSELF

A simple, dark, iPhone-style log of how you feel in the **morning**, at **work**, **after work** and at **night**, so you can see how work affects the rest of your day.

- Four parts of the day, each with 13 feelings (pick as many as you like) and a note, plus Sleep in the morning (Well rested or Slept badly) and Mentally tired after work: Morning, Work, After Work and Night on work days; Morning, Afternoon, Evening and Night on days off and sick days
- Each day is **Office**, **WFH**, **Day off** or **Sick**. Weekends and Swedish public holidays (plus Christmas Eve, Midsummer Eve and New Year's Eve) are days off by themselves, and your **usual WFH days** (Settings) start as WFH
- If yesterday isn't fully logged, Today offers to add it
- Stats: the month in a few sentences, a calendar painted from Great to Rough for the whole day or the part of the day you choose, a day-by-day view, charts of your average mood through the day (office days, WFH days, days off, and sick days when there are any), your mood by weekday over the last 12 weeks, and your most logged feelings
- Claude's take (bottom of Stats): Claude reads your last 7 days or your month and writes what stands out, patterns, conclusions and things to try. It needs an Anthropic API key (see below)
- Notes: every note, grouped by day, newest first, with search
- Face ID lock (Settings): MYSELF asks for Face ID when it opens and after a minute away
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

## Claude's take

1. Make an API key in the Claude Console (https://platform.claude.com/). API use is paid per use and separate from a Claude subscription.
2. In MYSELF, open **Settings › Claude**, paste the key and tap **Save**. Pick a model if you like: Sonnet 5.5 (the default), Opus 5.5 (most thorough) or Haiku 5.5 (fastest and cheapest).
3. At the bottom of **Stats**, pick **Last 7 days** or the month and tap **Ask Claude**.

- The phone sends the request straight to the Anthropic Messages API (`anthropic-version: 2026-10-21`, with the header Anthropic asks browser pages to send). It contains that week's or month's day types, feelings and notes, and the app's own averages. There's no server in between.
- The key is kept in this site's storage on the phone only, never in GitHub or Google Drive. "Remove" in Settings deletes it.
- A summary is a few thousand tokens each way, so it costs a few cents with Sonnet 5.5 ($2 per million input tokens, $10 per million output tokens).
- Each summary is kept on the phone (the last 24) and shown again without asking. It says when your log has changed since; **Write it again** asks again.

## How syncing works

- Local first: the log lives in the phone's storage, so the app works fully offline.
- Every change is an operation (a feeling on or off, a note, the day type, the usual WFH days). It's applied at once and queued.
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
  "prefs": { "wfh": [ { "from": "", "days": [5], "set": "2026-12-13" } ] },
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

Feelings: `excited`, `happy`, `relaxed`, `ok`, `tired`, `sad`, `frustrated`, `light-stress`, `stressed`, `too-stressed`, `brainfog`, `stress-headache`, `panic-attack`.
Only in the morning: `rested` (Well rested) or `slept-badly` (Slept badly), one at a time. Only after work (the evening on a day off): `mentally-tired`.
Day types: `office`, `wfh`, `off` (vacation or holiday), `sick`. With no day type, a weekend or Swedish holiday counts as a day off, a usual WFH day as WFH, and any other weekday as office.
On a day off or sick day, `work` holds the afternoon and `afterWork` the evening. They're the same two places, so changing a day's type never hides anything already logged.
Usual WFH days (`prefs.wfh`): each rule counts from its `from` date (`""` = from the start), so changing them later doesn't change earlier days. Days are 1 (Monday) to 5 (Friday).
Nothing is dropped: a feeling or day type this version doesn't know (from a newer version on another device) and any extra fields are kept as they are. Unknown feelings wait in an `other` list next to `feelings`.

## Files

| File | What it is |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | The app |
| `drive.js` | Google sign-in and the Google Drive connector |
| `lock.js` | The Face ID lock (a passkey on the phone, checked with Face ID) |
| `claude.js` | Claude's take: the API key, the request to the Anthropic API and reading the answer |
| `config.js` | The Google client ID |
| `sw.js`, `manifest.webmanifest` | Offline support and Add to Home Screen |
| `icons/` | App icon |

When you change a file, bump `VERSION` in both `sw.js` and `app.js`, so phones pick up the new version. The service worker only touches MYSELF's own caches: GymBro, Glosor and the Savings Tracker live on the same site.
