# Manstone Interiors on Netlify

This port keeps the English and Arabic pages, the owner dashboard, the six gallery categories, batch uploads, and quote requests. The included Node.js local server still runs with `npm start`.

## Prepare a Netlify Deploy Preview

1. Use a dedicated Supabase project for the preview. Run [supabase/schema.sql](supabase/schema.sql) in its SQL Editor. It creates the project tables and the private `manstone-gallery` bucket. The portable source includes the starter gallery. Existing uploaded projects and quote records are not copied.
2. Connect the GitHub repository to your Netlify project. Put the files on a branch and open a pull request to trigger a Deploy Preview. The root `netlify.toml` runs `npm run build:netlify` on Node.js 24 and deploys the function alongside the public assets.
3. Set these in Netlify’s environment settings for **Deploy Previews**. On a plan with scopes, make the settings available to **Functions**. Use Netlify’s secret controls for sensitive values.

   | Variable | Value |
   | --- | --- |
   | `SUPABASE_URL` | HTTPS project URL, such as `https://example.supabase.co` |
   | `SUPABASE_SECRET_KEY` | A server-side Supabase secret key or legacy service-role key |
   | `MANSTONE_ADMIN_USER` | The owner username you want for this deployment |
   | `MANSTONE_ADMIN_PASSWORD_HASH` | The output of `node scripts/netlify-password.mjs`. Enter a fresh password when prompted. |
   | `RESEND_API_KEY` | Optional Resend key for quote email notifications |
   | `QUOTE_FROM_EMAIL` | Optional verified Resend sender. Set both email values to enable sending. |

4. Trigger a new Deploy Preview build after setting the environment. Open `/admin`, sign in, and upload test images. Submit a test quote on `/contact` using fictitious contact details and confirm it in the dashboard. Test email delivery after configuring Resend.

The Netlify login does not use the local credentials from `scripts/admin-verifier.mjs`. The deployment signs in using the username and password verifier set in Netlify. The browser receives an HTTP-only session cookie. Files go directly to Supabase through signed upload links so each batch can contain up to five JPG, PNG or WebP images of up to 8 MiB each. The dashboard saves gallery entries only after the server has checked every upload.

## Local checks

```sh
npm run build:netlify
npm start
```

The local command uses SQLite and the previously configured local owner login. To test the Netlify handler and Supabase integration with a provisioned preview backend, use `npx netlify dev` and configure the variables above for Local Development. The preview endpoint can be tested at `/admin`. Keep Supabase and email credentials out of source control and browser-side code.
