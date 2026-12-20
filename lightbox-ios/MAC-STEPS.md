# Lightbox on the phones: steps on the Mac

Do these in Terminal, in your local copy of the `stevenhester-com` repo. You need Xcode signed in to team
7FR35W6Q64 and XcodeGen (`brew install xcodegen`). Both are already set up on this Mac from the earlier builds.

## 1. Get the latest

```bash
git pull
```

## 2. Your phone, by cable

1. Plug your iPhone in, unlock it, and tap **Trust** if it asks.
2. List the devices, and copy your iPhone's **Identifier**:

   ```bash
   xcrun devicectl list devices
   ```

3. Build and install it without opening it. Always pass the ID: with no ID the script picks the first paired iPhone,
   which on this Mac is Erin's.

   ```bash
   NOLAUNCH=1 lightbox-ios/install.sh <your-identifier>
   ```

   Leave out `NOLAUNCH=1` if you want it to open when it's done. If it stops with errors, paste them to Claude.

**Quickest way to Erin's phone:** if her phone is with you, do the same with her phone plugged in and her Identifier.
That works today; TestFlight below is for when her phone isn't nearby.

## 3. Erin's phone, by TestFlight

### Once: create the app in App Store Connect

1. Go to appstoreconnect.apple.com → **Apps** → **+** → **New App**.
2. Platform **iOS**, name **Lightbox** (if the name is taken, try something like "Lightbox: Stained Glass"),
   primary language English, bundle ID **com.stevenhester.lightbox**, SKU `lightbox`, full access.
   The bundle ID should already be in the list from the cable installs. If it isn't, add it at
   developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → **+** → App IDs.

### Each build: archive and upload

1. Make the project and open it:

   ```bash
   cd lightbox-ios && xcodegen generate && open Lightbox.xcodeproj
   ```

2. In Xcode's toolbar, set the run destination to **Any iOS Device (arm64)**.
3. **Product → Archive**. When it finishes, the Organizer window opens.
4. Select the new archive → **Distribute App** → **App Store Connect** (it may be called "TestFlight & App Store")
   → **Upload**, and accept the defaults.
5. Wait for Apple to process it, usually 5 to 30 minutes; you get an email. The encryption question is already
   answered in the project, so no compliance prompt should appear.

### Once: add Erin as a tester

Internal testing has no Apple review, so it is fastest:

1. App Store Connect → **Users and Access** → **+**: add Erin with the email of her Apple ID, role
   **Customer Support** (any role works). She accepts the email invite.
2. Your app → **TestFlight** tab → **Internal Testing** → **+** to make a group (say "Family"), turn on
   **automatic distribution**, and add Erin to it.
3. On her phone, Erin installs the **TestFlight** app from the App Store, opens the invite, and taps **Install**.
   Lightbox appears on her home screen; she doesn't have to open it.

### Later builds

Raise `CURRENT_PROJECT_VERSION` in `lightbox-ios/project.yml` (17 now; use 18, 19, …), then run step 3's
"Each build" again. With automatic distribution on, Erin's TestFlight updates by itself.
