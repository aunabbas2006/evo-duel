# Evo-Duel Deployment Guide

## Frontend (Vercel) ✅

Your Next.js frontend auto-deploys to Vercel whenever you push to the `main` branch on GitHub.

**URL**: `https://evo-duel.vercel.app` (or your custom domain)

---

## Backend (Render.com - Free Tier)

### Step 1: Create Render Account
1. Go to [render.com](https://render.com)
2. Sign up with GitHub account

### Step 2: Create Web Service
1. Click **New +** → **Web Service**
2. Connect your GitHub repo (`aunabbas2006/evo-duel`)
3. Configure:
   - **Name**: `evo-duel-backend`
   - **Root Directory**: `apps/backend`
   - **Environment**: `Node`
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm run start`
   - **Plan**: Free (or Paid for better uptime)

### Step 3: Set Environment Variables

In Render dashboard, go to **Environment** and add:

```
PORT=3001
NODE_ENV=production
FRONTEND_URL=https://evo-duel.vercel.app
DATABASE_URL=<your-supabase-pooler-url>
DIRECT_URL=<your-supabase-direct-url>
REDIS_URL=redis://localhost:6379
JWT_SECRET=<generate-a-strong-random-string>
ADMIN_PASSWORD=<change-this-to-something-secure>
```

**For DATABASE_URL & DIRECT_URL**, copy from your Supabase project:
- Settings → Database → Connection Pooling (pgbouncer - port 6543)
- Settings → Database → Direct Connection (port 5432)

### Step 4: Deploy
- Click **Deploy**
- Render builds and deploys automatically
- You'll get a URL like: `https://evo-duel-backend.onrender.com`

### Step 5: Update Frontend

Update `apps/frontend/.env.local`:
```
NEXT_PUBLIC_BACKEND_URL=https://evo-duel-backend.onrender.com
```

Then push to GitHub (auto-redeploy).

---

## Database (Supabase) ✅

Already configured. Run remaining migrations:

```bash
# In Supabase SQL Editor, run:
ALTER TABLE opponents DROP COLUMN IF EXISTS wins CASCADE;
ALTER TABLE opponents DROP COLUMN IF EXISTS losses CASCADE;
```

---

## Production Checklist

- [ ] Frontend deployed to Vercel
- [ ] Backend deployed to Render
- [ ] Supabase migrations completed
- [ ] Environment variables set correctly
- [ ] Socket.io connection working (test in browser)
- [ ] Login/registration working
- [ ] Per-player opponents initializing
- [ ] High scores persisting across games

---

## Notes

- **Free tier limits**: Render spins down after 15 min of inactivity (plan for ~10s startup on next request)
- **Socket.io**: Works fine on Render with websocket transport
- **Scaling**: Upgrade to Starter/Pro plan if needed
- **Logs**: Check Render dashboard → Logs if backend has issues

---

## Testing After Deployment

1. Visit `https://evo-duel.vercel.app`
2. Register a new account
3. Play a game against an opponent
4. Verify socket connection & game state syncing
5. Check that kills are tracked
6. Log out and log back in to verify persistence
