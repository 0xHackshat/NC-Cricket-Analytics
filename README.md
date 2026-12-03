# Boundary — Cricket Team Analytics

A static, responsive cricket team dashboard built with HTML, CSS and JavaScript. It imports CricHeroes scorecards, calculates cumulative Naupada Challengers batting, bowling and fielding stats, and can write match data to Google Sheets through Apps Script.

## Run the app

Open `index.html` in a browser. The app starts with an empty Naupada Challengers archive. To serve it locally, use any static file server from this folder (for example, `python -m http.server 8000`) and open `http://localhost:8000`.

## Icon credits

The interface uses Flaticon PNG icons. Keep this attribution and the Flaticon source links when publishing the app:

- [Stadium, icon 6409736](https://www.flaticon.com/free-icon/stadium_6409736) (matches played)
- [Cricket, icon 934480](https://www.flaticon.com/free-icon/cricket_934480)
- [Success, icon 15768044](https://www.flaticon.com/free-icon/success_15768044)
- [Cricket, icon 2706804](https://www.flaticon.com/free-icon/cricket_2706804)
- [Cricket ball, icon 5140352](https://www.flaticon.com/free-icon/cricket-ball_5140352) (bowling)
- [Cricket bat, icon 6275116](https://www.flaticon.com/free-icon/cricket-bat_6275116)
- [Pitch, icon 6186476](https://www.flaticon.com/free-icon/pitch_6186476)
- [Cricket helmet, icon 5140431](https://www.flaticon.com/free-icon/cricket-helmet_5140431)
- [Stadium, icon 10841172](https://www.flaticon.com/free-icon/stadium_10841172)
- [Podium, icon 1074819](https://www.flaticon.com/free-icon/podium_1074819)

Icon files are loaded from Flaticon's CDN. Check each icon page for its current license and creator attribution requirements before redistributing the assets.

The public match archive loads from Apps Script on every device. The public Apps Script URL is set once in `config.js`; visitors do not enter the URL or any token. The team admin enters the write token in Setup on the admin device. Use **Import match → JSON file** to import a saved CricHeroes response. The Match ID import accepts either a numeric ID or a full scorecard URL such as `https://cricheroes.com/scorecard/25801383/mega-smash/...`; it extracts the number after `scorecard`. With Apps Script connected, lookup goes through the bridge so the browser does not call CricHeroes directly. The key in the supplied `sample_API_req.py` was rejected by CricHeroes (`Invalid api-key`); configure a valid key in Apps Script Script Properties as described below. Do not use the sample key as a secret.

The tracked team is hardcoded as Naupada Challengers, CricHeroes team ID `3058764`. Imports without this exact team ID are blocked in both the browser and Apps Script. The full scorecard stays in the `Matches` payload so opponents can be shown in match scorecards. Separate `Players`, `Teams`, `Batting`, `Bowling` and `Fielding` tabs contain Naupada Challengers records only. Old non-target records from the previous schema are removed when the app next reads the connected sheet.

Fielding is inferred only from opponent batting dismissal strings: `c ... b ...` and `c&b ...` count catches, `st ... b ...` counts a stumping for the named Naupada player, and `run out ...` counts a run-out for the named player. A dismissal is counted only when the fielder name matches a Naupada player found in that match's batting or bowling scorecards. If a name cannot be matched reliably, that event is skipped. This is a heuristic based on CricHeroes dismissal text, not a structured fielding-event feed.

## Create the Google Sheets database

1. Create one Google Spreadsheet in your Google account. Copy the spreadsheet ID from the URL: `https://docs.google.com/spreadsheets/d/SPREADSHEET_ID/edit`.
2. In the spreadsheet, open **Extensions → Apps Script**. Replace the starter code with all of `Code.gs`, then save.
3. In Apps Script, open **Project Settings → Script Properties → Add script property** and create:
   - `SPREADSHEET_ID` = the ID copied in step 1
   - `IMPORT_TOKEN` = a long random value you generate (at least 32 characters)
   - `CRIC_HEROES_API_KEY` = a valid key issued or confirmed by CricHeroes. The value in the supplied Python sample currently returns `Invalid api-key`.
4. Deploy via **Deploy → New deployment → Web app**. Choose **Execute as: Me**. Choose an access setting that permits the browsers which need to use the app to reach it. If Google does not allow cross-origin calls under the selected access setting, browser connectivity will fail; local JSON imports continue to work. The script only reads/writes the spreadsheet owned by the account that deployed it.
5. Copy the deployment's `/exec` URL into `config.js` as `appsScriptUrl`, then publish the frontend. This URL is public and is not a secret. Deploy the web app so it can be reached without visitor sign-in, while executing as you. The `publicData` action exposes the match scorecards for read-only viewing. Match ID fetches and writes still require `IMPORT_TOKEN`; only the admin enters that token in Setup on the admin device.

The Apps Script creates the six tabs and headers on first use: `Matches`, `Players`, `Teams`, `Batting`, `Bowling` and `Fielding`. Keep the header rows intact. Match writes are serialized with a script lock and replace prior rows for the same match ID, so importing a corrected scorecard updates its rows instead of duplicating them. Fielding rows contain dismissal-derived Naupada player counts when the fielder can be matched to the match roster.

### Deployment and access notes

Match scorecards returned by `publicData` are public by design. The spreadsheet itself should remain private to the deploying Google account and any trusted collaborators. `IMPORT_TOKEN` and `CRIC_HEROES_API_KEY` stay in Apps Script Script Properties, except the admin token entered into the admin browser's local storage. The public `config.js` contains only the Apps Script URL. Do not publish Google passwords, OAuth secrets, service account keys or the admin token. Since the site is public, anyone can read all match scorecards and player stats returned by the public endpoint.

## Database fields

- **Matches:** match identity, date, tournament, venue, team/opponent, scores, result and normalized match payload.
- **Players / Teams:** CricHeroes IDs and display names.
- **Batting:** one batter per match and innings with runs, balls, boundaries and dismissal text.
- **Bowling:** one bowler per match and innings with legal balls, maidens, runs, wickets and wides/no-balls.
- **Fielding:** match-innings player totals for catches, run-outs and stumpings inferred from opponent dismissal text.

Overs are stored/calculated as legal balls. For example, 3.4 overs converts to 22 balls. Batting average excludes not-outs, and bowling economy uses legal balls divided by six. Career numbers are derived from match rows rather than stored totals.

## Current scope

The first release supports normalized scorecard JSON imports, duplicate/corrected match upserts, team overview, recent matches, full match scorecards, Naupada player batting/bowling/fielding totals and run/six/four/average/strike-rate/fielding leaderboards. Leaderboards can be filtered by inclusive start and end dates. A scorecard that does not include CricHeroes team ID `3058764` is blocked.
