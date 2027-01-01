# caption.news client

A Create React App frontend (React 19, react-router 7, react-bootstrap, SCSS) served in production by a small Express server. The branch is **`master`**. Every push deploys to Railway, so ask before pushing.

## How it's served

- `npm run dev` is the CRA dev server, for local work. `npm run build`, then `npm start`, runs the production setup: `server.js` serves `build/`.
- `server.js` is **not SSR**. It rewrites the `<head>` (title, description, OG/Twitter tags, canonical) per route, so link unfurlers and crawlers see real meta. Route meta lives in `src/seoMeta.js`, which is shared with react-helmet-async on the client so the two can't drift apart.
- `server.js` also builds these server-side: `/sitemap.xml`, `/briefing/feed.xml` (RSS), `/og/briefing/:date.png` (OG images rendered with resvg; see `ogImage.js`), and front page, briefing and category page bodies for crawlers (`briefingPage.js`, `categoryPage.js`). It also 301-redirects the apex domain to `www`.
- Env vars `REACT_APP_API_URL`, `REACT_APP_GA_MEASUREMENT_ID` and `REACT_APP_BUTTONDOWN_USERNAME` are **baked in at build time**. Changing them needs a rebuild.

## Email newsletter

`src/view/newsletter/NewsletterSignup.js` is the Buttondown signup form. The full version is under the briefing; the compact one is in the Front Page summary box. It renders nothing unless `REACT_APP_BUTTONDOWN_USERNAME` is set. It must stay a real HTML form post (Buttondown says never use fetch). It posts into a new tab, and each signup records `metadata__source` and a GA4 `sign_up` event. If the form or its fields change, update the "Email newsletter" section of the privacy policy too.

## Routes (`src/view/routes/RouterView.js`)

`/` and `/:page` (category pages, via `Home`), `/briefing`, `/briefing/:date`, `/briefing/archive`, `/search`, `/privacy`, `/terms`.

## Layout and styling

- `src/view/`: `Home`, `CategoryOverview`, `briefing/`, `headlines/` (with `finance/` and `sports/` widgets), `header/` (with `ThemeToggle`), `footer/`, `search/`, `legal/`, `routes/` (navbar and mobile bottom nav).
- SCSS sits beside each component. Shared variables are in `src/styles/_variables.scss`, and Bootstrap overrides are in `custom-bootstrap.scss`. Light and dark themes come from `src/theme.js`.
- From 992px up, the Front Page and category pages are laid out like a newspaper: the overview floats in the first column and the headlines are inline blocks that wrap around it (`CategoryOverview.scss`). Two columns, then three from 1200px. The masthead, nav bar, page title, columns and footer all share one width, `--page-width` in `src/index.scss`, so their edges line up. Keep new desktop elements on it.
- Check layout changes at phone, tablet and desktop widths. Recent work tuned headline sizing and truncation per breakpoint, so watch for regressions there.

## Same story, different headlines

The Politics page opens with one story as up to six outlets headline it. `src/sameStory.js` picks it from the headlines already on the page (no API or model call), and both `SameStory.js` and `categoryPage.js` render it. It needs at least four outlets, with at least one from each list in `SIDES`. Otherwise the box is left out. The lists are never shown to readers. If a politics source is added or renamed in the server's `newsSites.js`, update `SIDES`.

## New since your last visit

`src/lastVisit.js` keeps, in localStorage only, the newest headline a reader has been shown on each page. On their next visit (30+ minutes later), `NewSinceVisit.js` shows a count and `Headline.js` adds a "New" label. A headlines list needs a `<NewSinceVisit>` wrapper around it to get them. First visits, and visits where everything is new, show nothing. The privacy policy mentions this storage, so update it if that changes.

## News by region

The World page opens with a map (`RegionMap.js`, and `categoryPage.js` on the server). `/api/regions` sends every region's headlines at once. The shapes and ids are in `src/worldRegions.js`, and the ids must match `REGIONS` in the server's `routes/regions.js`. The outlets behind it are in the server's `scraper/regionFeeds.js`. The box isn't rendered when the API has nothing. The region a reader picks is kept in their browser only, which the privacy policy mentions.

## Tech topics

The Tech page (`src/view/tech/`) opens with a constellation of the day's topics. Picking one filters the headlines to it and adds older ones from the past week (`/api/articles/tech/week`), newest first. `src/techTopics.js` sorts headlines into topics with word lists (no model call), and `categoryPage.js` uses it too. `skyScene.js` draws the sky on a 2D canvas, outside React. The sky isn't shown when fewer than three topics have headlines.

Headlines on this page "decode" as they appear (`src/decodeText.js`). `DECODE_SECONDS` sets the speed. All of it holds still under `prefers-reduced-motion`.

## Things in `public/` that must stay

- `d1ec29a1aa9d9a68c1353668005d4862.txt`: the IndexNow key. It must match `server/seo/indexNow.js`.
- `google1dcebbf700ca39a0.html`: Search Console verification.
- `ads.txt`: still holds the AdSense publisher line, harmless while ads are paused.

## Analytics

GA4 via `src/analytics.js`. Pageviews are sent manually on each route change. It does nothing when the measurement ID isn't set, so local dev stays out of real analytics.
