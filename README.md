# 🎰 Slotly

A minimal, dark-mode-first single-page web app where a tiny private group can create unlimited named slots, claim/release them in real time, and receive browser push notifications when a slot they care about changes state.

Built with Firebase Realtime Database and Firebase Cloud Messaging (FCM).

**[🌐 Live Demo](https://slotly-b721.web.app)** — invite-only functionality may require a pairing code.

## Features

- ✨ **Real-time slot management** - Create, claim, and release slots instantly
- 🔔 **Push notifications** - Get notified when slots you're watching become available
- 🔐 **Secure pairing codes** - Invite-only access via short QR or manual codes
- 🌙 **Dark mode first** - Beautiful dark UI with light mode toggle
- 📱 **Fully responsive** - Works seamlessly on mobile and desktop
- 🚀 **No authentication required** - Simple session-based access with localStorage

## Project Structure

```
Slotly/
├── public/
│   ├── index.html              # Main app UI
│   ├── app.js                  # Client-side logic
│   ├── admin.html              # Admin page for generating pairing codes
│   └── firebase-messaging-sw.js # Service worker for push notifications
├── functions/
│   ├── index.js                # Cloud Functions
│   └── package.json            # Functions dependencies
├── database.rules.json         # Realtime Database security rules
├── firebase.json               # Firebase configuration
├── package.json                # Project dependencies
└── README.md                   # This file
```

## Setup Instructions

### Prerequisites

- Node.js 18+ installed
- Firebase account (free tier works fine)
- A code editor (VS Code recommended)

### 1. Create Firebase Project

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Click "Add project" and follow the setup wizard
3. Enable **Realtime Database** (start in test mode, we'll secure it later)
4. Enable **Cloud Messaging** for push notifications

### 2. Get Firebase Configuration

1. In Firebase Console, go to Project Settings (gear icon)
2. Scroll to "Your apps" and click the web icon (`</>`)
3. Register your app with a nickname (e.g., "Slotly Web")
4. Copy the Firebase configuration object

### 3. Configure the App

**Update `public/app.js`** (lines 1-9):
```javascript
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  databaseURL: "https://YOUR_PROJECT_ID-default-rtdb.firebaseio.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};
```

**Update `public/firebase-messaging-sw.js`** (lines 5-12) with the same config.

### 4. Get VAPID Key for Push Notifications

1. In Firebase Console, go to Project Settings → Cloud Messaging
2. Scroll to "Web Push certificates"
3. Click "Generate key pair" to get your VAPID key
4. Copy the key

**Update `public/app.js`** (line 19):
```javascript
messaging.vapidKey = "YOUR_VAPID_KEY";
```

### 5. Update Cloud Function URLs

**In `public/app.js`** (line 61):
```javascript
const response = await fetch(`https://YOUR_REGION-YOUR_PROJECT_ID.cloudfunctions.net/redeemPairingCode`, {
```

**In `public/admin.html`** (line 192):
```javascript
const FUNCTION_URL = 'https://YOUR_REGION-YOUR_PROJECT_ID.cloudfunctions.net/createPairingCode';
```

Replace:
- `YOUR_REGION` with your Firebase region (e.g., `us-central1`)
- `YOUR_PROJECT_ID` with your Firebase project ID

### 6. Install Dependencies

```powershell
# Install Firebase CLI globally
npm install -g firebase-tools

# Login to Firebase
firebase login

# Initialize Firebase in your project directory
cd d:\Slotly
firebase init

# Select:
# - Realtime Database
# - Functions
# - Hosting
# Use existing project and select your Firebase project
# Accept defaults or use existing files

# Install function dependencies
cd functions
npm install

# Return to root
cd ..
```

### 7. Set Admin Key for Pairing Code Generation

```powershell
firebase functions:config:set admin.key="YOUR_SECRET_ADMIN_KEY"
```

Choose a strong random string for `YOUR_SECRET_ADMIN_KEY` (e.g., use a password generator).

### 8. Deploy to Firebase

```powershell
# Deploy everything
firebase deploy

# Or deploy individually:
firebase deploy --only database   # Deploy security rules
firebase deploy --only functions  # Deploy Cloud Functions
firebase deploy --only hosting    # Deploy web app
```

### 9. Access Your App

After deployment, Firebase will provide a hosting URL:
```
https://YOUR_PROJECT_ID.web.app
```

Or for custom domains:
```
https://YOUR_PROJECT_ID.firebaseapp.com
```

## Usage

### For Admins: Generate Pairing Codes

1. Open `https://YOUR_PROJECT_ID.web.app/admin.html`
2. Enter your admin key (the one you set with `functions:config:set`)
3. Click "Generate Pairing Code"
4. Share the code or QR code with new users

**Pairing codes:**
- 6 characters (e.g., `ABC123`)
- Valid for 7 days
- Single-use only
- Can optionally specify a custom invite code (user's display name)

### For Users: Join with Pairing Code

1. Open `https://YOUR_PROJECT_ID.web.app`
2. Enter the pairing code you received
3. Optionally add a device label
4. Click "Connect"
5. Allow notifications when prompted (for push alerts)

### Managing Slots

**Create a slot:**
- Click the floating `+` button
- Enter a slot name (e.g., "Parking Spot A")
- Click "Create"

**Take a slot:**
- Click "Take Slot" on any free slot
- The slot shows as "IN USE" with your name

**Release a slot:**
- Click "Release Slot" on slots you've taken
- Others will be notified if they're watching

**Watch a slot:**
- Click "Ping me" on any slot you don't own
- You'll get a push notification when it becomes free
- Click "Pinged" to stop watching

## Local Development

Run the app locally with Firebase emulators:

```powershell
# Start emulators (database + functions + hosting)
firebase emulators:start

# Access local app at:
# http://localhost:5000
```

**Note:** Push notifications require HTTPS, so they won't work in local emulators. Deploy to Firebase Hosting to test notifications.

## Security Notes

### Database Rules

The included `database.rules.json` implements basic security:

- **Slots:** Anyone can read, but writes require a valid `sessionToken`
- **Sessions:** Not publicly readable (managed by Cloud Functions)
- **Pairing Codes:** Not publicly accessible (admin-only via Cloud Functions)
- **Tokens:** Users can write their own FCM tokens

### Production Hardening

For production use, consider:

1. **Rate limiting** on Cloud Functions to prevent abuse
2. **IP whitelisting** for admin endpoints
3. **Better admin authentication** (Firebase Auth, OAuth)
4. **Audit logging** for pairing code generation
5. **Automatic session expiry** (e.g., 30 days)
6. **HTTPS-only** enforcement

## Troubleshooting

### Push notifications not working

1. Ensure you're accessing the app via HTTPS (not localhost)
2. Check that you've set the correct VAPID key
3. Verify notification permissions are granted in browser
4. Check browser console for errors
5. Test with `firebase deploy --only hosting` (emulators don't support FCM)

### "Invalid pairing code" error

1. Verify the code was generated recently (expires after 7 days)
2. Ensure the code hasn't been used already (single-use only)
3. Check that admin key is set correctly in Firebase Functions config
4. Review Cloud Function logs: `firebase functions:log`

### Realtime updates not working

1. Check database rules are deployed: `firebase deploy --only database`
2. Verify Firebase config is correct in both `app.js` and `firebase-messaging-sw.js`
3. Check browser console for connection errors
4. Ensure `databaseURL` includes your project's database region

### Cloud Functions not deploying

1. Ensure Node.js 18+ is installed
2. Run `npm install` in the `functions/` directory
3. Check `functions/package.json` has correct dependencies
4. Review deployment logs for specific errors

## Architecture

### Frontend (Vanilla JS)

- **index.html** - Single-page app with Tailwind CSS
- **app.js** - Firebase SDK, realtime listeners, UI updates
- **firebase-messaging-sw.js** - Service worker for background notifications

### Backend (Firebase)

- **Realtime Database** - Stores slots, sessions, pairing codes, tokens
- **Cloud Functions:**
  - `redeemPairingCode` - Validates codes and creates sessions
  - `onSlotStateChanged` - Triggers on slot release, sends FCM messages
  - `createPairingCode` - Admin endpoint to generate new codes

### Data Model

```
/slots
  /{slotId}
    name: "Parking Spot A"
    takenBy: "BraveTiger42" | null
    takenAt: 1234567890 | null
    createdBy: "SwiftEagle99"
    createdAt: 1234567890
    sessionToken: "abc123..."
    notifyList:
      /{fcmToken}: true

/sessions
  /{sessionToken}
    inviteCode: "BraveTiger42"
    deviceLabel: "My Phone"
    createdAt: 1234567890
    pairCode: "ABC123"

/pairingCodes
  /{pairCode}
    inviteCode: "BraveTiger42"
    createdAt: 1234567890
    used: true | false
    usedAt: 1234567890 | null
    sessionToken: "abc123..." | null

/tokens
  /{inviteCode}: "fcm-token-string"
```

## Customization

### Change Theme Colors

Edit CSS variables in `public/index.html` (lines 9-20):

```css
:root {
    --accent: #8b5cf6;  /* Purple */
    --success: #10b981; /* Green */
    --danger: #ef4444;  /* Red */
}
```

### Adjust Code Expiry

Edit `functions/index.js` (line 43):

```javascript
const expiryTime = 7 * 24 * 60 * 60 * 1000; // 7 days
```

### Customize Invite Code Format

Edit `generateInviteCode()` in `functions/index.js` (lines 186-193).

## License

MIT License - feel free to use and modify for your needs.

## Support

For issues or questions:
1. Check the troubleshooting section above
2. Review Firebase Console logs
3. Check browser console for client-side errors
4. Review Cloud Function logs: `firebase functions:log`

---

**Built with ❤️ using Firebase, Tailwind CSS, and Vanilla JavaScript**
