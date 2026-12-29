# Install your planner

This makes **your own private copy**. It lives in your accounts, only you have the password, and the person who shared it with you cannot see anything in it. You do not need to know any code.

**Pick one way:**

| | Way | Cost | Works away from home | Best for |
|---|---|---|---|---|
| **A** | [Vercel](#a-vercel-recommended) | Free | Yes | **Almost everybody** |
| **B** | [Render and Neon](#b-render-and-neon) | Free | Yes, but slow to wake up | If Vercel does not work for you |
| **C** | [Your own computer](#c-your-own-computer) | Free | Only with one extra step | Keeping everything at home |
| **D** | [Docker, or any other host](#d-docker-or-any-other-host) | Depends | Yes | People who already run a server |

Then: [put it on your phone](#put-it-on-your-phone) · [change the password](#change-the-password) · [update](#update) · [back up](#back-up) · [something went wrong](#something-went-wrong)

> Names of buttons on other websites change now and then. If one looks a little different, pick the closest match.

---

## A. Vercel (recommended)

🎬 **[Watch this way in 69 seconds](https://github.com/neilpillaybusiness/saal-planner/blob/main/docs/install.webp)**, then follow the steps below.

**You need:** an email address, and a password you make up for the planner.

### 1. Make a GitHub account

Go to [github.com/signup](https://github.com/signup). It is free. Skip this if you have one.

### 2. Press this button

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fneilpillaybusiness%2Fsaal-planner&project-name=my-planner&repository-name=my-planner&env=PLANNER_PASSWORD&envDescription=The%20password%20that%20opens%20your%20planner.%20At%20least%208%20characters.&envLink=https%3A%2F%2Fgithub.com%2Fneilpillaybusiness%2Fsaal-planner%23install&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D)

Choose **Continue with GitHub**. If you have no Vercel account, this makes one, also free. If it asks what the account is for, choose the free **Hobby** plan.

### 3. Fill in the page

Vercel shows one page with a few boxes:

1. **Repository name.** Leave it as it is. Keep it **private**. This is your copy of the planner's code.
2. **Neon.** Press **Add**, accept, and choose the **Free** plan. For the region, pick the one nearest you. This is the database where your planner is kept.
3. **PLANNER_PASSWORD.** Type the password you want. **At least 8 characters.** Write it down somewhere safe.
4. Press **Deploy** and wait for it to finish.

### 4. Open your planner

Vercel shows your planner's address, something like `my-planner-abc.vercel.app`. Open it, type your password, and answer the questions. **Save this address**, because it is yours alone.

✅ Done. Next, [put it on your phone](#put-it-on-your-phone).

> **It says "Almost there"?** The database or the password was missed. The page tells you exactly what to press.

Vercel's free plan is for personal use.

---

## B. Render and Neon

Free, but the planner goes to sleep after 15 minutes without a visitor. The next visit then takes about a minute to open.

### 1. Make the database

1. Go to [neon.com](https://neon.com) and sign up. It is free.
2. Create a project. Any name works. Pick the region nearest you.
3. Press **Connect** and copy the **connection string**. It starts with `postgresql://`. Treat it like a password.

### 2. Make the planner

1. Press this button and sign up or sign in to Render.

   [![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/neilpillaybusiness/saal-planner)

2. When it asks for values, fill in:

   | Name | What to put |
   |---|---|
   | `PLANNER_PASSWORD` | The password you want, at least 8 characters |
   | `DATABASE_URL` | The connection string you copied from Neon |

3. Approve it, and wait until the service says **Live**.
4. Open the address at the top of the page. It ends in `.onrender.com`. Type your password.

---

## C. Your own computer

Nothing leaves your home. The planner works while this computer is on.

### 1. Start it

1. Install [Node](https://nodejs.org). Choose the version marked **LTS**, then press Next until it finishes.
2. [Download the planner](https://github.com/neilpillaybusiness/saal-planner/archive/refs/heads/main.zip) and unzip it.
3. Open the folder and double-click:
   - **Mac:** `start.command`. If your Mac blocks it, open System Settings, then Privacy & Security, scroll down and press **Open Anyway**.
   - **Windows:** `start.bat`. If Windows warns you, press **More info**, then **Run anyway**.
   - **Linux:** run `./start.command`
4. The first start takes a minute. Then the planner opens at **http://localhost:8080**.

Keep the black window open while you use it. Close it to stop the planner.

### 2. Use it on your phone too

1. On the computer, open **Look and settings**, then **Account and data**, and make an account. Only the first person can, so it is yours.
2. Find your computer's address on your Wi-Fi. It looks like `192.168.1.20`.
   - **Mac:** System Settings, Wi-Fi, then Details next to your network.
   - **Windows:** Settings, Network & internet, Wi-Fi, then your network's properties.
3. On your phone, on the same Wi-Fi, open `http://192.168.1.20:8080` with your own numbers, and sign in.

**To use it away from home,** install [Tailscale](https://tailscale.com) on the computer and the phone, then run `tailscale serve 8080` on the computer. It gives you a private `https` address, which you also need to add the planner to your home screen.

---

## D. Docker, or any other host

**Docker**, on a server, a NAS or a Raspberry Pi:

```bash
git clone https://github.com/neilpillaybusiness/saal-planner
cd saal-planner
PLANNER_PASSWORD='your password here' docker compose up -d
```

It runs on port 8080 and keeps its data in a volume called `saal-data`. Put `https` in front of it before opening it to the internet, for example with `caddy reverse-proxy --from planner.example.com --to :8080`, and turn on `TRUST_PROXY` in `docker-compose.yml` by removing the `#` before it.

**Any host that runs Node 22.13 or newer:**

| Setting | Value |
|---|---|
| Build command | `npm ci --include=dev && npm run build` |
| Start command | `node server/server.mjs` |
| `PLANNER_PASSWORD` | At least 8 characters. Nothing opens without it. |
| `DATABASE_URL` | A Postgres address. Needed when the host forgets its files between restarts, as most free ones do. |
| `DATA_DIR` | Only without `DATABASE_URL`: a folder that is kept, such as a mounted disk. |
| `TRUST_PROXY` | `1` when the host puts `https` in front, as nearly all do |
| `PORT` | Most hosts set this themselves. Otherwise 8080. |

---

## Put it on your phone

Open your planner's address on the phone and type your password. Everything is already there. Then:

- **iPhone:** in Safari, press Share, then **Add to Home Screen**.
- **Android:** in Chrome, press the three dots, then **Add to Home screen**.

It now opens like an app, and works without a connection.

## Change the password

Also do this if you forgot it. Your planner is kept, and every device is signed out.

- **Vercel:** open your project, then **Settings**, **Environment Variables**. Change `PLANNER_PASSWORD`. Then open **Deployments**, press the three dots on the newest one, and press **Redeploy**.
- **Render:** open your service, then **Environment**. Change `PLANNER_PASSWORD` and save.
- **Your own computer:** in the planner, open Look and settings, then Account and data. If you forgot it, run `node server/server.mjs passwd yourname` in the planner's folder.
- **Docker:** run the same `docker compose up -d` command with the new password.

## Update

In the planner, open **Look and settings**, then **Updates**, and press **Check for updates**. If there is a new version, press **Update now**. It installs in two or three minutes while you carry on, and then offers **Reload**. Your data stays where it is.

The planner also looks by itself a few times a day, and shows **A new version is ready** at the top of the page.

**Update now needs a key, once.** The Updates page has the steps and the links. The key can start an update and nothing else.

- **Vercel:** add the updater to your copy on GitHub, make a key with the link there, and paste it.
- **Render:** copy the **Deploy Hook** link from your service's Settings, and paste it.

**Without the key:**

- **Vercel:** the first time, press **add the updater to your copy**, then **Commit changes**. After that, open **your updater** and press **Run workflow**.
- **Render:** open your service and press **Manual Deploy**, then **Deploy latest commit**.
- **Your own computer:** download it again, copy your old `data` folder into the new folder, and start it.
- **Docker:** `git pull`, then `docker compose up -d --build` with your password as before.

An update replaces the planner's own files. If you changed the code yourself, keep a copy of your changes.

## Back up

In the planner, open Look and settings, then Account and data, and press **Download a backup**. There you can also choose **a backup every 15 days**: automatic, or a reminder. **Restore a backup** brings it back, even into a copy hosted somewhere else, so you can move at any time.

## Something went wrong

| What you see | What to do |
|---|---|
| **Almost there** | The database or the password is missing. Follow the steps on that page, then press Check again. |
| **That password is not right** | Capital letters and spaces count. Still stuck? [Change it](#change-the-password). |
| **Too many tries** | Wait for the time it says, then try again. |
| **Something went wrong on the server** | Usually the database. On Vercel, open Storage and check that Neon is connected. On Render, check that `DATABASE_URL` is the whole connection string. |
| You deleted your copy on GitHub | The planner stays online with your data, but cannot update. Make a new copy at [github.com/new/import](https://github.com/new/import): paste `https://github.com/neilpillaybusiness/saal-planner`, choose **Private**, and press **Begin import**. Then, in your Vercel project, open **Settings**, **Git**, and connect the new copy. Do not delete the Vercel project, because your database belongs to it. |
| It takes a minute to open (Render) | It was asleep. That is how the free plan works. |
| The start file opens and closes at once | Node is missing or old. Install the LTS version again. |
| Changes are not on my other device | Open the planner on both, and check the last sync time in Look and settings, Account and data. |

Still stuck? [Open an issue](https://github.com/neilpillaybusiness/saal-planner/issues) and say which way you used and what you see. Never post your password or connection string.
