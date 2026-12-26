# Setup

Everything you edit is in **config.js**. The site must be online (https, e.g.
GitHub Pages). Sign-in does not work from files opened on your phone.
Tip: turn on "Desktop site" in Chrome for the Google consoles.

## Sign-in and comments (free "Spark" plan, about 10 minutes)
1. console.firebase.google.com > create a project.
2. Project settings > Your apps > Web (</>). Copy the values into `firebase` in config.js.
3. Authentication > Get started > Sign-in method > Google > Enable > Save.
4. Authentication > Settings > Authorized domains > add your site's domain.
5. Firestore Database > Create database > production mode.
   Rules tab > paste all of firestore.rules > Publish.
6. Upload the site, sign in once.
7. Make yourself owner: Authentication > Users > copy your User UID into
   `ownerUid` (config.js) and `PASTE_YOUR_UID` (firestore.rules). Publish again.

To unblock someone: Firestore Database > bans > delete their entry.

## Video notifications (free)
1. console.cloud.google.com > pick the same project.
2. APIs & Services > Library > "YouTube Data API v3" > Enable.
3. Credentials > Create credentials > API key. Restrict it:
   Websites = your domain/*   and   API = YouTube Data API v3.
4. Paste it into `youtube.apiKey` in config.js.

Without a key, the Videos section still shows your newest uploads in
YouTube's player, but the bell only lists project updates.

## New projects
- Modrinth: type your username in `modrinth`. New projects appear by themselves.
- CurseForge / MCPEDL: updates to listed projects appear by themselves.
  For a brand-new one, add its CurseForge link to `projects`.
