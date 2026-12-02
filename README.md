# MacroLens — News & Data

See the market clearly. Economic data, release calendar and market news, linked to the chapters of my Mentorship Program study book (RBI, Economy, Bonds, Forex, Crude & Gas, Base metals, Gold & Silver).

**Open the app:** https://shantanubhoumik66-afk.github.io/Macrolens/

## How it works
- `scripts/fetch.py` collects prices, economic data (FRED, CFTC, EIA), the release calendar and news (Google News, RBI) — Python standard library only, no paid keys.
- GitHub Actions runs it **every hour** (`.github/workflows/update.yml`) and publishes `site/` to GitHub Pages.
- `site/knowledge.js` holds the explanations: why each release matters and what usually moves if the number is higher or lower than the previous one.
- `scripts/manual.json` holds values with no free automatic source (RBI policy rates, RBI and Fed meeting dates).

## Optional
Add a free EIA key as a repository secret named `EIA_API_KEY` (Settings → Secrets and variables → Actions) for the most reliable EIA crude and gas storage data.

For study only — not investment advice. Prices are delayed.
