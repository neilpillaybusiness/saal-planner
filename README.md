# Saal

A free planner for 2027, and only 2027, that you run yourself. It works in the browser on a phone or a computer, works offline, and has no ads or tracking. AI is optional and off unless you add your own key.

Before 1 January you can set it up and plan; logging opens with the year. It starts by asking you a few questions: your name, what the year is about, your goals, your day, what you want to track. A script then sets up the whole planner from your answers: goals with steps, habits, time in your calendar, daily targets with their sums, budgets, a mind map, and only the pages you need. You see the full list first and can untick anything.

![A day in the planner, with a sample year](docs/preview.png)

## Put it online, free

Your own private copy, on every device you use, behind your password. You need a free [GitHub](https://github.com/signup) and a free [Vercel](https://vercel.com/signup) account.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fneilpillaybusiness%2Fsaal-planner&project-name=my-planner&repository-name=my-planner&env=PLANNER_PASSWORD&envDescription=The%20password%20that%20opens%20your%20planner.%20At%20least%208%20characters.&envLink=https%3A%2F%2Fgithub.com%2Fneilpillaybusiness%2Fsaal-planner%23put-it-online-free&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D)

1. Press the button and sign in to Vercel with GitHub.
2. Add the Neon database when it asks, on the free plan. This is where your planner is kept.
3. Type a password in `PLANNER_PASSWORD`, at least 8 characters, and press Deploy.
4. Open the address Vercel gives you and type your password. Do the same on your phone.

To have it as an app, open it on your phone and choose Add to Home Screen (Share on an iPhone, the menu on Android).

Nobody can open it without the password. It is your copy, in your accounts: the people who made this planner cannot see it. If you skipped the database or the password, the planner tells you what to do.

**Change or forgot the password:** in Vercel, open your project, then Settings, Environment Variables, change `PLANNER_PASSWORD`, and redeploy. Your planner is kept, and every device is signed out.

**Updates:** the planner looks here for a new version every 15 days and shows "Update ready" at the bottom of the page. Installing takes one press, and never happens by itself. An update replaces the planner's files, so changes you made to the code yourself are overwritten; your data is not touched.

Vercel's free plan is for personal use.

## Or run it on your own computer

1. Install [Node](https://nodejs.org) (22.13 or newer).
2. [Download the planner](https://github.com/neilpillaybusiness/saal-planner/archive/refs/heads/main.zip) and unzip it.
3. Double-click `start.command` on a Mac, or `start.bat` on Windows.

It opens at http://localhost:8080. On Linux, run `./start.command`. With Docker, run `docker compose up -d`.

To use it on your phone too, keep it running and open Look and settings, then Account and data, and make an account. Only the first person can, so it is yours. Then sign in on the phone with the same name and password.

- **At home, on the same Wi-Fi:** use your computer's address, such as `http://192.168.1.20:8080`.
- **From anywhere, and to add it to your home screen:** the address needs to start with `https`. [Tailscale](https://tailscale.com) is the easy way: install it on both devices and run `tailscale serve 8080`. If you have a domain, `caddy reverse-proxy --from planner.example.com --to :8080` does the same. Set `TRUST_PROXY=1` with either.
- **To lock the whole planner behind one password,** as on Vercel, start it with `PLANNER_PASSWORD` set.

Forgotten your password? On the computer, run `node server/server.mjs passwd yourname`. To update, download it again and copy your `data` folder across.

You can also run `npm ci && npm run build` and put the `dist` folder on any static host. Everything then stays in the one browser you use, with no password or syncing, and a backup file to move it.

## Type your day

The box at the top of Today, and behind the Add button, takes everything in one go:

> gym 7am tomorrow, slept 11 to 6:30, 2 glasses of water, spent 240 on auto, move dentist to fri 5pm, bench 60 x 5, mood 4, grateful for rain

It shows what it understood, line by line, before anything is saved. Take a line out, switch it to something else, then press Add. One Undo takes all of it back.

- **Plans:** events, repeating events, to-dos, habits, goals, month lines.
- **Changes:** move, cancel, rename, done. A repeating event only changes on the day you mean.
- **What you did:** water, sleep, steps, weight, meals, tea and coffee, workouts, sets, mood, reading, meditation, focus, money in and out, savings, bills, good things, your journal.
- **Everything else:** notes, books, podcasts, content ideas, new clients, mind maps, period dates (which stay on the device).

It reads typing slips, amounts in words, 24 hour times, and common Hinglish such as kal, subah and ho gaya. When it guesses, it asks. What it is not sure about is left out, with a button to keep it in your journal. If it reads a bill for "bought curtains", it also offers to finish the to-do.

This is done with rules on your own device, with no AI. If you connected one, a button lets it read flowing prose for you: it is sent only what you typed, and its answer goes through the same checks and preview. A text that mentions your period is never sent.

## The assistant, if you want one

Setup asks whether you want an AI to help. Say not now and you get the whole planner without it. Or paste your own API key from [Claude](https://platform.claude.com/settings/keys), [Gemini](https://aistudio.google.com/apikey) or [OpenAI](https://platform.openai.com/api-keys). A key is separate from a subscription, and the company bills you for what you use. There is a daily limit you can change, 60 requests to start with.

It can suggest goals during setup, plan a month or the whole year, turn a rough idea into a goal with dated steps, and find time in your week. It works in one order: questions, preview, your choice.

- **It cannot write to your planner.** It can only ask, look at the calendar and show a preview. Things are added when you press Add, and Undo takes them out again. Typing “yes” does not count.
- **Goals, habits, repeating events and long lists need your answers first.** The planner refuses a preview that skipped the questions.
- **Every item is checked by ordinary code before you see it:** 2027 only, nothing in the past, no duplicates, and a warning for clashes, sleep, working hours or more hours than you said you have. It has no way to delete anything.
- **It does not do calories, weight, fasting, medicine or investments.**
- **The key stays in that one browser.** It is not in backups and not sent to your server. Your browser talks straight to the company you chose.
- **It sees** your calendar, to-dos, goals, habits, month lines and what you said about your time. You can turn the first four off. **It never sees** your name, money, body logs, journal, notes or cycle. Events from calendars you subscribe to only show as “Busy”.

## Your data

- It lives in your browser and in your own database: Neon if you used the button, or `data/saal.db` on your own computer. Download a backup from the planner now and then.
- Nothing is sent anywhere except your own server. That server asks GitHub for the newest version number every 15 days, and sends nothing about you. The cycle log is not even sent there.
- When the same thing changes on two devices, the newest change wins.

Settings for your own computer, if you want them: `PORT`, `HOST`, `DATA_DIR`, `TRUST_PROXY`, `PLANNER_PASSWORD`, `SIGNUP` (`first`, `open`, `closed`), `SIGNUP_CODE`. A second person in your home can have their own account with `node server/server.mjs adduser theirname`.

## Change it

```bash
npm run dev         # http://localhost:5173
npm test            # set TEST_DATABASE_URL to an empty Postgres to test the Vercel side too
npm run typecheck
```

`src/brand.ts` holds the name and the year. `src/theme/themes.ts` holds the looks: one colour each, the rest is worked out. `src/features/setup/setup.logic.ts` is the setup script. `src/plans` holds the seven longer questionnaires. `docs/DESIGN.md` explains the design. `server/core.mjs` holds the rules for accounts and syncing, shared by `server/server.mjs` (your computer) and `api/index.mjs` (Vercel).

Made by [Neil Pillay](https://www.linkedin.com/in/neilpillay/). MIT licence. Fonts are OFL. Not medical, financial or legal advice.
