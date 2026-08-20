# Deployment Guide - Free Hosting

## Quick Overview
- **Frontend**: Deploy to Vercel (free, 1-click)
- **Backend**: Deploy to Render or Railway (free tier)
- **Database**: You need a PostgreSQL database

---

## Step 1: Push to GitHub

### Create GitHub Repository
1. Go to https://github.com/new
2. Create a new repository named `dispatch-app`
3. Do NOT initialize with README (we'll push existing code)

### Push Your Code
```bash
cd dispatch-app
git init
git add .
git commit -m "Initial commit: GoGlobal Dispatch App"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/dispatch-app.git
git push -u origin main
```

---

## Step 2: Deploy Frontend to Vercel (1 minute)

### Option A: Via GitHub (Easiest)
1. Go to https://vercel.com/new
2. Click "Import Git Repository"
3. Select your GitHub account and `dispatch-app` repo
4. Framework: **Next.js** → Change to **Vite**
5. Root Directory: `./frontend`
6. Build Command: `npm run build`
7. Output Directory: `dist`
8. Click "Deploy"
9. Your app will be live at: `https://[random-name].vercel.app`

### Environment Variables on Vercel
In the deployment settings, add:
```
VITE_API_URL=https://your-backend-url.com
```

---

## Step 3: Deploy Backend to Render (Free Tier)

### Setup
1. Go to https://render.com
2. Sign up with GitHub
3. Create "New Web Service"
4. Connect your GitHub `dispatch-app` repo
5. Configuration:
   - **Name**: `dispatch-app-backend`
   - **Root Directory**: `backend`
   - **Runtime**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `node src/server.js`
   - **Region**: Choose closest to you

### Environment Variables (Add in Render)
```
DATABASE_URL=postgresql://user:password@host:port/dbname
JWT_SECRET=your-secret-key-here
TWILIO_ACCOUNT_SID=your_account_sid
TWILIO_AUTH_TOKEN=your_auth_token
TWILIO_FROM_NUMBER=+40xxxxxxxxx
ADMIN_CONTACT_NUMBER=+40 21 xxx xxxx
FLIGHTAWARE_API_KEY=your_api_key
USE_MOCK_FLIGHT_API=true
PORT=3000
NODE_ENV=production
FRONTEND_URL=https://your-vercel-app.vercel.app
```

6. Click "Create Web Service"
7. Wait for deployment (~2 minutes)
8. Your API will be at: `https://dispatch-app-backend.onrender.com`

---

## Step 4: Set Up PostgreSQL Database (Free Option)

### Option A: Neon (Recommended - Free Tier)
1. Go to https://neon.tech
2. Sign up with GitHub
3. Create new project
4. Get your `DATABASE_URL`
5. Copy and paste into Render environment variables

### Option B: Railway
1. Go to https://railway.app
2. Sign up
3. Create new PostgreSQL database
4. Get connection string

---

## Step 5: Connect Frontend to Backend

### Update Vercel Environment
1. Go to Vercel Project Settings → Environment Variables
2. Add:
   ```
   VITE_API_URL=https://dispatch-app-backend.onrender.com
   ```

### Update Frontend Code
In `frontend/src/hooks/useSocket.js` and API calls, ensure they use:
```javascript
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';
```

---

## Your Links

Once deployed:
- **Admin Dashboard**: `https://your-app.vercel.app?admin=1`
- **Driver App**: `https://your-app.vercel.app`
- **Backend API**: `https://dispatch-app-backend.onrender.com`

### Demo Login
- Admin: admin@dispatch.app / password
- Driver: driver@dispatch.app / password

---

## Free Tier Limitations

| Service | Free Limit |
|---------|-----------|
| **Vercel** | 100 GB bandwidth/month, unlimited deployments |
| **Render** | 750 hours/month (plenty for testing) |
| **Neon** | Up to 3 databases, 3 GB storage |

For production, upgrade to paid plans.

---

## Troubleshooting

### "Vercel deployment failed"
- Check build logs in Vercel dashboard
- Ensure `frontend/dist` directory exists locally
- Run `npm run build` to test locally

### "Backend won't connect to database"
- Verify `DATABASE_URL` in Render
- Make sure IP is whitelisted (Neon does this automatically)
- Check Neon/Railway connection limits

### "Frontend can't reach backend"
- Verify `VITE_API_URL` is set correctly
- Check CORS settings in `backend/src/server.js`
- Ensure backend is running (check Render logs)

---

## Next Steps

1. Set up database migrations
2. Create admin/driver accounts
3. Configure Twilio for SMS
4. Set up flight API integration
5. Monitor and scale as needed

For more help: Check Render/Vercel/Neon documentation
