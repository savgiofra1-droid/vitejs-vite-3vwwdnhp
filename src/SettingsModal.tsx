import React, { useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import { doc, updateDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { motion, AnimatePresence } from 'framer-motion';
import { auth, db, storage } from './firebase';
import { enablePushNotifications, sendTestPush } from './notifications';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User;
  coupleId: string;
  coupleData: any;
  userName: string;
  onNameChange: (newName: string) => void;
}

export default function SettingsModal({
  isOpen,
  onClose,
  user,
  coupleId,
  coupleData,
  userName,
  onNameChange,
}: SettingsModalProps) {
  const [nameInput, setNameInput] = useState(userName);
  const [startDate, setStartDate] = useState(coupleData?.startDate || '2026-03-16');
  const [opacity, setOpacity] = useState<number>(coupleData?.bgOpacity ?? 0.5);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifMsg, setNotifMsg] = useState('');

  const mySavedToken: string | undefined = coupleData?.fcmTokens?.[user.uid];

  const handleEnableNotifications = async () => {
    setNotifLoading(true);
    setNotifMsg('');
    const res = await enablePushNotifications(user.uid, coupleId);
    setNotifMsg(res.message);
    setNotifLoading(false);
  };

  const handleTestNotification = async () => {
    if (!mySavedToken) return;
    setNotifLoading(true);
    const res = await sendTestPush(mySavedToken, userName);
    setNotifMsg(res.message);
    setNotifLoading(false);
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(coupleId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setStatusMsg('');
    try {
      const storageRef = ref(storage, `couples/${coupleId}/background_${Date.now()}`);
      await uploadBytes(storageRef, file);
      const downloadUrl = await getDownloadURL(storageRef);

      await updateDoc(doc(db, 'couples', coupleId), {
        bgUrl: downloadUrl,
      });
      setStatusMsg('Sfondo aggiornato!');
    } catch (err) {
      setStatusMsg('Errore nel caricamento della foto.');
    } finally {
      setUploading(false);
    }
  };

  const handleOpacityChange = async (val: number) => {
    setOpacity(val);
    try {
      await updateDoc(doc(db, 'couples', coupleId), {
        bgOpacity: val,
      });
    } catch (err) {
      console.error('Errore aggiornamento opacità:', err);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim()) return;
    setSaving(true);
    setStatusMsg('');
    try {
      const cleanName = nameInput.trim();
      await updateDoc(doc(db, 'users', user.uid), {
        name: cleanName,
      });
      await updateDoc(doc(db, 'couples', coupleId), {
        startDate,
        [`memberNames.${user.uid}`]: cleanName,
      });
      onNameChange(cleanName);
      setStatusMsg('Impostazioni salvate!');
    } catch (err) {
      setStatusMsg('Errore nel salvataggio.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    localStorage.removeItem('userName');
    localStorage.removeItem('coupleId');
    await signOut(auth);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[300] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.95, y: 15 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.95, y: 15 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm max-h-[85vh] overflow-y-auto overflow-x-hidden bg-zinc-900/95 border border-white/15 rounded-3xl p-5 text-white shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-lg font-bold">Impostazioni</h2>
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-sm hover:bg-white/20"
              >
                ✕
              </button>
            </div>

            {statusMsg && (
              <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-xs text-center">
                {statusMsg}
              </div>
            )}

            {/* Notifiche Push */}
            <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-white/90">Notifiche Push</p>
                {mySavedToken && (
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full font-bold">
                    Attive
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleEnableNotifications}
                disabled={notifLoading}
                className="w-full py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-center text-xs font-bold active:scale-95 transition disabled:opacity-50"
              >
                {notifLoading
                  ? 'Configurazione...'
                  : mySavedToken
                    ? '🔔 Aggiorna notifiche su questo telefono'
                    : '🔔 Attiva Notifiche Push'}
              </button>

              {mySavedToken && (
                <button
                  type="button"
                  onClick={handleTestNotification}
                  disabled={notifLoading}
                  className="w-full py-2 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-center text-[11px] font-semibold transition"
                >
                  Invia notifica di test
                </button>
              )}

              {notifMsg && (
                <p className="text-[11px] text-amber-200 leading-snug bg-black/30 p-2 rounded-xl">
                  {notifMsg}
                </p>
              )}
            </div>

            {/* Codice Coppia */}
            <div className="bg-white/5 border border-white/10 rounded-2xl p-3.5">
              <p className="text-[11px] text-white/50 uppercase tracking-wider mb-1">
                Codice della tua Coppia
              </p>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-base font-bold tracking-widest text-rose-400">
                  {coupleId}
                </span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="px-3 py-1.5 rounded-lg bg-white/10 text-xs font-semibold hover:bg-white/20 transition"
                >
                  {copied ? 'Copiato!' : 'Copia'}
                </button>
              </div>
            </div>

            {/* Sfondo Personalizzato */}
            <div className="space-y-3 bg-white/5 border border-white/10 rounded-2xl p-3.5">
              <p className="text-xs font-semibold text-white/80">Sfondo dell'App</p>
              <label className="block w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-rose-500 to-orange-500 text-center text-xs font-semibold cursor-pointer active:scale-95 transition">
                {uploading ? 'Caricamento foto...' : 'Scegli nuova foto sfondo'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleBgUpload}
                  disabled={uploading}
                  className="hidden"
                />
              </label>

              <div>
                <div className="flex justify-between text-[11px] text-white/60 mb-1">
                  <span>Oscuramento sfondo</span>
                  <span>{Math.round(opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="0.85"
                  step="0.05"
                  value={opacity}
                  onChange={(e) => handleOpacityChange(parseFloat(e.target.value))}
                  className="w-full accent-rose-500"
                />
              </div>
            </div>

            {/* Profilo e Data */}
            <form onSubmit={handleSaveProfile} className="space-y-3">
              <div className="w-full min-w-0">
                <label className="block text-xs text-white/60 mb-1">Il tuo nome</label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="block w-full max-w-full min-w-0 box-border px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-xs text-white focus:outline-none focus:border-rose-400"
                />
              </div>

              <div className="w-full min-w-0 overflow-hidden">
                <label className="block text-xs text-white/60 mb-1">Data inizio relazione</label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="block w-full max-w-full min-w-0 box-border appearance-none px-3 py-2 rounded-xl bg-white/10 border border-white/15 text-xs text-white focus:outline-none focus:border-rose-400"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-xl bg-white text-black font-semibold text-xs active:scale-95 transition disabled:opacity-50"
              >
                {saving ? 'Salvataggio...' : 'Salva modifiche'}
              </button>
            </form>

            {/* Logout */}
            <div className="pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full py-2.5 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-semibold hover:bg-red-500/25 transition"
              >
                Esci dall'account ({user.email})
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}