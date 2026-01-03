# 🚀 Deployment Guide for Slotly

This guide will walk you through pushing your project to GitHub and deploying it to Firebase.

## Part 1: Push to GitHub

### Step 1: Create a GitHub Repository

1. Go to [GitHub](https://github.com) and log in
2. Click the **+** icon in the top right → **New repository**
3. Fill in the details:
   - **Repository name**: `Slotly` (or your preferred name)
   - **Description**: "A minimal slot management app with real-time updates and push notifications"
   - **Visibility**: Choose Public or Private
   - **DO NOT** initialize with README, .gitignore, or license (we already have these)
4. Click **Create repository**

### Step 2: Connect Local Repository to GitHub

After creating the repository, GitHub will show you commands. Run these in your terminal:

```powershell
# Add the remote repository (replace YOUR_USERNAME with your GitHub username)
git remote add origin https://github.com/YOUR_USERNAME/Slotly.git

# Verify the remote was added
git remote -v

# Commit your files
git commit -m "Initial commit: Slotly slot management app"

# Push to GitHub
git push -u origin main
```

> **Note**: If your default branch is `master` instead of `main`, use:
> ```powershell
> git branch -M main
> git push -u origin main
> ```

### Step 3: Verify on GitHub

Go to `https://github.com/YOUR_USERNAME/Slotly` and verify all your files are there!

---

## Part 2: Deploy to Firebase

### Prerequisites

Before deploying, ensure you have:
- ✅ A Firebase project created
- ✅ Firebase CLI installed (`npm install -g firebase-tools`)
- ✅ Logged into Firebase (`firebase login`)

### Step 1: Check Firebase Configuration

Verify your Firebase project is initialized:

```powershell
# Check current Firebase project
firebase projects:list

# If not initialized, run:
firebase use --add
# Then select your Firebase project
```

### Step 2: Configure Firebase Settings

**IMPORTANT**: Before deploying, you need to update the Firebase configuration in your code:

#### Files to Update:

1. **`public/app.js`** (lines 1-9) - Add your Firebase config
2. **`public/firebase-messaging-sw.js`** (lines 5-12) - Add the same config
3. **`public/app.js`** (line 19) - Add your VAPID key
4. **`public/app.js`** (line 61) - Update Cloud Function URL
5. **`public/admin.html`** (line 192) - Update Cloud Function URL

Get these values from:
- Firebase Console → Project Settings → General → Your apps → Web app
- Firebase Console → Project Settings → Cloud Messaging → Web Push certificates

### Step 3: Set Admin Key

Set a secret admin key for pairing code generation:

```powershell
firebase functions:config:set admin.key="YOUR_SECRET_ADMIN_KEY"
```

Replace `YOUR_SECRET_ADMIN_KEY` with a strong random string (use a password generator).

### Step 4: Install Function Dependencies

```powershell
cd functions
npm install
cd ..
```

### Step 5: Deploy to Firebase

Deploy everything at once:

```powershell
firebase deploy
```

Or deploy individually:

```powershell
# Deploy database rules
firebase deploy --only database

# Deploy Cloud Functions
firebase deploy --only functions

# Deploy hosting (web app)
firebase deploy --only hosting
```

### Step 6: Access Your Deployed App

After successful deployment, Firebase will provide URLs:

- **Main app**: `https://YOUR_PROJECT_ID.web.app`
- **Admin page**: `https://YOUR_PROJECT_ID.web.app/admin.html`

---

## Quick Deploy Commands

For future updates, use these npm scripts:

```powershell
# Deploy everything
npm run deploy

# Deploy only hosting
npm run deploy:hosting

# Deploy only functions
npm run deploy:functions

# Deploy only database rules
npm run deploy:database
```

---

## Troubleshooting

### Git Push Issues

**Error: "remote origin already exists"**
```powershell
git remote remove origin
git remote add origin https://github.com/YOUR_USERNAME/Slotly.git
```

**Error: "failed to push some refs"**
```powershell
git pull origin main --rebase
git push -u origin main
```

### Firebase Deploy Issues

**Error: "No project active"**
```powershell
firebase use --add
# Select your project from the list
```

**Error: "Functions deployment failed"**
```powershell
# Check Node.js version (needs 18+)
node --version

# Reinstall dependencies
cd functions
rm -rf node_modules package-lock.json
npm install
cd ..
firebase deploy --only functions
```

**Error: "Permission denied"**
```powershell
# Re-login to Firebase
firebase login --reauth
```

---

## Next Steps After Deployment

1. ✅ Test the deployed app at your Firebase URL
2. ✅ Generate pairing codes via the admin page
3. ✅ Test push notifications (requires HTTPS)
4. ✅ Share the app URL with your team
5. ✅ Set up a custom domain (optional) in Firebase Console → Hosting

---

## Continuous Deployment

To automate deployments:

1. **GitHub Actions** - Set up CI/CD with Firebase
2. **Firebase Hosting GitHub Integration** - Auto-deploy on push

See [Firebase Hosting GitHub Integration](https://firebase.google.com/docs/hosting/github-integration) for setup instructions.

---

**🎉 You're all set! Your Slotly app is now on GitHub and deployed to Firebase!**
