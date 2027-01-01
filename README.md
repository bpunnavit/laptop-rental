# Laptop Rental

Students rent laptops from other students by the hour. Built from the Figma wireframe and design system.

## Open it on your computer

You need [Node.js](https://nodejs.org) 22.13 or newer. In the VS Code terminal:

```
npm install
npm run demo
```

Then open http://localhost:3000.

## Two ways to run it

| | Demo | Shared website |
|---|---|---|
| Start | `npm run demo`, or GitHub Pages | `npm start` |
| Data | Sample data, kept in each visitor's own browser | One database that everyone shares |
| Needs | Nothing | A server that is always on, such as AWS EC2 |

GitHub Pages cannot run a database, so it shows the demo.

## Put the demo online with GitHub Pages

1. Settings, General, Danger Zone: change the repository to **Public**.
2. Settings, Pages: choose **Deploy from a branch**, then `main` and `/docs`, and save.

## Run the shared website on a server

Settings are environment variables:

| Name | Use |
|---|---|
| `SITE_URL` | The public address, such as `https://rental.example.com` |
| `ADMIN_EMAIL` | The account that signs up with this email becomes the admin |
| `SMTP_URL`, `MAIL_FROM` | Sends the confirm emails. Without them, the link is printed in the server log |
| `PORT`, `DATA_DIR` | Port (3000) and database folder (`data/`) |
| `TRUST_PROXY` | Set to `1` behind a proxy such as Caddy or nginx |

Use HTTPS. Back up `DATA_DIR`.

## Where things are

- `docs/rules.js`: price, fee, deposit, places and hours. Change them here.
- `docs/core.js`: everything users can do, used by the demo and the server.
- `docs/screens/`: the pages. `docs/styles.css`: colors and sizes from the design system.
- `docs/art.js`: draws each laptop from its own details when it has no photo.
- `docs/motion.js`: the page change animations.
- `docs/demo.js`: the sample students and laptops.
- `server.js`: the shared website and its database.
- `test/`: run with `npm test`.

## Not finished yet

- **Payments are a test.** No PromptPay provider is connected, so no money moves.
- **These rules are guesses**, marked `ASSUMPTION` in the code: free cancelling with a full refund before pickup, the admin gives the whole deposit to one side after damage, pickup opens 15 minutes early, the order of the campus places, and emails ending in `.ac.th` or `.edu`.
- There is no "forgot password" page.
