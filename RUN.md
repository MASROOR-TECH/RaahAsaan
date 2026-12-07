# Run RaahAsaan
The Android client connects to the same Node.js application you can open in a browser. Native Android provides speech input, spoken stop guidance and location permission handling. The server serves the Figma-based interface and stores accounts, route bookmarks, preferences, crowd reports and issue tickets in SQLite.

## Run on your Windows laptop
1. Install Node.js 24. Extract the source ZIP.
2. Open PowerShell inside the folder containing package.json. Run `npm.cmd start`.
3. Open http://localhost:3000 in Chrome or Edge. Sign up and keep the one-time recovery code. Leave the terminal open while using the app. No npm dependencies or database setup are required.
4. Try GTS Bus Station to FAST NUCES CFD. Open Route 12, save it, start navigation and advance the stops. Reopen Saved after logging in again.

## Install on Android (8.0 or newer)
1. Install Android SDK Platform Tools on the laptop. Enable USB debugging on the phone and authorize your laptop when prompted. Connect by USB.
2. From the folder containing the APK, run `adb devices`, `adb reverse tcp:3000 tcp:3000`, then `adb install -r RaahAsaan-debug.apk`. Keep the laptop server running.
3. Launch RaahAsaan. Leave the server address as `http://localhost:3000` and tap Connect. USB forwarding makes the laptop server available at the phone's localhost.
4. Once hosted, enter the public HTTPS address instead. Android Back opens the menu for changing servers. A public server removes the USB requirement. The debug APK is signed for installation and course testing.
5. Voice search needs an Android speech recognition provider. Spoken stop guidance needs an enabled text-to-speech engine. Location permission is requested when you use a location action. If you deny it, route search remains available.

## Host on Render
Create one Node Web Service from the branch containing this source. Use Node 24, build command `npm install --omit=dev`, start command `npm start`, and health check path `/api/health`. Attach a persistent disk mounted at `/var/data` and set `DATA_DIR=/var/data` and `COOKIE_SECURE=1`. Use one server instance for the SQLite database. Render supplies PORT. Enter the resulting HTTPS URL in the app. A persistent disk requires a paid Render service. A Linux VM with a persistent volume, an HTTPS reverse proxy and Node 24 can also run the same server.

## Data and behavior
- The two bidirectional sample lines and four stops live in routes.json. Stop coordinates, times, and accessibility flags are illustrative. Search evaluates direct lines between the selected stops and sorts them by scheduled sample duration.
- The map uses OpenStreetMap tiles and draws straight segments between stops. GPS shows your device position on request. The journey advances when the rider taps Next stop. Tiles need network access.
- Crowd counts reflect each rider's latest submission for a line within the past hour. Issue and support forms create database tickets. A human can review the reports table. There is no outbound email integration.
- Offline saved trips are cached on the device after sign-in. Reload works offline after the service worker has cached the app and the user has opened it online. Signing out clears this account cache. Device location is only submitted when the rider explicitly attaches it to a report.
- Password recovery uses the private code shown at signup. Resetting rotates the code and invalidates previous sessions.

## Rebuild the APK
On Linux, use JDK 17 or 21, zip, Android SDK Platform 35 and Build Tools 35.0.0. Set ANDROID_HOME to the SDK directory. Run `bash scripts/build-android.sh`. Find the signed APK in dist/. A local debug signing key is created under ~/.android on first build. Use the same key for upgrades. Use release signing before store distribution.

## Checks
Run `npm test` on Node 24. The test uses its own temporary database. On the phone, additionally verify microphone recognition, speech playback, location permission denial/grant, map tiles and offline restart with your installed Android System WebView.

## Publish the prepared branch to GitHub
The downloadable source ZIP includes RaahAsaan.bundle with the committed android-app branch. On a laptop with Git and write access to MASROOR-TECH/RaahAsaan, open PowerShell in the extracted folder and run:

```powershell
git clone https://github.com/MASROOR-TECH/RaahAsaan.git raah-repo
git -C raah-repo fetch ../RaahAsaan.bundle refs/heads/android-app:refs/heads/android-app
git -C raah-repo push -u origin android-app
```

Open a pull request from android-app to main when you want to merge the source.
