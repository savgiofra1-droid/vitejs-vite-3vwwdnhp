importScripts('https://www.gstatic.com/firebasejs/12.13.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/12.13.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyCZdr1CgAPdVkAptNiQH_6ppm1pyDumk6s',
  authDomain: 'app-mi-manchi.firebaseapp.com',
  projectId: 'app-mi-manchi',
  storageBucket: 'app-mi-manchi.firebasestorage.app',
  messagingSenderId: '273173536701',
  appId: '1:273173536701:web:ace7b7dd68e0048220bcd4',
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || 'App Mi manchi ❤️';
  const options = {
    body: payload.notification?.body || 'Nuovo aggiornamento dal tuo partner!',
    icon: '/nostra-foto.jpg',
    badge: '/nostra-foto.jpg',
    vibrate: [200, 100, 200],
    data: {
      url: payload.data?.url || '/',
    },
  };

  self.registration.showNotification(title, options);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});