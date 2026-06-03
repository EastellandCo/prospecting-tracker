# Prospecting Tracker — Deployment Guide

## What you need (both free)
- **Supabase** — the database (supabase.com)
- **Vercel** — hosts the app (vercel.com)

---

## Step 1 — Create your Supabase database

1. Go to **supabase.com** → Sign up → New project
2. Give it a name (e.g. "prospecting-tracker"), set a password, pick a region close to Australia
3. Wait ~2 minutes for it to spin up
4. Go to **SQL Editor** (left sidebar) and paste this:

```sql
-- Associates table
create table associates (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  agent       text not null,
  initials    text,
  color       text default '#C8A96E',
  start_date  date not null default current_date,
  targets     jsonb default '{"calls":40,"appts":5,"connections":10}',
  created_at  timestamptz default now()
);

-- Daily logs table
create table logs (
  id           uuid primary key default gen_random_uuid(),
  associate_id uuid references associates(id) on delete cascade,
  date         date not null,
  calls        integer default 0,
  appts        integer default 0,
  connections  integer default 0,
  mood         text default '',
  note         text default '',
  created_at   timestamptz default now(),
  unique(associate_id, date)
);

-- Allow public read/write (no login required — anyone with the link can use it)
alter table associates enable row level security;
alter table logs enable row level security;

create policy "public_all" on associates for all using (true) with check (true);
create policy "public_all" on logs for all using (true) with check (true);
```

5. Click **Run** — you should see "Success"

---

## Step 2 — Get your Supabase keys

1. In Supabase, go to **Project Settings → API**
2. Copy:
   - **Project URL** (looks like `https://xxxx.supabase.co`)
   - **anon public** key (long string starting with `eyJ...`)

3. Open the file `src/supabase.js` and replace:
   ```
   YOUR_SUPABASE_URL   →  paste your Project URL
   YOUR_SUPABASE_ANON  →  paste your anon key
   ```

---

## Step 3 — Deploy to Vercel

1. Go to **github.com** → Sign up (free) → New repository → name it `prospecting-tracker`
2. Upload all these files to the repository (drag and drop works)
3. Go to **vercel.com** → Sign up with GitHub → New Project → import your repository
4. Click **Deploy** — Vercel builds it automatically
5. You get a URL like `prospecting-tracker.vercel.app`

---

## Step 4 — Share with your team

Send that Vercel URL to your associates. That's it.

- Works on any phone or laptop browser
- iPhone: Safari → Share → Add to Home Screen (looks like an app)
- Android: Chrome → Share → Add to Home Screen
- All data is live and shared — everyone sees the same numbers

---

## Updating the app later

If you want to make changes, edit the files and push to GitHub — Vercel auto-deploys in ~1 minute.

---

## Need help?

The two trickiest steps are pasting the SQL (Step 1) and adding the keys (Step 2).
If you get stuck on either, take a screenshot and share it — easy to fix.
