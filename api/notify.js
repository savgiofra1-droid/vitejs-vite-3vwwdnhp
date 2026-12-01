import crypto from 'node:crypto';

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(input);
  return buf
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getAccessToken(clientEmail, privateKey) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT' };
  const claimSet = {
    iss: clientEmail.trim().replace(/^["']|["']$/g, ''),
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  };

  const unsignedToken = `${base64UrlEncode(JSON.stringify(header))}.${base64UrlEncode(
    JSON.stringify(claimSet)
  )}`;

  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsignedToken);
  const signature = signer.sign(privateKey);
  const jwt = `${unsignedToken}.${base64UrlEncode(signature)}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });

  const tokenData = await tokenRes.json();
  if (!tokenData.access_token) {
    throw new Error(`OAuth2: ${tokenData.error_description || JSON.stringify(tokenData)}`);
  }
  return tokenData.access_token;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Metodo non consentito' });
  }

  try {
    const parsedBody =
      typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const { tokens, title, body, url } = parsedBody;

    if (!Array.isArray(tokens) || tokens.length === 0) {
      return res.status(200).json({ sent: 0, message: 'Nessun destinatario attivo' });
    }

    const projectId = (process.env.FIREBASE_PROJECT_ID || '')
      .trim()
      .replace(/^["']|["']$/g, '');
    const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '')
      .trim()
      .replace(/^["']|["']$/g, '');
    const rawKey = process.env.FIREBASE_PRIVATE_KEY || '';

    if (!projectId || !clientEmail || !rawKey) {
      return res.status(500).json({
        error: `Variabili mancanti su Vercel (ID:${!!projectId}, Email:${!!clientEmail}, Key:${!!rawKey})`,
      });
    }

    const privateKey = rawKey
      .trim()
      .replace(/^["']|["']$/g, '')
      .replace(/\\n/g, '\n');

    const accessToken = await getAccessToken(clientEmail, privateKey);

    const uniqueTokens = [...new Set(tokens.filter(Boolean))];
    const results = await Promise.all(
      uniqueTokens.map(async (deviceToken) => {
        const response = await fetch(
          `https://fcm.googleapis.com/v1/projects/${projectId}/messages:send`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              message: {
                token: deviceToken,
                notification: {
                  title: title || 'App Mi manchi ❤️',
                  body: body || 'Hai un nuovo pensiero dal tuo partner!',
                },
                data: {
                  url: url || '/',
                },
                android: {
                  priority: 'high',
                  notification: { sound: 'default' },
                },
                apns: {
                  headers: { 'apns-priority': '10' },
                  payload: {
                    aps: { sound: 'default', badge: 1 },
                  },
                },
                webpush: {
                  fcm_options: { link: url || '/' },
                },
              },
            }),
          }
        );
        return response.json();
      })
    );

    const firstError = results.find((r) => r.error);
    if (firstError) {
      return res.status(400).json({
        error: `Firebase FCM: ${firstError.error.message || JSON.stringify(firstError.error)}`,
      });
    }

    return res.status(200).json({ success: true, results });
  } catch (err) {
    console.error('Errore invio notifica:', err);
    return res.status(500).json({ error: err.message || 'Errore interno server' });
  }
}