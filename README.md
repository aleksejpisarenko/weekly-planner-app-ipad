# Weekly Planner
 
A weekly planner for iPhone and iPad with the clean look of the iOS Calendar: a white grid, a red badge on today, and notes shown as coloured pills. Tap any day to write a note on it.
 
Built with React and Capacitor. Runs as a native iOS app or as a home-screen web app.
 
## Features
 
- **Week and Month views.** Switch between them at the top of the screen. The app opens on the view you used last. On an iPhone held upright, the week is shown as seven rows so each day has room for its notes.
- **Tap a day to add a note.** A "New note" dialog opens for that day with the cursor already in the text field. Type the note and press Return or tap Add.
- **Time and colour.** Each note can have an optional time and one of six colours. Notes without a time come first, then the rest in time order.
- **Edit, tick off or delete.** Notes already on a day are listed under the form in the same dialog. Tap one to edit it, tap its circle to mark it done, or tap the bin to delete it.
- **Quick navigation.** Swipe left or right, or use the arrow buttons, to move by a week or a month. "Today" jumps back to the current date, and tapping the month title opens a date picker.
- **Busy days stay readable.** When a day has more notes than fit, the last line shows "+N more".
- **Light and dark.** The app follows the system appearance.
- **Private and offline.** Everything is stored on the device. There are no accounts and no server.
 
## Getting started
 
You'll need a current Node.js LTS release (20 or later).
 
```bash
npm install
npm run dev
```
 
Then open the local URL Vite prints. Use your browser's device emulation to preview it at iPhone or iPad size.
 
## Running on an iPhone or iPad
 
### As a native app (Capacitor)
 
Requires a Mac with Xcode and a free Apple ID.
 
```bash
npm run build
npx cap sync ios
npx cap open ios
```
 
In Xcode, select the **App** target, open **Signing & Capabilities**, choose your Apple ID as the team, then select your device and press Run. On iOS 16 or later, enable **Settings › Privacy & Security › Developer Mode** on the device first.
 
> With a free Apple ID, the app has to be re-run from Xcode every 7 days. A paid Apple Developer account extends this to a year.
 
### As a home-screen web app
 
1. Run `npm run build` and deploy the `dist` folder to any static host, such as Netlify, Vercel, Cloudflare Pages or GitHub Pages.
2. Open the site in Safari on your device.
3. Tap **Share › Add to Home Screen**.
 
The app then opens from its own icon, with no expiry.
 
## Data storage
 
Notes are saved in `localStorage` under the key `weekly-planner:v1`, grouped by date:
 
```json
{
  "2026-12-31": [
    {
      "id": "…",
      "time": "20:00",
      "text": "New Year party",
      "color": "purple",
      "done": false,
      "createdAt": 1798664813746
    }
  ]
}
```
 
`time` is empty for a note without a time. `color` is one of `blue`, `purple`, `green`, `orange`, `pink` or `teal`; notes saved without one are shown in blue.
 
The last view you used (`week` or `month`) is saved under `weekly-planner:view`.
 
Notes never leave the device, but deleting the app also deletes them. iOS may also clear app storage when the device is critically low on space.
 
## Project structure
 
```
src/
  App.jsx      Planner logic: date helpers, week and month grid, new-note dialog, CRUD
  App.css      Grid, note pills, dialog, phone and tablet layouts
  index.css    Colours for light and dark, fonts, iOS safe areas
ios/           Capacitor iOS project
```
 
## Tech
 
- React
- Vite
- Capacitor (iOS)
- Plain CSS; no UI libraries
 
## License
 
MIT
