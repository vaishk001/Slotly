// Service Worker for Firebase Cloud Messaging
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js');

// Firebase Configuration
const firebaseConfig = {
  apiKey: "AIzaSyC3Q0pxLdBHY_rdENdwgckBRs5XIrFbCQk",
  authDomain: "slotly-b721.firebaseapp.com",
  databaseURL: "https://slotly-b721-default-rtdb.firebaseio.com",
  projectId: "slotly-b721",
  storageBucket: "slotly-b721.firebasestorage.app",
  messagingSenderId: "770168780996",
  appId: "1:770168780996:web:f94b5c29c128c69b0b7191"
};

firebase.initializeApp(firebaseConfig);

const messaging = firebase.messaging();

// Handle background messages
messaging.onBackgroundMessage((payload) => {
  console.log('Received background message:', payload);

  const notificationTitle = payload.notification?.title || 'Slotly Notification';
  const notificationOptions = {
    body: payload.notification?.body || 'A slot status has changed',
    icon: '/icon.png', // Add your app icon
    badge: '/badge.png', // Add your badge icon
    tag: 'slotly-notification',
    requireInteraction: false,
    data: payload.data
  };

  return self.registration.showNotification(notificationTitle, notificationOptions);
});

// Handle notification clicks
self.addEventListener('notificationclick', (event) => {
  console.log('Notification clicked:', event);
  event.notification.close();

  // Open the app
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // If app is already open, focus it
      for (const client of clientList) {
        if (client.url.includes('slotly-b721.web.app')) {
          return client.focus();
        }
      }
      // Otherwise open a new window
      if (clients.openWindow) {
        return clients.openWindow('/');
      }
    })
  );
});

// Prevent the async response error
self.addEventListener('message', (event) => {
  // Handle messages from the app
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
