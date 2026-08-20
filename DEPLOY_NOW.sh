#!/bin/bash
# GoGlobal Dispatch - Deployment Script
# This script prepares your code for pushing to GitHub

echo "🚀 GoGlobal Dispatch - Deployment Setup"
echo "=========================================="
echo ""

# Step 1: Confirm git is ready
echo "✅ Step 1: Git Repository Ready"
echo "   Local repository initialized and committed"
echo ""

# Step 2: GitHub Instructions
echo "📝 Step 2: Create GitHub Repository"
echo "   1. Go to: https://github.com/new"
echo "   2. Repository name: dispatch-app"
echo "   3. Description: GoGlobal Dispatch - Fleet Management System"
echo "   4. Make it PUBLIC (easier for Vercel/Render integration)"
echo "   5. Click 'Create repository'"
echo ""

# Step 3: Push commands
echo "⬆️  Step 3: Push to GitHub"
echo "   Run these commands in your terminal:"
echo ""
echo "   git branch -M main"
echo "   git remote add origin https://github.com/YOUR_USERNAME/dispatch-app.git"
echo "   git push -u origin main"
echo ""

# Step 4: Vercel
echo "🚀 Step 4: Deploy Frontend to Vercel"
echo "   1. Go to: https://vercel.com/new"
echo "   2. Click 'Import Git Repository'"
echo "   3. Sign in with GitHub"
echo "   4. Select 'dispatch-app' repo"
echo "   5. Framework: Vite"
echo "   6. Root Directory: ./frontend"
echo "   7. Build Command: npm run build"
echo "   8. Output Directory: dist"
echo "   9. Click 'Deploy'"
echo "   ✅ You'll get a URL like: https://dispatch-app.vercel.app"
echo ""

# Step 5: Neon Database
echo "🗄️  Step 5: Create Database (Neon)"
echo "   1. Go to: https://neon.tech"
echo "   2. Sign up with GitHub"
echo "   3. Create new project"
echo "   4. Copy the CONNECTION STRING (DATABASE_URL)"
echo "   ✅ You'll have a connection string"
echo ""

# Step 6: Render
echo "🔧 Step 6: Deploy Backend to Render"
echo "   1. Go to: https://render.com"
echo "   2. Sign up with GitHub"
echo "   3. Click 'New +'  →  'Web Service'"
echo "   4. Connect repository: dispatch-app"
echo "   5. Configuration:"
echo "      - Name: dispatch-app-backend"
echo "      - Root Directory: backend"
echo "      - Runtime: Node"
echo "      - Build Command: npm install"
echo "      - Start Command: node src/server.js"
echo "   6. Environment Variables (Add these):"
echo "      DATABASE_URL=[copy from Neon]"
echo "      JWT_SECRET=your-secret-key-here"
echo "      FRONTEND_URL=https://dispatch-app.vercel.app"
echo "      PORT=3000"
echo "      NODE_ENV=production"
echo "      USE_MOCK_FLIGHT_API=true"
echo "   7. Click 'Create Web Service'"
echo "   ✅ You'll get a URL like: https://dispatch-app-backend.onrender.com"
echo ""

# Step 7: Final Step
echo "🔗 Step 7: Connect Frontend to Backend"
echo "   1. Go back to Vercel project"
echo "   2. Settings → Environment Variables"
echo "   3. Add: VITE_API_URL=https://dispatch-app-backend.onrender.com"
echo "   4. Redeploy (should happen automatically)"
echo ""

# Success
echo "✨ You're Done!"
echo "=========================================="
echo "Admin Dashboard:  https://dispatch-app.vercel.app"
echo "Admin Login:      admin@dispatch.app / password"
echo "Driver Login:     driver@dispatch.app / password"
echo ""
echo "⏱️  Total time: 15-20 minutes"
