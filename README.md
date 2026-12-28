# Saal

A free planner for 2027, and only 2027, that you run yourself. It works in the browser on a phone or a computer, works offline, and has no AI, ads or tracking.

Before 1 January you can set it up and plan; logging opens with the year. It starts by asking you a few questions: your name, what the year is about, your goals, your day, what you want to track. A script then sets up the whole planner from your answers: goals with steps, habits, time in your calendar, daily targets with their sums, budgets, a mind map, and only the pages you need. You see the full list first and can untick anything.

## Start it

1. Install [Node](https://nodejs.org) (22.13 or newer).
2. Download this folder.
3. Double-click `start.command` on a Mac, or `start.bat` on Windows.

It opens at http://localhost:8080. On Linux, run `./start.command`. With Docker, run `docker compose up -d`.

## On your phone too

Keep it running on a computer at home. In the planner, open Look and settings, then Account and data, and make an account. Only the first person can, so it is yours. Then open the planner on your phone and sign in with the same name and password.

- **At home, on the same Wi-Fi:** use your computer's address, such as `http://192.168.1.20:8080`.
- **From anywhere, and to add it to your home screen:** the address needs to start with `https`. [Tailscale](https://tailscale.com) is the easy way: install it on both devices and run `tailscale serve 8080`. If you have a domain, `caddy reverse-proxy --from planner.example.com --to :8080` does the same. Set `TRUST_PROXY=1` with either.

Forgotten your password? On the computer, run `node server/server.mjs passwd yourname`.

## Without a server

Run `npm ci && npm run build` and put the `dist` folder on any static host, such as Netlify, Cloudflare Pages or GitHub Pages. Everything then stays in the one browser you use, with a backup file to move it.

## Your data

- It lives in your browser, and in `data/saal.db` on your own computer if you made an account. Copy that folder now and then, or download a backup from the planner.
- Nothing is sent anywhere except your own server. The cycle log is not even sent there.
- When the same thing changes on two devices, the newest change wins.

Settings, if you want them: `PORT`, `HOST`, `DATA_DIR`, `TRUST_PROXY`, `SIGNUP` (`first`, `open`, `closed`), `SIGNUP_CODE`. A second person in your home can have their own account with `node server/server.mjs adduser theirname`.

## Change it

```bash
npm run dev         # http://localhost:5173
npm test
npm run typecheck
```

`src/brand.ts` holds the name and the year. `src/theme/themes.ts` holds the looks: one colour each, the rest is worked out. `src/features/setup/setup.logic.ts` is the setup script. `src/plans` holds the seven longer questionnaires. `docs/DESIGN.md` explains the design.

MIT licence. Fonts are OFL. Not medical, financial or legal advice.
