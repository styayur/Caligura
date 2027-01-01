# Working on Caligura

Use Node.js 22.14 or later. From the repository root, run

```sh
npm ci --ignore-scripts
npm test
npm run build
```

Install Chromium with `npx playwright install chromium` or set `CHROMIUM_PATH` to an existing Chromium executable. Then run `npm run e2e`. All document processing should work without external network access after loading local static files.

Include reproducible rights-cleared fixtures, exact assertions and failure cases with each change. Keep unknown provenance unknown. Never commit private documents, credentials or downloaded models. Document dependency licences and corresponding source before distribution. Contributions are GPL-3.0-or-later.
