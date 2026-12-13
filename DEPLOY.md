# 🌐 Free Deployment Guide - Lydia Tuition Portal

Host your tuition portal for free using generous free tiers from Netlify, Render, and others.

## 🏗️ Recommended Free Architecture

```
┌─────────────┐      HTTPS      ┌──────────────┤      HTTPS      ┌─────────────┐
│   Netlify   │ ───────────────► │   Render   │ ───────────────► │  SQLite   │
│  (Frontend) │   Static Site    │ (Backend)  │   Node.js API    │ (Database)  │
│   FREE      │                  │   FREE     │                    │  (file)     │
└─────────────┘                  └──────────────┘                └─────────────┘
```

---

## Option 1: Render (Backend + Frontend together) - Easiest

Render can host both your Node.js backend and serve your static frontend from the same service.

### Step 1: Push code to GitHub
1. Create a GitHub repository
2. Push your project code:
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git remote add origin https://github.com/YOURUSER/lydia-tuition.git
   git push -u origin main
   ```

### Step 2: Create Render Web Service
1. Go to [render.com](https://render.com) and sign up (free)
2. Click **"New"** → **"Web Service"**
3. Connect your GitHub repo
4. Configure:
   - **Runtime**: Node
   - **Build Command**: `cd backend && npm install`
   - **Start Command**: `cd backend && npm start`
   - **Instance Type**: Free
5. Add Environment Variables (click "Add Environment Variable"):
   - `NODE_ENV` = `production`
   - `PORT` = `10000` (Render assigns port automatically, but leave default)
   - `JWT_SECRET` = `your-super-secret-random-string`
   - `FRONTEND_URL` = `https://your-app.onrender.com`

### Step 3: Deploy
Click **"Create Web Service"**. Render will:
- Install dependencies
- Initialize the SQLite database (auto-seeded with demo users)
- Start the server at `https://your-app.onrender.com`

⚠️ **Free tier limitation**: The service spins down after 15 minutes of inactivity. First request may take ~30 seconds to wake up.

---

## Option 2: Netlify (Frontend) + Render (Backend) - Best Performance

### Frontend on Netlify (Free)
1. Go to [netlify.com](https://netlify.com)
2. Drag and drop the `frontend/` folder, OR connect GitHub
3. Your site is live at `https://your-site.netlify.app`

### Backend on Render (Free)
Follow Option 1 steps above for the backend only.

### Update API URL
In `frontend/js/api.js`, change:
```js
const API_BASE = 'https://your-backend.onrender.com/api';
```

---

## Option 3: Oracle Cloud Always Free (Most Powerful - requires credit card for verification)

Oracle Cloud offers a genuinely free ARM instance with 24GB RAM - no spin-down.

1. Sign up at [oracle.com/cloud/free](https://www.oracle.com/cloud/free/)
2. Create a VM instance (Canonical Ubuntu)
3. SSH in and install Node.js
4. Clone your repo, run `npm install`, `npm start`
5. Set up a reverse proxy (Nginx) or use a process manager (PM2)

---

## 🗄️ Database: SQLite vs PostgreSQL

### SQLite (Default - Already Configured)
- ✅ Zero configuration
- ✅ File-based, included in deployment
- ❌ File resets on redeploy (Render free tier ephemeral filesystem)
- ❌ Not suitable for high concurrent writes

**For production data persistence, switch to PostgreSQL:**

1. Create a free PostgreSQL database on [Render](https://render.com) or [Supabase](https://supabase.com)
2. Update `backend/src/config/db.js` to use `pg` instead of `sqlite3`
3. Update `backend/.env` with your PostgreSQL connection string

---

## 🔧 Environment Variables for Production

Create a `.env` in `backend/`:

```env
PORT=5000
NODE_ENV=production
JWT_SECRET=your-long-random-secret-here-change-this
JWT_EXPIRES_IN=7d
DB_PATH=./database.sqlite
FRONTEND_URL=https://your-frontend.netlify.app
```

---

## 📱 Access URLs After Deployment

| Page | URL |
|------|-----|
| Landing Page | `https://your-app.onrender.com/` |
| Student Login | `https://your-app.onrender.com/login/student-login.html` |
| Teacher Login | `https://your-app.onrender.com/login/teacher-login.html` |
| Parent Login | `https://your-app.onrender.com/login/parent-login.html` |
| Admin Login | `https://your-app.onrender.com/login/admin-login.html` |
| API Health | `https://your-app.onrender.com/api/health` |

---

## ✅ Pre-Deployment Checklist

- [ ] Change `JWT_SECRET` in `.env` (never commit real secrets)
- [ ] Test all 4 login types locally
- [ ] Verify topics, homework, doubts, notifications work
- [ ] Push code to GitHub
- [ ] Deploy backend to Render
- [ ] Update `API_BASE` in `frontend/js/api.js` if using separate frontend
- [ ] Test on mobile devices (responsive design included)

---

## 🆘 Troubleshooting

| Issue | Solution |
|-------|----------|
| App spins down (Render free) | Normal behavior. First request wakes it up. |
| CORS errors | Set `FRONTEND_URL` env var to your frontend domain |
| Database resets | SQLite file is ephemeral on Render free tier. Use PostgreSQL for persistence. |
| Login fails | Ensure DOB format is `YYYY-MM-DD` |
| 500 errors | Check Render logs dashboard |

---

## 💰 Cost Summary

| Service | Free Tier | Paid (if needed) |
|---------|-----------|------------------|
| Render Web Service | ✅ Free (spin-down) | $7/mo (always-on) |
| Netlify Hosting | ✅ Free | $19/mo (Pro) |
| SQLite Database | ✅ Free (file) | N/A |
| PostgreSQL (Render) | ✅ Free (limited) | $7/mo |

**Total monthly cost: $0** with free tiers.
