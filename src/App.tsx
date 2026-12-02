import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, getDoc, onSnapshot, query, orderBy } from 'firebase/firestore';
import Home from './Home';
import Memories from './Memories';
import Diario from './Diario';
import Chat from './Chat';
import BottomNav from './BottomNav';
import AuthScreen from './AuthScreen';
import SettingsModal from './SettingsModal';
import { auth, db } from './firebase';
import { refreshPushToken } from './notifications';

const PageTransition = ({ children }: { children: React.ReactNode }) => (
  <motion.div
    initial={{ opacity: 0, scale: 0.98, filter: 'blur(5px)' }}
    animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
    exit={{ opacity: 0, scale: 0.98, filter: 'blur(5px)' }}
    transition={{ duration: 0.3, ease: 'easeOut' }}
    className="h-full w-full absolute inset-0 overflow-hidden"
  >
    {children}
  </motion.div>
);

function AnimatedRoutes({ messages, userName, userId, setUnreadBadge, coupleId, coupleData }: any) {
  const location = useLocation();

  useEffect(() => {
    if (location.pathname === '/chat') {
      localStorage.setItem('lastReadChat', Date.now().toString());
      setUnreadBadge(false);
    }
  }, [location.pathname, setUnreadBadge]);

  useEffect(() => {
    if (messages.length > 0 && location.pathname !== '/chat') {
      const lastRead = parseInt(localStorage.getItem('lastReadChat') || '0');
      const lastGift = messages.find((m: any) => m.text || m.img);
      if (lastGift) {
        const msgTime = lastGift.timestamp?.toMillis ? lastGift.timestamp.toMillis() : Date.now();
        if (msgTime > lastRead && lastGift.sender !== userName) {
          setUnreadBadge(true);
        }
      }
    }
  }, [messages, location.pathname, userName, setUnreadBadge]);

  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route
          path="/"
          element={
            <PageTransition>
              <Home
                messages={messages}
                userName={userName}
                userId={userId}
                coupleId={coupleId}
                coupleData={coupleData}
              />
            </PageTransition>
          }
        />
        <Route
          path="/memories"
          element={
            <PageTransition>
              <Memories coupleId={coupleId} coupleData={coupleData} />
            </PageTransition>
          }
        />
        <Route
          path="/diario"
          element={
            <PageTransition>
              <Diario
                userId={userId}
                userName={userName}
                coupleId={coupleId}
                coupleData={coupleData}
              />
            </PageTransition>
          }
        />
        <Route
          path="/chat"
          element={
            <PageTransition>
              <Chat
                userName={userName || 'Utente'}
                coupleId={coupleId}
                coupleData={coupleData}
              />
            </PageTransition>
          }
        />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </AnimatePresence>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [coupleId, setCoupleId] = useState<string | null>(null);
  const [coupleData, setCoupleData] = useState<any>(null);
  const [userName, setUserName] = useState<string | null>(localStorage.getItem('userName'));
  const [messages, setMessages] = useState<any[]>([]);
  const [unreadBadge, setUnreadBadge] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          const userSnap = await getDoc(doc(db, 'users', currentUser.uid));
          if (userSnap.exists()) {
            const data = userSnap.data();
            if (data.coupleId) {
              setCoupleId(data.coupleId);
              setUserName(data.name || 'Utente');
              localStorage.setItem('userName', data.name || 'Utente');
              localStorage.setItem('coupleId', data.coupleId);
            } else {
              setCoupleId(null);
            }
          } else {
            setCoupleId(null);
          }
        } catch (err) {
          console.error('Errore lettura profilo:', err);
        }
      } else {
        setCoupleId(null);
        setCoupleData(null);
        setMessages([]);
      }
      setAuthLoading(false);
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!coupleId) return;
    const unsubCouple = onSnapshot(doc(db, 'couples', coupleId), (snap) => {
      if (snap.exists()) {
        setCoupleData(snap.data());
      }
    });
    return () => unsubCouple();
  }, [coupleId]);

  useEffect(() => {
    if (!coupleId) return;
    const isLegacy = coupleId === 'TIZZI-SOFIA' || coupleData?.isLegacy === true;
    const messagesRef = isLegacy
      ? collection(db, 'messages')
      : collection(db, 'couples', coupleId, 'messages');

    const q = query(messagesRef, orderBy('timestamp', 'desc'));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setMessages(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
    });
    return () => unsubscribe();
  }, [coupleId, coupleData?.isLegacy]);

  useEffect(() => {
    if (user?.uid && coupleId) refreshPushToken(user.uid, coupleId);
  }, [user?.uid, coupleId]);

  const handlePaired = (newCoupleId: string, newName: string) => {
    setCoupleId(newCoupleId);
    setUserName(newName);
    localStorage.setItem('userName', newName);
    localStorage.setItem('coupleId', newCoupleId);
  };

  const handleNameChange = (newName: string) => {
    setUserName(newName);
    localStorage.setItem('userName', newName);
  };

  const isReady = !!user && !!coupleId;
  const bgUrl = coupleData?.bgUrl || '/nostra-foto.jpg';
  const bgOpacity = coupleData?.bgOpacity ?? 0.5;

  return (
    <Router>
      <div className="relative h-screen w-full bg-zinc-950 text-white flex flex-col overflow-hidden">
        {/* Sfondo Dinamico */}
        {bgUrl && (
          <div
            className="absolute inset-0 z-0 bg-cover bg-center transition-all duration-500"
            style={{ backgroundImage: `url('${bgUrl}')` }}
          />
        )}
        <div
          className="absolute inset-0 z-0 bg-black transition-opacity duration-500"
          style={{ opacity: bgOpacity }}
        />

        {/* Firma Globale in alto a sinistra */}
        {isReady && (
          <div className="absolute top-3 left-3 z-[200] pointer-events-none select-none opacity-60">
            <div className="flex items-center gap-1 bg-black/20 backdrop-blur-md px-2 py-1 rounded-full border border-white/10 shadow-[0_4px_12px_rgba(0,0,0,0.2)]">
              <span className="text-red-400 text-[8px] animate-pulse">❤️</span>
              <span className="text-[7px] font-semibold tracking-[0.15em] text-white/80 uppercase font-mono drop-shadow-md">
                Designed & Developed by Tizzi
              </span>
            </div>
          </div>
        )}

        {/* Pulsante Impostazioni in alto a destra */}
        {isReady && (
          <button
            onClick={() => setShowSettings(true)}
            aria-label="Impostazioni"
            className="absolute top-3 right-3 z-[200] w-8 h-8 rounded-full bg-black/30 backdrop-blur-md border border-white/15 flex items-center justify-center text-sm hover:bg-black/50 active:scale-95 transition"
          >
            ⚙️
          </button>
        )}

        {/* Gestione delle Pagine */}
        <div className="relative z-10 flex-1 flex flex-col w-full h-full">
          {authLoading ? (
            <div className="h-full w-full flex items-center justify-center">
              <div className="text-rose-400 text-3xl animate-pulse">❤️</div>
            </div>
          ) : !isReady ? (
            <AuthScreen user={user} onPaired={handlePaired} />
          ) : (
            <AnimatedRoutes
              messages={messages}
              userName={userName}
              userId={user?.uid}
              setUnreadBadge={setUnreadBadge}
              coupleId={coupleId}
              coupleData={coupleData}
            />
          )}
        </div>

        {isReady && <BottomNav unreadBadge={unreadBadge} />}

        {/* Modale Impostazioni */}
        {isReady && user && coupleId && (
          <SettingsModal
            isOpen={showSettings}
            onClose={() => setShowSettings(false)}
            user={user}
            coupleId={coupleId}
            coupleData={coupleData}
            userName={userName || 'Utente'}
            onNameChange={handleNameChange}
          />
        )}
      </div>
    </Router>
  );
}