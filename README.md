<p align="center"><img src="public/logo.svg" alt="Imbalance logo: a bullet balancing on a table edge" width="96" height="96"></p>

<h1 align="center">Imbalance</h1>

<p align="center"><b>Find profitable CS2 trade-ups and underpriced skins, on your own PC.</b></p>

Imbalance pulls CS2 skin data and live prices from free APIs, works out which trade-up
contracts make money after marketplace fees, and spots skins selling below their usual
price. It tracks what you bought and sold and tells you when to come back for the next step.
Everything runs on your computer: no account, no server, and your API keys stay in a file
on your PC.

**Version:** 0.1.0 · **Works on:** Windows, macOS, Linux with Node 24 · **Cost:** free, every API is free

> Not financial advice. Skin prices move fast and trade-ups are gambles with odds. Only
> spend what you can afford to lose.

![Home: today's best trade-up with its cost, average profit and chance to win or lose](docs/home.png)

## What it does

| Page          | What you get                                                                                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Home**      | Today's best trade-up for your budget and today's best deals. Or pick another Home: your budget, your money, or your first trade-up step by step                          |
| **Trade-ups** | Profitable contracts as simple cards: cost, average profit, chance to win or lose, worst case. Each opens a plan: buy, log, trade up, sell. Pro view shows the full table |
| **Deals**     | Skins listed below their usual price that sell often enough to flip, with price charts, the odds of the price coming back and what you lose if it doesn't                 |
| **My skins**  | What you bought, traded up and sold, what it is worth after fees, when each skin unlocks, your progress and profit chart, and a backup                                    |
| **Practice**  | $100 of fake money to try trade-ups at today's real prices and odds                                                                                                       |

On Case Hardened, Heat Treated and Fade skins, the pattern can matter more than the wear. Search
the skin, type your pattern number and see what similar ones really sold for. Add the number to a skin in
My skins and it counts at that value, and trade-ups leave it out if it is rare.

Search any skin from the top of every page for its prices per wear, float range, charts and
listings. Tap an underlined word like "float" to see what it means. Prices show in your
currency, in a dark or light theme.

## How to run it

### 1. Install the tools (once)

- **Node.js 24 or newer:** download the LTS installer from [nodejs.org](https://nodejs.org).
- **Git:** download it from [git-scm.com](https://git-scm.com).

Check both work by opening a terminal (on Windows: PowerShell or Windows Terminal) and running:

```
node -v
git --version
```

`node -v` must print `v24` or higher.

### 2. Download and start Imbalance

```
git clone https://github.com/4bdulllahh/imbalance.git
cd imbalance
npm install
npm start
```

`npm start` builds the app, then runs it. The very first build takes about a minute; after
that it starts in a few seconds and every page loads instantly.

> **"16 high severity vulnerabilities" after `npm install`?** Safe to ignore. They are all one
> issue in `picomatch`, used only by the developer tools (linter and tests), not by the app,
> and no fixed version exists yet. Don't run `npm audit fix --force`: it downgrades those tools
> and breaks them.

> **Windows PowerShell says "running scripts is disabled on this system"?** Type `npm.cmd`
> instead of `npm` (`npm.cmd install`, then `npm.cmd start`). Or fix it once for good by
> running `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` and answering `Y`.

Leave that terminal open while you use the app. Then open **http://localhost:3000** in your
browser. To stop it, press `Ctrl+C` in the terminal. To start it again later, open a terminal
in the `imbalance` folder and run `npm start`.

### 3. First run

1. Prices load by themselves. It takes under a minute the first time.
2. Answer three quick questions (or skip them): your experience, currency and budget.
3. Home shows the best trade-up for you. Open it for the plan, or try it with fake money first.

Prices update when you open the app if they are more than an hour old. Click the price age at
the top to update them yourself, at most every 5 minutes (Skinport's limit).

### Updating

In the `imbalance` folder run `git pull`, then `npm install`. Your tracker and saved prices
are kept.

## Setting up the API keys

**You don't need any keys to start.** Skin data (ByMykel CSGO-API), prices (Skinport) and
exchange rates are free and need no key. Keys only unlock extras, and all of them are free.

| Key                  | What it unlocks                    | Where to get it                                                  |
| -------------------- | ---------------------------------- | ---------------------------------------------------------------- |
| `CSFLOAT_API_KEY`    | Live listings with exact floats    | [csfloat.com/profile](https://csfloat.com/profile)               |
| `GEMINI_API_KEY`     | AI box: find or ask in plain words | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) |
| `GROQ_API_KEY`       | AI advisor (if you have no Gemini) | [console.groq.com/keys](https://console.groq.com/keys)           |
| `OPENROUTER_API_KEY` | AI advisor (free models)           | [openrouter.ai/keys](https://openrouter.ai/keys)                 |

For the AI you need just one of Gemini, Groq or OpenRouter. Gemini is the easiest. If you
add more than one, Imbalance uses Gemini first, then Groq, then OpenRouter.

### CSFloat (exact floats)

1. Go to [csfloat.com](https://csfloat.com) and sign in with Steam.
2. Open your profile and pick the **Developers** tab.
3. Click **New Key**, give it any name, and copy the key.

Stuck? [Video guides on YouTube](https://www.youtube.com/results?search_query=how+to+get+csfloat+api+key)

### Google Gemini (AI, recommended)

1. Go to [aistudio.google.com/apikey](https://aistudio.google.com/apikey) and sign in with a
   Google account.
2. Click **Create API key**.
3. Copy the key.

Stuck? [Video guides on YouTube](https://www.youtube.com/results?search_query=how+to+get+gemini+api+key+free+google+ai+studio)

### Groq (AI)

1. Go to [console.groq.com](https://console.groq.com) and sign in.
2. Open **API Keys** and click **Create API Key**.
3. Copy the key.

Stuck? [Video guides on YouTube](https://www.youtube.com/results?search_query=how+to+get+groq+api+key)

### OpenRouter (AI)

1. Go to [openrouter.ai](https://openrouter.ai) and sign in.
2. Open **Keys** and click **Create Key**.
3. Copy the key.

Stuck? [Video guides on YouTube](https://www.youtube.com/results?search_query=how+to+get+openrouter+api+key)

### Adding a key to Imbalance

**Easy way:** with the app running, open the menu in the top right, pick **API keys**, paste the key into
its box and click **Save**. It works straight away, no restart needed.

**By hand:** copy `.env.example` to a new file called `.env.local` in the `imbalance` folder
and put your keys after the `=` signs:

```
CSFLOAT_API_KEY=your-csfloat-key
GEMINI_API_KEY=your-gemini-key
OPENROUTER_API_KEY=
GROQ_API_KEY=
```

Leave a line empty if you don't have that key. `.env.local` is ignored by git, so your keys
never get uploaded. Never paste your keys into an issue, a screenshot or a chat.

The AI box only shows up once you add a key. The AI only comments on numbers Imbalance worked out. It never does the maths.

## Good to know

- **Risky contracts are hidden by default.** Contracts whose value comes mostly from
  skins that hardly ever sell look great on paper and lose money in real life.
- **Charts fill up over time.** The app saves prices every 6 hours while you use it.
- **New items are trade locked for 7 days.** Change this under My skins, Settings and backup.

## Troubleshooting

| Problem                                            | Fix                                                                                                              |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| "running scripts is disabled on this system"       | In PowerShell type `npm.cmd` instead of `npm`, or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once |
| `npm install` fails, or `node:sqlite` is not found | Run `node -v`. You need version 24 or newer                                                                      |
| Port 3000 is in use                                | Close the other app, or run `npx next dev -H localhost -p 3001`                                                  |
| Page stuck on "Loading" or keeps reloading         | Stop the app (Ctrl+C), delete the `.next` folder, run `npm start` again                                          |
| "Too many requests"                                | Skinport allows about 8 requests per 5 minutes. Wait and try again                                               |

## Privacy

Prices, skins and your tracker are saved in `data/imbalance.db` on your PC. API keys are saved
in `.env.local`. Neither is ever uploaded or committed to git. The app only talks to the price
and skin APIs, the exchange rate API, and your chosen AI provider if you add a key. Your
tracker is only sent to the AI when you ask it a question on Home.

## For developers

```
npm install
npm run dev       # live reload while you edit (slower: compiles each page on first visit)
npm run check     # lint, format, typecheck, tests, build
```

Next.js 16, TypeScript, Tailwind 4, SQLite via `node:sqlite`. Logic lives in `src/lib/` with
tests next to it. See [handover.md](handover.md) for the full picture and
[docs/roadmap.md](docs/roadmap.md) for what is next.

## License

[MIT](LICENSE) · Made by [Abdullah](https://abdullahexe.online)
