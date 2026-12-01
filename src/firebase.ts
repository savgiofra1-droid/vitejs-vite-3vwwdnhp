import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: 'AIzaSyCZdr1CgAPdVkAptNiQH_6ppm1pyDumk6s',
  authDomain: 'app-mi-manchi.firebaseapp.com',
  projectId: 'app-mi-manchi',
  storageBucket: 'app-mi-manchi.firebasestorage.app',
  messagingSenderId: '273173536701',
  appId: '1:273173536701:web:ace7b7dd68e0048220bcd4',
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager(),
  }),
});

export const storage = getStorage(app);