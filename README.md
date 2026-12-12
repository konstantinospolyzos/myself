# MYSELF

A simple, dark, iPhone-style log of how you feel in the **morning**, at **work**, **after work** and at **night**, so you can see how work affects the rest of your day.

- Four parts of the day, each with 10 feelings (pick as many as you like) and a note
- Work: mark **Office**, **WFH** or **Vacation / holiday**
- Stats: a calendar painted from Great to Rough for the part of the day you choose, a day-by-day view, a chart comparing office days, WFH days and days off, and your most logged feelings
- Works offline. Everything is saved on the phone first and synced to **one JSON file in your Google Drive**

## Put it on your iPhone

1. Open the app's GitHub Pages address in **Safari**, for example `https://YOUR-USERNAME.github.io/myself/`.
2. Tap **Share**, then **Add to Home Screen**, then **Add**.

## Connect Google Drive (once)

The app saves to Google Drive through a small Google Apps Script that runs in your own Google account.

1. In MYSELF, tap **Connect Drive** (top right) and then **Copy script**. This copies `apps-script/Code.gs` with your own passphrase already filled in.
2. Open [script.google.com](https://script.google.com/home) and create a **New project** (on iPhone, use Safari's **aA › Request Desktop Website**). Name it MYSELF.
3. Replace everything in the editor with what you copied and tap **Save**.
4. **Deploy › New deployment › Web app**. Set **Execute as: Me** and **Who has access: Anyone**, then **Deploy** and allow access. Google warns that the app isn't verified because it's your own script: tap **Advanced › Go to MYSELF**.
5. Copy the **Web app URL** (it ends in `/exec`), paste it in MYSELF's settings and tap **Connect**.

Only someone with both the URL and the passphrase can read or change your file. Nothing is stored in this repository.

## Your data

`My Drive › MYSELF › MYSELF-data.json`, one entry per day:

```json
{
  "app": "MYSELF",
  "version": 1,
  "days": {
    "2026-12-11": {
      "dayType": "wfh",
      "morning":   { "feelings": ["happy", "brainfog"], "note": "Slept about 6 hours." },
      "work":      { "feelings": ["light-stress", "stress-headache"], "note": "" },
      "afterWork": { "feelings": ["ok", "happy"], "note": "" },
      "night":     { "feelings": [], "note": "" },
      "updated": "2026-12-11T18:22:05.123Z"
    }
  }
}
```

Feelings: `excited`, `happy`, `ok`, `sad`, `frustrated`, `light-stress`, `too-stressed`, `brainfog`, `stress-headache`, `panic-attack`.
Day types: `office`, `wfh`, `off` (vacation or bank holiday). A weekday with no day type counts as office, a weekend as a day off.

If you use MYSELF on two devices, enter the same URL and passphrase on both. For each day, the newest change wins.

## Files

| File | What it is |
| --- | --- |
| `index.html`, `styles.css`, `app.js` | The app |
| `sw.js`, `manifest.webmanifest` | Offline support and Add to Home Screen |
| `apps-script/Code.gs` | The Google Drive storage script |
| `icons/` | App icon |

When you change a file, bump `CACHE` in `sw.js` and the `?v=` numbers in `index.html` and `sw.js` so phones pick up the new version.
