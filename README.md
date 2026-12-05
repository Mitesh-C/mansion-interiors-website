# Manstone Interiors website

A local copy of the bilingual Manstone Interiors website for Windows, macOS, and Linux. It includes the public pages, logo and starter renders, the Owner Dashboard, batch gallery uploads, and the quote form.

## Run locally

1. Install [Node.js 24 LTS](https://nodejs.org/) and open a new terminal. Run `node --version` to check the installation.
2. Clone the repository and open its folder. You can also use **Code → Download ZIP** on GitHub, extract it, and open the folder containing `package.json`.

   ```sh
   git clone https://github.com/Mitesh-C/mansion-interiors-website.git
   cd mansion-interiors-website
   ```
3. Start the site.

   ```sh
   npm start
   ```

   You can also run `node --env-file-if-exists=.env scripts/local.mjs`. The project uses built-in Node.js modules. The startup command builds the website automatically.
4. Open [http://127.0.0.1:3000](http://127.0.0.1:3000). Keep the terminal open while using the site. Press **Ctrl+C** to stop it.

If port 3000 is busy, copy `.env.example` to `.env`, change `PORT` to an available port such as `3001`, and restart. On Windows PowerShell, if `npm start` is blocked by script execution settings, use the direct `node` command above.

## Use the site

| Page or action | Local instructions |
| --- | --- |
| Home | Open `/`. Switch between English and Arabic with the header toggle. |
| Gallery | Open `/gallery`. Filter by product category or **Manstone Projects**. Click an image for the larger view. |
| Contact and quotes | Open `/contact`. Submit the form with a name, project address, phone, email, and description. For testing, use fictitious details. |
| Owner Dashboard | Open `/admin` directly. The footer no longer links to it. Sign in with the fixed local owner credentials provided separately. Use **Sign out** in the dashboard when finished. |
| Upload images | Choose a category, select up to five JPG, PNG, or WebP images of up to 8 MB each, enter an English and Arabic title for each, and click **Upload images**. |
| Remove an image | Click **Remove image** on a gallery entry in the dashboard and confirm. |
| Check quote requests | In the dashboard, select **Quote requests** to see submissions and delivery status. |

The local server listens on `127.0.0.1`. Admin access uses a server-side session that expires after eight hours or when the server restarts. The backend stores a salted password hash. Keep this development server local. Use the hosted deployment and its owner authentication for public access.

## Data and email

The first run creates `.local-data/manstone.sqlite`. It stores quote requests, gallery entries, and uploaded images. Restarting the server keeps them. For a backup, stop the server and copy `.local-data/` somewhere private. A fresh local checkout starts with the bundled concept renders and an empty quote database. The hosted site's uploads and customer records are separate.

Local quote submissions are saved to the dashboard by default. To test real email delivery, copy `.env.example` to `.env` and set `RESEND_API_KEY` and `QUOTE_FROM_EMAIL` using your verified Resend sender. Restart the server after changing those settings. The notification recipient is configured in `src/pages.js` as `manstoneinteriors.mabelah@gmail.com`. Keep `.env` private. For a local demo, leave the email settings empty.

## Edit the code

- `src/pages.js` contains bilingual copy, page templates, contact information, and gallery categories.
- `src/site.css` contains the layout and styling.
- `src/site.js` contains browser interactions, including gallery previews and batch upload fields.
- `src/worker.js` contains routes, gallery and quote logic, and email delivery.
- `assets/` contains the SVG logo and built-in WebP images.
- `drizzle/` contains the database schema.
- `scripts/local.mjs` runs the local HTTP server and SQLite storage.
- `scripts/admin-verifier.mjs` contains the backend username and salted password verifier.
- `scripts/build.mjs` bundles the site into `dist/`. Restart after editing source files to rebuild, or run `npm run build` for a build without starting the server.

## Netlify preview

See [NETLIFY.md](NETLIFY.md) for the Netlify Deploy Preview, Supabase schema, and environment settings.
