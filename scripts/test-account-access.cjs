// Run against a local build configured with the .invalid test URL below.
// No live Supabase project, mail service or account is used.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.TEST_URL || 'http://127.0.0.1:3017';
const api = 'https://weekwise-signup-test.supabase.invalid';
const email = 'tester@example.test';
const household = '10000000-0000-0000-0000-000000000001';
const id = '20000000-0000-0000-0000-000000000001';
const storage = 'weekwise-meal-planner-v1';

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const invited of [false, true]) {
      const context = await browser.newContext({ viewport: invited ? {width: 390, height: 844} : {width: 1366, height: 895} });
      let otp, rejectNext = false, snapshot = null, version = 0, verifications = 0;
      const user = { id, email, aud: 'authenticated', role: 'authenticated', user_metadata: {}, app_metadata: {}, created_at: new Date().toISOString() };
      const exp = Math.floor(Date.now()/1000) + 3600;
      const enc = obj => Buffer.from(JSON.stringify(obj)).toString('base64url');
      const token = enc({alg:'HS256', typ:'JWT'}) + '.' + enc({sub:id,exp}) + '.test';
      let exchanges = 0;
      await context.route('**/*', async route => {
        const req = route.request(), url = new URL(req.url());
        if (url.origin === origin) return route.continue();
        if (url.origin !== api) return route.abort();
        if (url.pathname.endsWith('/otp')) {
          otp = req.postDataJSON();
          assert.equal(url.searchParams.get('redirect_to'), origin + '/auth/callback');
          if (rejectNext) {
            rejectNext = false;
            return route.fulfill({ status:429, json:{code:'over_email_send_rate_limit',message:'Rate limited'} });
          }
          user.user_metadata = otp.data || {};
          return route.fulfill({json:{}});
        }
        if (url.pathname.endsWith('/verify')) {
          assert.equal(req.method(), 'POST');
          assert.deepEqual(req.postDataJSON().token_hash, 'fixture');
          assert.equal(req.postDataJSON().type, invited ? 'signup' : 'email');
          if (++verifications > 1) return route.fulfill({status:403,json:{code:'otp_expired',message:'Email link is invalid or has expired'}});
          return route.fulfill({json:{access_token:token,refresh_token:'test-only',token_type:'bearer',expires_in:3600,user}});
        }
        if (url.pathname.endsWith('/user')) return route.fulfill({json:user});
        if (url.pathname.endsWith('/token') && url.searchParams.get('grant_type') === 'pkce') {
          exchanges++;
          assert.equal(req.postDataJSON().code_verifier, 'fixture-verifier');
          return route.fulfill({json:{access_token:token,refresh_token:'test-only',token_type:'bearer',expires_in:3600,user}});
        }
        if (url.pathname.endsWith('/bootstrap_weekwise_households')) return route.fulfill({json:[{id:household,name:invited?'Invited home':'Home',role:invited?'editor':'owner'}]});
        if (url.pathname.endsWith('/sync_weekwise_household')) {
          const body = req.postDataJSON();
          assert.equal(body.target_id, household);
          const applied = body.new_state != null && body.expected_revision === version;
          if (applied) { snapshot = body.new_state; version++; }
          return route.fulfill({json:{state:snapshot,version,applied}});
        }
        return route.fulfill({json:[]});
      });
      const page = await context.newPage();
      await page.goto(origin);
      await page.waitForFunction(key => localStorage.getItem(key), storage);
      const local = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), storage);
      local.settings.householdName = 'Private local name';
      local.dayNotes = {'2026-11-30':'Private local note'};
      await page.evaluate(([key, state]) => localStorage.setItem(key, JSON.stringify(state)), [storage, local]);
      if (invited) snapshot = {...local, settings:{...local.settings,householdName:'Invited home'}, dayNotes:{'2026-11-30':'Shared note'}};
      await page.reload();
      await page.getByRole('button',{name:'Account',exact:true}).click();
      const input = page.getByLabel('Email address',{exact:true});
      await input.fill('Tester@Example.Test');
      await page.getByRole('button',{name:'Send sign-in link'}).click();
      await page.getByRole('status').filter({hasText:'a sign-in link is on its way'}).waitFor();
      assert.equal(otp.create_user, false);
      await page.getByRole('button',{name:'Create account',exact:true}).click();
      rejectNext = true;
      const submit = page.getByRole('button',{name:'Send confirmation link'});
      await submit.click();
      await page.getByRole('status').filter({hasText:'Too many email requests'}).waitFor();
      await submit.click();
      await page.getByRole('status').filter({hasText:'Open it to finish'}).waitFor();
      assert.equal(otp.email, email);
      assert.equal(otp.create_user, true);
      assert.equal(otp.data.weekwise_fresh_household, true);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false);
      const link = origin + '/auth/callback' + (invited ? '?token_hash=fixture&type=signup' : '#token_hash=fixture&type=email');
      const preview = await context.newPage();
      await preview.goto(link);
      await preview.getByRole('button',{name:'Confirm and open Weekwise'}).waitFor();
      await preview.close();
      await page.goto(link);
      const confirm = page.getByRole('button',{name:'Confirm and open Weekwise'});
      await page.waitForFunction(() => Boolean(document.querySelector('.auth-callback button:enabled')));
      assert.equal(verifications,0);
      await confirm.evaluate(button => { button.click(); button.click(); });
      await page.locator('header .sync-badge').filter({hasText:'Saved'}).waitFor();
      assert.equal(verifications,1);
      assert.equal(snapshot.settings.householdName, invited ? 'Invited home' : 'Home');
      assert.deepEqual(snapshot.dayNotes, invited ? {'2026-11-30':'Shared note'} : {});
      if (!invited) assert.deepEqual(snapshot.plannedMeals, []);
      assert.equal(await page.getByRole('button',{name:'Send confirmation link'}).count(),0);
      await page.goto(link);
      await confirm.click();
      await page.getByRole('alert').filter({hasText:'fresh email'}).waitFor();
      assert.equal(verifications,2);
      await page.goto(origin + '/auth/callback#error=access_denied&error_code=otp_expired');
      await page.getByRole('button',{name:'Send sign-in link'}).waitFor();
      assert.equal(verifications,2);
      await page.evaluate(() => localStorage.setItem('sb-weekwise-signup-test-auth-token-code-verifier',JSON.stringify('fixture-verifier')));
      await page.goto(origin + '/auth/callback' + (invited ? '?code=fixture-code' : '#access_token='+token+'&refresh_token=test-only&expires_in=3600&token_type=bearer'));
      await confirm.click();
      await page.locator('header .sync-badge').filter({hasText:'Saved'}).waitFor();
      assert.equal(exchanges, invited ? 1 : 0);
      await context.close();
    }
    console.log('Account access passed: sign in, signup, retry, confirmation, fresh household and invited household.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
