const rawBaseUrl = process.env.PRODUCTION_BASE_URL || 'https://freshtrade.pages.dev';
const PRODUCTION_BASE_URL = rawBaseUrl.replace(/\/+$/, '');

async function fetchJson(url, label) {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`${label} failed: HTTP ${res.status}`);
  }
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(`${label} returned unexpected content-type: ${contentType || 'missing'}`);
  }
  return res.json();
}

async function smoke() {
  const healthUrl = `${PRODUCTION_BASE_URL}/api/health`;
  console.log(`Smoke testing: ${healthUrl}`);
  const health = await fetchJson(healthUrl, 'Health check');
  if (health.status !== 'ok' || health.service !== 'freesandhai-api') {
    throw new Error(`Health check returned unexpected body: ${JSON.stringify(health)}`);
  }
  console.log('Health check passed');

  const authConfigUrl = `${PRODUCTION_BASE_URL}/api/auth/config`;
  console.log(`Smoke testing: ${authConfigUrl}`);
  const authConfig = await fetchJson(authConfigUrl, 'Auth config check');
  if (authConfig.data?.google_enabled !== true || authConfig.data?.dev_auth_enabled !== false) {
    throw new Error(`Auth config returned unexpected body: ${JSON.stringify(authConfig)}`);
  }
  console.log('Auth config check passed');

  const productsUrl = `${PRODUCTION_BASE_URL}/api/products`;
  console.log(`Smoke testing: ${productsUrl}`);
  const products = await fetchJson(productsUrl, 'Products check');
  if (!Array.isArray(products.data) || products.data.length === 0) {
    throw new Error('Products check returned empty data');
  }
  console.log(`Products check passed (${products.data.length} items)`);

  const keeriUrl = `${PRODUCTION_BASE_URL}/api/products?q=kirisamba`;
  console.log(`Smoke testing: ${keeriUrl}`);
  const keeri = await fetchJson(keeriUrl, 'Keeri Samba alias check');
  if (!Array.isArray(keeri.data) || !keeri.data.some((p) => p.id === 'prod_rice_keeri_samba')) {
    throw new Error('Keeri Samba alias check did not return prod_rice_keeri_samba');
  }
  console.log('Keeri Samba alias check passed');

  const priceBoardUrl = `${PRODUCTION_BASE_URL}/api/marketplace/price-board`;
  console.log(`Smoke testing: ${priceBoardUrl}`);
  const priceBoard = await fetchJson(priceBoardUrl, 'Price board check');
  if (!priceBoard.data?.summary || !Array.isArray(priceBoard.data?.by_district)) {
    throw new Error(`Price board returned unexpected body: ${JSON.stringify(priceBoard)}`);
  }
  console.log('Price board check passed');

  const dsUrl = `${PRODUCTION_BASE_URL}/api/geo/ds-divisions`;
  console.log(`Smoke testing: ${dsUrl}`);
  const dsDivisions = await fetchJson(dsUrl, 'DS divisions check');
  if (!Array.isArray(dsDivisions.data) || dsDivisions.data.length === 0) {
    throw new Error('DS divisions check returned empty data');
  }
  console.log(`DS divisions check passed (${dsDivisions.data.length} items)`);

  const oauthStartUrl = `${PRODUCTION_BASE_URL}/api/auth/google/start?redirect_to=%2F`;
  console.log(`Smoke testing Google OAuth start: ${oauthStartUrl}`);
  const oauthRes = await fetch(oauthStartUrl, { redirect: 'manual' });
  if (oauthRes.status !== 302) {
    throw new Error(`Google OAuth start expected HTTP 302, got ${oauthRes.status}`);
  }
  const locationHeader = oauthRes.headers.get('location');
  if (!locationHeader) {
    throw new Error('Google OAuth start response missing Location header');
  }
  const redirectUrl = new URL(locationHeader);
  const expectedBase = `${redirectUrl.origin}${redirectUrl.pathname}`;
  if (expectedBase !== 'https://accounts.google.com/o/oauth2/v2/auth') {
    throw new Error(`Unexpected Google OAuth redirect target: ${expectedBase}`);
  }
  const clientId = redirectUrl.searchParams.get('client_id');
  if (!clientId || clientId === 'test-google-client') {
    throw new Error('Google OAuth redirect missing real client_id');
  }
  const expectedRedirectUri = `${PRODUCTION_BASE_URL}/api/auth/google/callback`;
  if (redirectUrl.searchParams.get('redirect_uri') !== expectedRedirectUri) {
    throw new Error(
      `Google OAuth redirect_uri mismatch: got ${redirectUrl.searchParams.get('redirect_uri')}`
    );
  }
  if (redirectUrl.searchParams.get('response_type') !== 'code') {
    throw new Error('Google OAuth redirect missing response_type=code');
  }
  if (redirectUrl.searchParams.get('code_challenge_method') !== 'S256') {
    throw new Error('Google OAuth redirect missing code_challenge_method=S256');
  }
  if (!redirectUrl.searchParams.get('state')) {
    throw new Error('Google OAuth redirect missing state');
  }
  console.log('Google OAuth start check passed');

  const frontendUrl = PRODUCTION_BASE_URL;
  console.log(`Smoke testing frontend: ${frontendUrl}`);
  const feRes = await fetch(frontendUrl);
  if (!feRes.ok) {
    throw new Error(`Frontend check failed: HTTP ${feRes.status}`);
  }
  const html = await feRes.text();
  if (!html.includes('<div id="root">')) {
    throw new Error('Frontend HTML missing <div id="root"> mount point');
  }
  console.log('Frontend reachable');
}

smoke().catch((err) => {
  console.error(err);
  process.exit(1);
});
