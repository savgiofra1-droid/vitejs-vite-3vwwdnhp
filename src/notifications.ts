import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { doc, updateDoc } from 'firebase/firestore';
import { app, db } from './firebase';

const VAPID_KEY =
  'BLxuLeAZ961fS8qXKqmSkDt2UXUMGHhWQUhg7RSpMnLzKg1UI0i0woig3FUmcIPeUBvSxpuFLtiXsB4gUlAwLH0';

export async function enablePushNotifications(userId: string, coupleId: string) {
  try {
    const supported = await isSupported();
    if (!supported || !('Notification' in window) || !('serviceWorker' in navigator)) {
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      if (isIOS) {
        return {
          ok: false,
          message:
            'Su iPhone aggiungi prima l’app alla schermata Home da Safari (Condividi → Aggiungi alla schermata Home), poi aprila da lì e riprova.',
        };
      }
      return {
        ok: false,
        message: 'Questo browser non supporta le notifiche push.',
      };
    }

    const permission =
      Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();
    if (permission !== 'granted') {
      return {
        ok: false,
        message: 'Permesso negato. Abilita le notifiche nelle impostazioni del browser/telefono.',
      };
    }

    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    await navigator.serviceWorker.ready;

    const messaging = getMessaging(app);
    const token = await getToken(messaging, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: registration,
    });

    if (!token) {
      return {
        ok: false,
        message: 'Impossibile ottenere il token dispositivo. Riprova tra qualche secondo.',
      };
    }

    await updateDoc(doc(db, 'couples', coupleId), {
      [`fcmTokens.${userId}`]: token,
    });

    await updateDoc(doc(db, 'users', userId), {
      fcmToken: token,
    });

    return {
      ok: true,
      token,
      message: 'Notifiche attivate su questo dispositivo!',
    };
  } catch (err: any) {
    console.error('Errore attivazione notifiche:', err);
    return {
      ok: false,
      message: err?.message || 'Errore durante l’attivazione delle notifiche.',
    };
  }
}

// Risalva il token a ogni apertura, se il permesso è già stato concesso
export async function refreshPushToken(userId: string, coupleId: string) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  await enablePushNotifications(userId, coupleId);
}

export async function sendPushToPartner({
  coupleData,
  senderId,
  title,
  body,
  url = '/',
}: {
  coupleData: any;
  senderId?: string;
  title: string;
  body: string;
  url?: string;
}) {
  try {
    const tokensMap = coupleData?.fcmTokens || {};
    const partnerTokens = Object.entries(tokensMap)
      .filter(([uid, tok]) => uid !== senderId && typeof tok === 'string' && tok.length > 0)
      .map(([, tok]) => tok as string);

    if (partnerTokens.length === 0) return;

    const res = await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tokens: partnerTokens,
        title,
        body,
        url,
      }),
    });
    if (!res.ok) console.error('Notifica non inviata:', await res.text());
  } catch (err) {
    console.error('Errore invio notifica al partner:', err);
  }
}

export async function sendTestPush(token: string, userName: string) {
  try {
    const res = await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tokens: [token],
        title: `Ciao ${userName} ❤️`,
        body: 'Le notifiche push funzionano anche ad app chiusa!',
        url: '/',
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        message: data.error || `Errore HTTP ${res.status} da /api/notify`,
      };
    }
    return { ok: true, message: 'Notifica di test inviata! Controlla la barra del telefono.' };
  } catch (err: any) {
    return { ok: false, message: err?.message || 'Errore di rete verso /api/notify' };
  }
}