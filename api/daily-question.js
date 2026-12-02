import { getAccessToken } from './notify.js';

// Avviso quotidiano "nuova domanda", avviato dal cron di Vercel
export default async function handler(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ error: 'Non autorizzato' });
  }

  try {
    const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
    const token = await getAccessToken(
      sa.client_email,
      sa.private_key.replace(/\\n/g, '\n'),
      'https://www.googleapis.com/auth/firebase.messaging https://www.googleapis.com/auth/datastore'
    );
    const auth = { Authorization: `Bearer ${token}` };

    // Raccoglie i token di tutte le coppie
    const deviceTokens = new Set();
    let pageToken = '';
    do {
      const url =
        `https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents/couples` +
        `?pageSize=100&mask.fieldPaths=fcmTokens${pageToken ? `&pageToken=${pageToken}` : ''}`;
      const r = await fetch(url, { headers: auth });
      const data = await r.json();
      if (!r.ok) throw new Error(`Firestore: ${data.error?.message || r.status}`);
      for (const d of data.documents || []) {
        const map = d.fields?.fcmTokens?.mapValue?.fields || {};
        for (const v of Object.values(map)) {
          if (v.stringValue) deviceTokens.add(v.stringValue);
        }
      }
      pageToken = data.nextPageToken || '';
    } while (pageToken);

    const results = await Promise.all(
      [...deviceTokens].map(async (deviceToken) => {
        const r = await fetch(
          `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`,
          {
            method: 'POST',
            headers: { ...auth, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: {
                token: deviceToken,
                notification: {
                  title: 'Nuova Domanda del Giorno ✨',
                  body: "Apri l'app e rispondi!",
                },
                data: { url: '/' },
                apns: { payload: { aps: { sound: 'default' } } },
              },
            }),
          }
        );
        if (!r.ok) console.error('FCM:', (await r.json()).error?.message);
        return r.ok;
      })
    );

    return res.status(200).json({ sent: results.filter(Boolean).length, total: results.length });
  } catch (err) {
    console.error('Errore avviso quotidiano:', err);
    return res.status(500).json({ error: err.message });
  }
}