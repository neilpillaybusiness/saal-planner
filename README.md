# Saal

**A free, private planner for 2027.** Type your day in a sentence and it goes to the right place: calendar, to-dos, habits, goals, money, sleep, food, journal.

> 📱💻 **Works on your phone, tablet and laptop, and syncs when you log in to the same account.**

[**Install**](#install) · [How to use it](#how-to-use-it) · [Your data](#your-data) · [Full install guide](docs/INSTALL.md)

![A day in the planner, showing the sample year](docs/preview.png)

- **Yours alone.** You run your own copy, behind your own password. No ads, no tracking.
- **Works offline.** Changes are saved on the device and sync when you are back online.
- **Set up for you.** Answer a few questions and it builds your year: goals with steps, habits, daily targets, budgets.
- **No AI needed.** You can add your own key if you want an assistant.

## Install

No coding needed. Pick one way:

| | Way | Cost | Good to know |
|---|---|---|---|
| **A** | **[Vercel](docs/INSTALL.md#a-vercel-recommended)** | Free | **The easiest.** Start here. |
| **B** | [Render and Neon](docs/INSTALL.md#b-render-and-neon) | Free | Takes about a minute to wake up |
| **C** | [Your own computer](docs/INSTALL.md#c-your-own-computer) | Free | Works while the computer is on |
| **D** | [Docker, or any other host](docs/INSTALL.md#d-docker-or-any-other-host) | Depends | For people who already run a server |

### The easiest way, in four steps

1. Make a free [GitHub account](https://github.com/signup), if you do not have one.
2. Press this button and choose **Continue with GitHub**.

   [![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fneilpillaybusiness%2Fsaal-planner&project-name=my-planner&repository-name=my-planner&env=PLANNER_PASSWORD&envDescription=The%20password%20that%20opens%20your%20planner.%20At%20least%208%20characters.&envLink=https%3A%2F%2Fgithub.com%2Fneilpillaybusiness%2Fsaal-planner%23install&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D)

3. On the page that opens, **add Neon** on the Free plan, type a **password** of at least 8 characters, and press **Deploy**.
4. Open the address Vercel gives you and type your password. Do the same on your phone.

**[The full guide](docs/INSTALL.md)** goes through every way step by step, and covers your phone, changing the password, updates, backups and what to do when something goes wrong.

## How to use it

1. **Look around first.** The first page has a sample year to try. Remove it any time.
2. **Answer the questions.** You see everything it wants to add, and can untick any of it.
3. **Each day, type what is happening** in the box at the top of Today, and press Add.

Before 1 January you can set up and plan. Logging opens with the year.

### Type your day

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

- It lives in your browser and in your own database: Neon if you used Vercel or Render, or `data/saal.db` on your own computer. Download a backup from the planner now and then.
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
