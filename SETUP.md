# Azoron's Tome: setup guide (GitHub Desktop + GitHub Pages + Supabase)

Repository name: `AzoronsTome`   |   Supabase project: `Azoron's Tome`
Your Supabase URL and publishable key are already filled in `config.js`. The publishable key is **meant to be public**: it can only do what the
security rules in the SQL file allow. Never use a key that starts with `sb_secret_` (or a `service_role` key) anywhere in this project.

## How access works (no accounts for visitors)
1. The site signs in **anonymously** (no email, no password). Supabase gives that browser a private ID.
2. The first time, the site creates a **vault** for you and shows a **recovery key**. The vault holds your entries (characters, bots, pictures, themes, order).
3. Row Level Security means a browser can only **read** rows of a vault it belongs to. People who are not signed in can do nothing.
4. Browsers cannot insert, update or delete table rows directly. Saving goes through four checked functions that verify membership of the vault.
5. A new device, or a browser with cleared data, joins your vault with the recovery key (stored on the server only as a hash).

## Part 0: Find a backup file
- Look in your Downloads folder for `qadistu-backup-….json` (and `qadistu-images-….json`).
- No file? The old claude.ai page of the site still has your data: **💾 Data & backup → Export backup (JSON)** and **Export images only**.
- IMPORTANT: GitHub Pages (free) needs a **public** repository. Never put backup files in the repository. The `.gitignore` already blocks `qadistu-*.json`.

## Part 1: Supabase (about 10 minutes)
1. Open your project **Azoron's Tome** at supabase.com. Check under **Project Settings → API** that the **Project URL** is the one in `config.js`
   (`https://ldslluajaktiommhkiep.supabase.co`). If it differs, edit `config.js` and paste your URL and your **publishable** key.
2. **Authentication → Sign In / Providers**: switch **Allow anonymous sign-ins** on → **Save**.
3. **SQL Editor → + New query**: paste everything from `supabase/migrations/001_init.sql` → **Run**. Expect "Success. No rows returned". It is safe to run twice.
4. New query → paste `supabase/verify.sql` → **Run**. Expect: all tables `rls_enabled = true`; only `SELECT` on `vault_docs` and `vault_members` for `authenticated`; nothing for `anon`;
   policies `member_read` and `own_membership`.

## Part 2: GitHub Desktop
1. **File → New repository**: name `AzoronsTome`, choose a folder, **Create repository**. (Repository already exists? Use **File → Clone repository** instead.)
2. Unzip `qadistu-site.zip` and copy everything inside (including the hidden `.nojekyll` and `.gitignore`, and the `supabase` folder) into the repository folder.
3. In GitHub Desktop: summary `Add website` → **Commit to main** → **Publish repository**. **Untick "Keep this code private"** (GitHub Pages on a free account needs a public repository). Your data is not in the repository, it lives in Supabase.

## Part 3: GitHub Pages (the website)
1. On github.com open the repository `AzoronsTome` → **Settings → Pages**.
2. **Source: Deploy from a branch**, **Branch: main**, folder **/ (root)** → **Save**.
3. Wait 1 to 2 minutes. The page shows your address: `https://YOUR-USERNAME.github.io/AzoronsTome/`. Open it.
4. Every later change: edit files, then in GitHub Desktop **Commit to main** and **Push origin**. The site updates after about a minute (hard refresh with Ctrl+F5 / Cmd+Shift+R if you still see the old one).

## Part 4: First start and migration of your entries (non-destructive)
1. Open your address. Bottom left you should see **✓ Saved to cloud**.
2. A window shows your **recovery key**. Write it down or store it in a password manager. Close the window.
3. **💾 Data & backup → Choose file** → pick your backup, keep **Merge**, press **Import**. Do the same with the images file if you have one. Merge only adds what is missing.
4. Supabase **Table Editor → vault_docs** now shows your data.
5. Test recovery: open the address in a private window, press **💾 Data & backup**, paste the key under "Open my data on this device", press **Connect**.
6. Press **Export backup** now and then and keep the file safely on your computer (not in the repository).
7. You can change the page title in **🎨 Theme** (for example to "Azoron's Tome"), separately for the D&D page and the bots page.

## What the status pill means
- ✓ Saved to cloud: everything is stored.
- ⟳ Syncing / waiting: changes are being sent.
- ⚠ Offline: changes are safe on this device and are sent automatically later. Hover the pill for the error text.
- 💾 Saved on this device (cloud not set up): `config.js` is missing the URL or key.

## If something goes wrong
- **Not sure what is wrong? Use the built-in check:** open your site, tap the small pill in the bottom left (or press **💾 Data & backup**), then press **Check connection**.
  It tests every step (config.js, the Supabase library, your project, anonymous sign-in, the database tables and functions) and shows a green ✓ or a red ✗ with the exact fix.
- Test in the browser first: open `https://YOUR-USERNAME.github.io/AzoronsTome/config.js` and `.../sync.js`. If either shows "404", the files are in the wrong folder (they must sit next to `index.html`).
- Page not found (404): wait 2 minutes after step 3 of Part 3; check Settings → Pages shows "Your site is live", and that `index.html` is in the repository root.
- "Anonymous sign-ins are disabled": repeat Part 1 step 2.
- "function public.vault_create does not exist" or "permission denied": run `001_init.sql` again, wait a minute, reload.
- Old version after an update: hard refresh, or wait a minute for Pages to finish.

## Updating the website later never resets your data
Website files and database are separate. Pushing new files changes only the website. Database changes are separate numbered files in `supabase/migrations`
(`002_….sql`, …), using only `create … if not exists` and `alter table … add column if not exists`, never `drop`, `truncate` or `delete`. Make a JSON backup, run the file in the SQL Editor, then deploy.

## Testing without touching live data
- Add `?local` to your address: test mode, saved only in your browser, no cloud.
- Add `?staging`: uses the optional `staging` entry in `config.js`. Make a second free Supabase project, run the same SQL there and fill in its URL and key under `staging:`. Without it, staging stays local-only (safe).
- Deleting an entry moves it to **Trash** (restore under **💾 Data & backup**). "Delete forever" is a separate step. **Replace** imports download a backup first.
