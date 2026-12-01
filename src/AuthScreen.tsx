import React, { useState } from 'react';
import {
  type User,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  arrayUnion,
  serverTimestamp,
} from 'firebase/firestore';
import { motion } from 'framer-motion';
import { auth, db, googleProvider } from './firebase';

interface AuthScreenProps {
  user: User | null;
  onPaired: (coupleId: string, userName: string) => void;
}

// Genera un codice coppia casuale di 6 caratteri (es. K7P9M2)
function generateCoupleCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export default function AuthScreen({ user, onPaired }: AuthScreenProps) {
  // Stati per Login / Registrazione
  const [isRegister, setIsRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Stati per Collegamento Coppia
  const [name, setName] = useState(user?.displayName?.split(' ')[0] || '');
  const [mode, setMode] = useState<'create' | 'join'>('join');
  const [codeInput, setCodeInput] = useState('');

  // Stati di caricamento ed errore
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (isRegister) {
        await createUserWithEmailAndPassword(auth, email.trim(), password);
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err: any) {
      if (err.code === 'auth/invalid-credential' || err.code === 'auth/wrong-password') {
        setError('Email o password non corretti.');
      } else if (err.code === 'auth/email-already-in-use') {
        setError('Questa email è già registrata. Prova ad accedere.');
      } else if (err.code === 'auth/weak-password') {
        setError('La password deve avere almeno 6 caratteri.');
      } else {
        setError('Errore di accesso. Riprova.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      setError('Accesso con Google annullato o bloccato dal browser.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateCouple = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim()) {
      setError('Inserisci il tuo nome prima di continuare.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const cleanName = name.trim();
      const newCode = generateCoupleCode();

      await setDoc(doc(db, 'couples', newCode), {
        code: newCode,
        members: [user.uid],
        memberNames: { [user.uid]: cleanName },
        startDate: new Date().toISOString().split('T')[0],
        theme: 'coral',
        bgUrl: '',
        bgOpacity: 0.5,
        isLegacy: false,
        createdAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'users', user.uid), {
        name: cleanName,
        email: user.email || '',
        coupleId: newCode,
        updatedAt: serverTimestamp(),
      });

      onPaired(newCode, cleanName);
    } catch (err) {
      setError('Errore nella creazione della coppia. Riprova.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinCouple = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !name.trim() || !codeInput.trim()) {
      setError('Inserisci sia il tuo nome che il codice coppia.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const cleanName = name.trim();
      const cleanCode = codeInput.trim().toUpperCase();
      const coupleRef = doc(db, 'couples', cleanCode);
      const coupleSnap = await getDoc(coupleRef);

      // Gestione automatica per i dati esistenti di Tizzi & Sofia
      if (cleanCode === 'TIZZI-SOFIA' && !coupleSnap.exists()) {
        await setDoc(coupleRef, {
          code: 'TIZZI-SOFIA',
          members: [user.uid],
          memberNames: { [user.uid]: cleanName },
          startDate: '2026-03-16',
          theme: 'coral',
          bgUrl: '/nostra-foto.jpg',
          bgOpacity: 0.5,
          isLegacy: true,
          createdAt: serverTimestamp(),
        });
      } else {
        if (!coupleSnap.exists()) {
          setError('Codice coppia non trovato. Controlla di averlo scritto bene.');
          setLoading(false);
          return;
        }
        const data = coupleSnap.data();
        const members: string[] = data.members || [];
        if (members.length >= 2 && !members.includes(user.uid)) {
          setError('Questa coppia ha già 2 persone collegate.');
          setLoading(false);
          return;
        }
        await updateDoc(coupleRef, {
          members: arrayUnion(user.uid),
          [`memberNames.${user.uid}`]: cleanName,
        });
      }

      await setDoc(doc(db, 'users', user.uid), {
        name: cleanName,
        email: user.email || '',
        coupleId: cleanCode,
        updatedAt: serverTimestamp(),
      });

      onPaired(cleanCode, cleanName);
    } catch (err) {
      setError('Errore nel collegamento alla coppia. Riprova.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-full w-full flex items-center justify-center p-5 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm bg-black/55 backdrop-blur-xl border border-white/15 rounded-3xl p-6 shadow-2xl text-white"
      >
        <div className="text-center mb-6">
          <div className="text-4xl mb-2">❤️</div>
          <h1 className="text-2xl font-bold tracking-tight">
            {!user ? (isRegister ? 'Crea Account' : 'Bentornato') : 'Collega la tua Coppia'}
          </h1>
          <p className="text-xs text-white/60 mt-1">
            {!user
              ? 'Il vostro spazio privato per ricordi, foto e cuori'
              : 'Crea una nuova stanza o inserisci il codice del partner'}
          </p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/20 border border-red-500/40 text-red-200 text-xs text-center">
            {error}
          </div>
        )}

        {!user ? (
          <>
            <form onSubmit={handleEmailAuth} className="space-y-3">
              <input
                type="email"
                placeholder="La tua email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/15 text-sm placeholder-white/40 focus:outline-none focus:border-rose-400"
              />
              <input
                type="password"
                placeholder="Password (min. 6 caratteri)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/15 text-sm placeholder-white/40 focus:outline-none focus:border-rose-400"
              />
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 font-semibold text-sm shadow-lg active:scale-95 transition disabled:opacity-50"
              >
                {loading ? 'Attendere...' : isRegister ? 'Registrati' : 'Accedi'}
              </button>
            </form>

            <div className="flex items-center my-4">
              <div className="flex-1 h-px bg-white/15" />
              <span className="px-3 text-[11px] text-white/40 uppercase">oppure</span>
              <div className="flex-1 h-px bg-white/15" />
            </div>

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full py-3 rounded-xl bg-white text-black font-semibold text-sm flex items-center justify-center gap-2 active:scale-95 transition disabled:opacity-50"
            >
              <span>Continua con Google</span>
            </button>

            <p className="text-center text-xs text-white/60 mt-5">
              {isRegister ? 'Hai già un account?' : 'Non hai ancora un account?'}{' '}
              <button
                type="button"
                onClick={() => {
                  setIsRegister(!isRegister);
                  setError('');
                }}
                className="text-rose-400 font-semibold underline"
              >
                {isRegister ? 'Accedi' : 'Registrati'}
              </button>
            </p>
          </>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="block text-xs text-white/60 mb-1">Come ti chiami?</label>
              <input
                type="text"
                placeholder="Es. Tizzi o Sofia"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/15 text-sm placeholder-white/40 focus:outline-none focus:border-rose-400"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 bg-white/10 rounded-xl">
              <button
                type="button"
                onClick={() => setMode('join')}
                className={`py-2 rounded-lg text-xs font-semibold transition ${
                  mode === 'join' ? 'bg-rose-500 text-white' : 'text-white/60'
                }`}
              >
                Ho un codice
              </button>
              <button
                type="button"
                onClick={() => setMode('create')}
                className={`py-2 rounded-lg text-xs font-semibold transition ${
                  mode === 'create' ? 'bg-rose-500 text-white' : 'text-white/60'
                }`}
              >
                Crea coppia
              </button>
            </div>

            {mode === 'join' ? (
              <form onSubmit={handleJoinCouple} className="space-y-3">
                <input
                  type="text"
                  placeholder="Inserisci codice (es. AB12CD)"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  className="w-full px-4 py-3 rounded-xl bg-white/10 border border-white/15 text-sm uppercase tracking-widest text-center placeholder-white/40 focus:outline-none focus:border-rose-400"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 font-semibold text-sm shadow-lg active:scale-95 transition disabled:opacity-50"
                >
                  {loading ? 'Collegamento...' : 'Unisciti alla Coppia'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleCreateCouple} className="space-y-3">
                <p className="text-xs text-white/60 text-center">
                  Creeremo un codice segreto da inviare al tuo partner per collegarvi.
                </p>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 font-semibold text-sm shadow-lg active:scale-95 transition disabled:opacity-50"
                >
                  {loading ? 'Creazione...' : 'Genera Codice Coppia'}
                </button>
              </form>
            )}

            <button
              type="button"
              onClick={() => signOut(auth)}
              className="w-full text-center text-xs text-white/40 hover:text-white/70 pt-2"
            >
              Esci da {user.email}
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
}