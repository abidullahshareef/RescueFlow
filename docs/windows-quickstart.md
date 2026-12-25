# Windows quick start (v4)

Use this ZIP, not the Base64 instructions. It does not contain real API keys, passwords, or any existing database.

1. Stop the old v3 terminal (`Ctrl+C`). Keep the v3 folder as a backup. Extract this ZIP into a **new sibling folder** called `RescueFlow-v4`.
2. Open the new folder in VS Code. If you simply want to try the redesigned demo, skip to Step 4. No `.env` is required for the demo.
3. To use your already configured sandbox, copy the saved, working v3 `.env` (or `.env.verified`, if that is the working copy) into the new folder and name the copy `.env`. Do not replace the keys with sample placeholders. If preserving the prior database, copy its `flow.sqlite`, `flow.sqlite-wal`, and `flow.sqlite-shm` files if present while the old server is stopped; the `DATA_SECRET` must stay unchanged. For custom `DB_PATH`, back up the specified database separately and point the new app at the copied database. Never run the two versions against the same sandbox tenant at once.
4. In the new folder's PowerShell terminal, run:

```powershell
npm ci
npm start
```

Open http://127.0.0.1:3000. For the demo, select **Open demo inbox**. For configured mode, sign in as `desk` using the `OPS_PASSWORD` stored in the active `.env`. The new form keeps you signed in for up to 12 hours. Do not paste credentials into chats.

If npm cannot write its cache, choose a writable cache folder, e.g. `npm ci --cache .npm-cache`; never commit that folder. If Windows network/proxy settings are needed, stop the server and use the previously working flags:

```powershell
node --use-env-proxy --use-system-ca --dns-result-order=ipv4first --env-file=.env server.mjs
```

Check http://127.0.0.1:3000/ready for sandbox mode and the evaluator flag. Run a real provider smoke test without revealing the API key:

```powershell
node --use-env-proxy --use-system-ca --dns-result-order=ipv4first --env-file=.env tests/provider-check.mjs
```

`Gemini · pay` indicates successful live classification. A fallback message is not success; v4 retries a 503 once and reports the status. Do not regenerate keys solely because of a 503. The demo shipment 4821 always uses local rules; run a separate sandbox conversation to verify the actual Gemini path.

Before initializing and staging your public repository, inspect the `.gitignore`. It includes `.env*` and the exception `!.env.example`. Run `git check-ignore -v -- .env .env.verified` (both should match) and `git ls-files -- .env .env.verified` (no output). Keep the template but do not commit the real files, local database, test archives, cache or private pilot data. Verify the public deployment separately before submission.
