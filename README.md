# Salman Agencies

## Chalane ka tareeqa
1. Node.js 22.13 ya naya install karein (nodejs.org).
2. ZIP ko **Extract All** karein.
3. `start.bat` par double click karein, phir pehli dafa apna password banayein.

## Files
- `index.html`: website (server ke baghair bhi khulti hai, data sirf browser mein rehta hai)
- `assets/`: videos aur pictures, isay index.html ke saath rakhein
- `server.js`, `package.json`: server aur SQLite database
- `data/`: database (pehli dafa chalane par banta hai)
- `backup.bat`: database ki tareekh wali copy `backups/` mein
- `gtech-ai/`: GTech assistant ke code ki alag copy (online AI ya API key nahin)

Internet par bina HTTPS ke na chalayein.

## Render par hosting
Instance: Starter (paid) + Disk (mount path `/var/data`). Free instance par data mit jata hai.
Build: `npm install` | Start: `node server.js`
Environment: `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `ALLOWED_EMAILS`, `DATA_DIR=/var/data`, `NODE_VERSION=22`

Gmail App Password: Google Account mein 2-Step Verification on karein, phir App passwords se banayein.
Computer par Gmail set na ho to password wala login chalta hai (pehle `npm install` chalayein).
