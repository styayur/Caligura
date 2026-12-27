# Working on Caligura

Use Node 22.14+ and npm ci --ignore-scripts. Run npm test and npm run build. Install a Chromium test browser with npx playwright install chromium, or set CHROMIUM_PATH to its executable. Run npm run e2e. All document processing should work without external network access after loading local static files.

Include reproducible rights-cleared fixtures, exact assertions and failure cases with each change. Keep unknown provenance unknown. Never commit private documents, credentials or downloaded models. Document dependency licences and corresponding source before distribution. Contributions are GPL-3.0-or-later.
