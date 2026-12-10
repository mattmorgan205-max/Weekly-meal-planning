# Weekwise Meal Planner

A responsive meal-planning web app that stores recipes, plans meals week by week, scales ingredient quantities by people eating, and generates a grouped grocery checklist.

## Run Locally

```bash
npm install
npm run dev
```

Then open `http://localhost:3000`.

## What Is Implemented

- Weekly planner with breakfast, lunch, dinner, and snack slots.
- Per-meal people counts for quantity scaling.
- Recipe library with search, tags, favorites, duplicate, edit, and delete.
- Private meal-picture storage with recipe-card and planner-detail previews.
- Add recipe by manual entry, pasted text, public recipe URL, or recipe-book photo OCR review.
- URL imports use structured recipe metadata first, then only likely recipe sections instead of broad webpage text.
- Required import review screen before saving recipes.
- Shopping list generation with category grouping, checked state, manual items, hidden generated items, and copy/print actions.
- Canonical ingredient matching combines common aliases such as red onion/onions into one grocery line, with review prompts for ambiguous merges.
- Practical unit combining for common mass, volume, spoon, pack, can, clove, slice, and item units.
- Simple staples list that hides ingredients usually kept at home.
- Local persistence in the browser with cloud backup before remote loads.
- Supabase magic-link login with automatic snapshot sync across devices.
- Multiple switchable households with owner/editor/viewer invitations.
- Shared recipe catalogue plus household-only recipes.
- Personal meal reactions and anonymous cross-household popularity totals that guide auto-planning.
- Install-friendly web app manifest and icons for phone home screens.

## Optional Gemini recipe verification

1. After multi-household setup, run [recipe-ai.sql](supabase/recipe-ai.sql) once in Supabase SQL Editor. The two RPCs only grant execution to the server's service role. They require a linked owner or editor membership.
2. Create a dedicated, billing-enabled project and restricted Gemini key in [AI Studio](https://aistudio.google.com/apikey). Set a separate [project spend cap](https://aistudio.google.com/spend). Review [Google's age and regional restrictions](https://ai.google.dev/gemini-api/terms) before enabling for testers.
3. In Vercel production environment variables set `GEMINI_API_KEY`, `SUPABASE_SECRET_KEY` (the same project's secret key, or reuse an existing `SUPABASE_SERVICE_ROLE_KEY`) and `RECIPE_AI_ENABLED=true`. Never use NEXT_PUBLIC_ for secrets. Redeploy. The optional `RECIPE_AI_MODEL` and `RECIPE_AI_FALLBACK_MODEL` default to `gemini-3.5-flash-lite` and `gemini-3.8-flash`. Unpriced model IDs disable checks.
4. Sign in as an editor or owner. Under Add recipe, enable sending imports to Google. This preference is local to that account, household and browser. Import a new recipe. Gemini proposes changes without editing the draft. Apply a suggestion or keep the current value; Undo reverses the last decision until the next edit. Ambiguous checks remain manual. Set RECIPE_AI_ENABLED=false and redeploy to turn checks off for everyone.

URL and pasted imports send the source text and parsed fields to Flash Lite for verification, escalating to Flash when needed. Inbox links are checked when first opened for review, not when collected. Photos use Flash directly (see Photo import). No automatic API calls for blank recipes, edits or restored drafts. Check failures leave local review available. Each model call needs a fresh reservation. The limit is 60 model calls per household per rolling day; duplicate calls for the same household, input and model are suppressed for five minutes.

The shared GBP 5 application budget resets at midnight London time on the first of the month. It is not a guarantee about Google's invoice or other apps sharing the key. A database lock serializes reservations. Conservative estimates use GBP 1.20 per USD, the higher post-discount Flash rate, full output allowance and input headroom. A successful response settles using reported token counts including thinking; missing usage or communication failures keep the reservation. Recheck [rates](https://ai.google.dev/gemini-api/docs/pricing) before changing models. To inspect this month's budget use in SQL Editor:

```sql
select model, count(*) as calls, count(*) filter (where not settled) as reserved,
       sum(micro_gbp) / 1000000.0 as budget_used_gbp
from private.recipe_ai_usage
where started_at >= date_trunc('month', now(), 'Europe/London')
group by model;
```

## Supabase Setup

1. Create a Supabase project.
2. Run `supabase/schema.sql` in the Supabase SQL editor.
3. Run `supabase/shared-household.sql` in the Supabase SQL editor.
4. Run `supabase/recipe-images.sql` in the Supabase SQL editor.
5. Run `supabase/multi-household.sql` in the Supabase SQL editor.
6. Add these values to `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
OCR_SPACE_API_KEY=optional-free-ocr-fallback-key
```

The app saves one fast snapshot per household in `household_app_snapshots`. On first sign-in after the multi-household migration, existing `household_snapshots` data and shared-household invitations are copied into the new structure automatically. The old tables remain in place as a rollback path. Before a cloud household overwrites local data, the previous local state is backed up in browser storage.

Household owners can create another household, invite editors or viewers by email, and switch households in Settings. Invited people use their own magic-link login. Supabase persists that session, so they do not normally need a new email link every time the app reopens.

For external testers, enable the Email provider and **Allow new users to sign up** in Supabase Auth. Set the Site URL to the deployed Weekwise origin and allow its exact `/auth/callback` URL. Configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) and verify your sender with the email provider: the built-in sender is restricted to project team addresses. Never give testers Supabase project access to work around that restriction.

In Weekwise, select **Account** (or **Settings**) > **Create account**, enter an email address and open the confirmation link. A new, uninvited email gets its own household and a blank plan; an invited email joins the invited household. Returning users choose **Sign in**. To try a separate account on a shared device, use a separate browser profile; signing out leaves the local backup on that device.

**Email confirmation links:** Deploy the confirmation page first. In Supabase Authentication > Email Templates, update **both Confirm signup and Magic link**. Replace the link using `{{ .ConfirmationURL }}` with:

```html
<a href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}&amp;type=email">Continue to Weekwise</a>
```

The app supplies its exact allowed `/auth/callback` as RedirectTo. Do not leave another ConfirmationURL link in the email. Disable click tracking for authentication emails. Opening the new link shows a button; only pressing it redeems the token. Old emails are unchanged. After deploying, test with a fresh email to an external address: preview the link, open it in the intended browser, confirm once, and check that Weekwise shows the correct account.

Bundled Weekwise recipes are available in every household. Recipes that existed before this upgrade are shared on the first upgraded load so the current library carries across. A new recipe saved as **All households** is published to `shared_recipe_catalog`; **This household** keeps it in the active household only. Ratings are stored per signed-in user in `recipe_reactions`. Other households see totals, never who submitted a rating.

Uploaded meal pictures are kept in the private `recipe-images` Supabase Storage bucket rather than embedded in the snapshot. This prevents browser storage limits as the recipe library grows. Existing embedded recipe photos are moved into the bucket automatically after the user signs in. Recipe URLs can continue to use the source page's image URL without uploading a copy.

## Deploy To Vercel Hobby

1. Push this project to GitHub.
2. Create a Vercel project from the repository.
3. Set the framework preset to Next.js.
4. Add the environment variables above in Vercel project settings.
5. Deploy, then open the Vercel URL on your phone and laptop.
6. Sign in with the same email on both devices to sync meal plans and recipes.

Vercel is the recommended free host for this app because it runs Next.js and API routes smoothly without the cold-start behavior of free always-idle web services.

## Photo import

- Choose, paste or drop a recipe photo. The browser prepares a JPEG preview locally, using a lazy-loaded HEIC/HEIF decoder when needed. Crop and rotate before sending.
- With Gemini enabled, confirm **Read photo with Gemini** to send just the resized preview and crop mode to Google. Flash returns a structured draft in one request (8,192 output tokens, 45 seconds). Weekwise applies local shopping rules and shows field-specific checks with Keep, Apply and Undo when a replacement is available.
- Set `OCR_SPACE_API_KEY` on the server for fallback. If Gemini fails, **Try free online OCR** requests separate consent to send the preview to OCR.Space. When Gemini is off, OCR is the default. OCR never triggers a paid check automatically; **Check with Gemini** can explicitly verify the text, draft and preview together.
- The photo transcription or raw OCR text can be edited, re-parsed, or moved line-by-line into ingredients or method during review. Re-parsing starts a new local draft.
- No recipe is saved until the review screen is accepted.

## Private Asda Helper Extension

The repo includes a private Chrome/Edge extension for semi-automated Asda shopping. It imports the current shopping date range from the Shopping tab, opens saved Asda product links or search pages, remembers chosen product pages, and syncs `opened`, `added`, and `unavailable` statuses back to Weekwise.

Build it from the project root:

```bash
npm run build:extension
```

Then load it:

1. Open `chrome://extensions` or `edge://extensions`.
2. Turn on Developer mode.
3. Click Load unpacked.
4. Select `extension/asda-helper`.
5. In Weekwise, open Shopping and click Send to Asda Helper.

The extension does not store Asda passwords and does not automate checkout, delivery slots, payment, or bot checks. It is designed as a guided helper: you stay logged in to Asda normally, confirm products yourself, and keep final checkout manual.

If your deployed Vercel URL changes, edit `extension/asda-helper/manifest.json` and replace `https://weekly-meal-planning-alpha.vercel.app/*` with your live app URL, then reload the extension.

The normalized meal-planner tables remain available for a later move from household snapshots to row-level meal and shopping sync.
