# Quick Deployment Checklist

## ✅ Ready to Deploy!

Your dispatch app is ready for free deployment. Follow this checklist:

### Step 1: Push to GitHub (5 minutes)
- [ ] Create GitHub account at https://github.com
- [ ] Create new repository: https://github.com/new
- [ ] Name it: `dispatch-app`
- [ ] Run commands:
```bash
git init
git add .
git commit -m "Initial commit: GoGlobal Dispatch"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/dispatch-app.git
git push -u origin main
```

### Step 2: Deploy Frontend to Vercel (2 minutes)
- [ ] Go to https://vercel.com/new
- [ ] Click "Import Git Repository"
- [ ] Select your `dispatch-app` repo
- [ ] Framework: Vite
- [ ] Root Directory: `frontend`
- [ ] Build: `npm run build`
- [ ] Output: `dist`
- [ ] Click "Deploy"
- [ ] **Your Frontend URL**: `https://[name].vercel.app`

### Step 3: Create Database (3 minutes)
- [ ] Go to https://neon.tech
- [ ] Sign up with GitHub
- [ ] Create new database
- [ ] Copy `DATABASE_URL` connection string

### Step 4: Deploy Backend to Render (5 minutes)
- [ ] Go to https://render.com
- [ ] Sign up with GitHub
- [ ] Create "New Web Service"
- [ ] Select `dispatch-app` repo
- [ ] Root: `backend`
- [ ] Build: `npm install`
- [ ] Start: `node src/server.js`
- [ ] Add Environment Variables:
  ```
  DATABASE_URL=[your Neon connection string]
  JWT_SECRET=your-secret-key-here
  FRONTEND_URL=https://[your-vercel-app].vercel.app
  PORT=3000
  NODE_ENV=production
  USE_MOCK_FLIGHT_API=true
  TWILIO_ACCOUNT_SID=[if you have one]
  TWILIO_AUTH_TOKEN=[if you have one]
  TWILIO_FROM_NUMBER=[if you have one]
  ```
- [ ] Click "Create Web Service"
- [ ] **Your Backend URL**: `https://dispatch-app-backend.onrender.com`

### Step 5: Connect Frontend to Backend (1 minute)
- [ ] Go to Vercel Project → Settings → Environment Variables
- [ ] Add: `VITE_API_URL=https://dispatch-app-backend.onrender.com`
- [ ] Redeploy Vercel

### Step 6: Access Your App! ✨
- [ ] **Frontend**: https://[your-app].vercel.app
- [ ] **Admin Login**: admin@goglobal.com / password
- [ ] **Driver Login**: driver@goglobal.com / password

---

## 📱 On Your Phone
1. Open your Frontend URL in browser
2. Login with demo credentials
3. For admin: See dashboard and schedule
4. For driver: See trip details

**Optional**: Click "Install" to add to home screen (looks like a native app!)

---

## ⚠️ Important Notes

### Free Tier Limitations
- Vercel: 100 GB bandwidth/month (plenty for testing)
- Render: 750 hours/month (always running)
- Neon: 3 GB storage, 1 free database

### What's NOT Included
- Email/SMS notifications (need Twilio API)
- Real flight data (mocked for testing)
- Production database backups

### Before Going Live
1. Change all demo passwords
2. Set strong `JWT_SECRET`
3. Update `FRONTEND_URL` in backend
4. Test driver and admin flows
5. Upgrade to paid plans for production

---

## Estimated Total Time: 15-20 minutes ⏱️

---

## Troubleshooting

### Vercel deployment fails
```bash
# Test locally first
cd frontend
npm run build
ls dist/  # Should show index.html
```

### Backend can't find database
- Check Neon connection string is correct
- Make sure IP whitelist is enabled
- Test connection locally

### Frontend can't reach backend
- Verify `VITE_API_URL` is set in Vercel
- Check backend is running (green status in Render)
- Check CORS in `backend/src/server.js`

### Still stuck?
1. Check the [DEPLOYMENT_FREE.md](./DEPLOYMENT_FREE.md) guide
2. Look at Vercel/Render logs
3. Read service documentation

---

## 🎉 Success!

Once deployed, you'll have:
- ✅ Live admin dashboard
- ✅ Live driver app  
- ✅ Real-time WebSocket updates
- ✅ Mobile-ready interface
- ✅ English & Romanian support
- ✅ All running for FREE

Share your admin dashboard URL with yourself or team!
