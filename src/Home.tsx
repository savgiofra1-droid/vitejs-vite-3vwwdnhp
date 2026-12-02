import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  RefreshCw,
  Edit2,
  X,
  ChevronRight,
  Plus,
  Trash2,
  Lock,
  Unlock,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  collection,
  addDoc,
  serverTimestamp,
  doc,
  setDoc,
  getDoc,
  onSnapshot,
} from 'firebase/firestore';
import { ref, uploadString, getDownloadURL } from 'firebase/storage';
import { db, storage } from './firebase';
import { getTodayQuestionInfo } from './dailyQuestions';
import { sendPushToPartner } from './notifications';

interface CountdownItem {
  id: string;
  title: string;
  date: string;
}

export default function Home({ messages, userName, userId, coupleId, coupleData }: any) {
  const [time, setTime] = useState(new Date());
  const [tempImg, setTempImg] = useState<string | null>(null);
  const [textMsg, setTextMsg] = useState('');
  const [showOptions, setShowOptions] = useState(false);
  const [selectedLiveMessage, setSelectedLiveMessage] = useState<any | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Stati Countdown Multipli
  const [countdowns, setCountdowns] = useState<CountdownItem[]>([]);
  const [isCountdownModalOpen, setIsCountdownModalOpen] = useState(false);
  const [editingCountdownId, setEditingCountdownId] = useState<string | null>(null);
  const [cdTitleInput, setCdTitleInput] = useState('');
  const [cdDateInput, setCdDateInput] = useState('');

  // Stati Domanda del Giorno
  const { dateKey, question: todayQuestion } = getTodayQuestionInfo();
  const [questionDoc, setQuestionDoc] = useState<any>(null);
  const [myAnswerInput, setMyAnswerInput] = useState('');
  const [isSavingAnswer, setIsSavingAnswer] = useState(false);
  const [isEditingMyAnswer, setIsEditingMyAnswer] = useState(false);

  const isLegacy = coupleId === 'TIZZI-SOFIA' || coupleData?.isLegacy === true;
  const activeUserName = userName || localStorage.getItem('userName') || 'Utente';

  // Data inizio relazione dinamica dalle Impostazioni
  const startDateStr = coupleData?.startDate || '2026-03-16';
  const dataInizio = new Date(`${startDateStr}T00:00:00`);
  const giorniInsieme = Math.max(
    0,
    Math.floor((new Date().getTime() - dataInizio.getTime()) / (1000 * 60 * 60 * 24))
  );

  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Ascolto Countdown Multipli
  useEffect(() => {
    if (!coupleId) return;
    const countdownsRef = isLegacy
      ? doc(db, 'settings', 'countdowns')
      : doc(db, 'couples', coupleId, 'settings', 'countdowns');

    const unsubscribe = onSnapshot(countdownsRef, async (docSnap) => {
      if (docSnap.exists()) {
        const items = docSnap.data()?.items || [];
        setCountdowns(items);
      } else if (isLegacy) {
        try {
          const oldSnap = await getDoc(doc(db, 'settings', 'countdown'));
          if (oldSnap.exists() && oldSnap.data()?.title) {
            const migrated: CountdownItem[] = [
              {
                id: 'legacy-1',
                title: oldSnap.data().title,
                date: oldSnap.data().date,
              },
            ];
            await setDoc(countdownsRef, { items: migrated });
            setCountdowns(migrated);
          } else {
            setCountdowns([]);
          }
        } catch (err) {
          console.error('Errore migrazione countdown:', err);
        }
      } else {
        setCountdowns([]);
      }
    });

    return () => unsubscribe();
  }, [coupleId, isLegacy]);

  // Ascolto Domanda del Giorno
  useEffect(() => {
    if (!coupleId) return;
    const questionRef = isLegacy
      ? doc(db, 'settings', `question_${dateKey}`)
      : doc(db, 'couples', coupleId, 'questions', dateKey);

    const unsubscribe = onSnapshot(questionRef, (snap) => {
      if (snap.exists()) {
        setQuestionDoc(snap.data());
      } else {
        setQuestionDoc(null);
      }
    });

    return () => unsubscribe();
  }, [coupleId, isLegacy, dateKey]);

  const openAddCountdown = () => {
    setEditingCountdownId(null);
    setCdTitleInput('');
    setCdDateInput('');
    setIsCountdownModalOpen(true);
  };

  const openEditCountdown = (item: CountdownItem) => {
    setEditingCountdownId(item.id);
    setCdTitleInput(item.title);
    setCdDateInput(item.date ? item.date.replace(' ', 'T').slice(0, 16) : '');
    setIsCountdownModalOpen(true);
  };

  const handleSaveCountdown = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coupleId || !cdTitleInput.trim() || !cdDateInput) return;

    const cleanTitle = cdTitleInput.trim();
    const isEditing = !!editingCountdownId;

    const countdownsRef = isLegacy
      ? doc(db, 'settings', 'countdowns')
      : doc(db, 'couples', coupleId, 'settings', 'countdowns');

    let updatedList: CountdownItem[];
    if (editingCountdownId) {
      updatedList = countdowns.map((c) =>
        c.id === editingCountdownId
          ? { ...c, title: cleanTitle, date: cdDateInput }
          : c
      );
    } else {
      updatedList = [
        ...countdowns,
        {
          id: `cd_${Date.now()}`,
          title: cleanTitle,
          date: cdDateInput,
        },
      ];
    }

    try {
      await setDoc(countdownsRef, { items: updatedList });

      const formattedDate = new Date(cdDateInput).toLocaleDateString('it-IT', {
        day: 'numeric',
        month: 'long',
      });

      sendPushToPartner({
        coupleData,
        senderId: userId,
        title: isEditing ? 'Countdown aggiornato ⏳' : 'Nuovo Countdown ⏳',
        body: `${activeUserName} ha ${isEditing ? 'modificato' : 'aggiunto'}: "${cleanTitle}" (${formattedDate})`,
        url: '/',
      });

      setIsCountdownModalOpen(false);
    } catch (error) {
      console.error('Errore salvataggio countdown:', error);
    }
  };

  const handleDeleteCountdown = async (id: string) => {
    if (!coupleId) return;
    if (!window.confirm('Vuoi eliminare questo countdown?')) return;

    const countdownsRef = isLegacy
      ? doc(db, 'settings', 'countdowns')
      : doc(db, 'couples', coupleId, 'settings', 'countdowns');

    const updatedList = countdowns.filter((c) => c.id !== id);
    try {
      await setDoc(countdownsRef, { items: updatedList });
    } catch (error) {
      console.error('Errore eliminazione countdown:', error);
    }
  };

  const getCountdownString = (dateStr: string) => {
    if (!dateStr) return '--g --o --m --s';
    const isoReady = dateStr.includes('T') ? dateStr : dateStr.replace(' ', 'T');
    const target = new Date(isoReady);
    if (isNaN(target.getTime())) return '--g --o --m --s';

    const diff = target.getTime() - time.getTime();
    if (diff <= 0) return 'Evento iniziato!';

    const gg = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hh = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const mm = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    const ss = Math.floor((diff % (1000 * 60)) / 1000);

    return `${gg}g ${hh}o ${mm}m ${ss}s`;
  };

  const handleSaveDailyAnswer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coupleId || !myAnswerInput.trim()) return;

    const answerKey = userId || activeUserName;
    const questionRef = isLegacy
      ? doc(db, 'settings', `question_${dateKey}`)
      : doc(db, 'couples', coupleId, 'questions', dateKey);

    try {
      setIsSavingAnswer(true);
      const existingAnswers = questionDoc?.answers || {};
      await setDoc(
        questionRef,
        {
          question: todayQuestion,
          date: dateKey,
          answers: {
            ...existingAnswers,
            [answerKey]: {
              name: activeUserName,
              text: myAnswerInput.trim(),
              answeredAt: new Date().toISOString(),
            },
          },
        },
        { merge: true }
      );

      const partnerHasAnswered = Object.keys(existingAnswers).some((k) => k !== answerKey);

      sendPushToPartner({
        coupleData,
        senderId: userId,
        title: partnerHasAnswered ? 'Risposte sbloccate! 🔓' : 'Domanda del Giorno ✨',
        body: partnerHasAnswered
          ? `${activeUserName} ha risposto: apri l'app per leggere la risposta.`
          : `${activeUserName} ha risposto! Rispondi anche tu per sbloccare.`,
        url: '/',
      });

      setIsEditingMyAnswer(false);
    } catch (err) {
      console.error('Errore salvataggio risposta:', err);
    } finally {
      setIsSavingAnswer(false);
    }
  };

  const compressImage = (dataUrl: string) => {
    return new Promise<string>((resolve) => {
      const img = new Image();
      img.src = dataUrl;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxSize = 800;
        let width = img.width,
          height = img.height;
        if (width > height) {
          if (width > maxSize) {
            height *= maxSize / width;
            width = maxSize;
          }
        } else {
          if (height > maxSize) {
            width *= maxSize / height;
            height = maxSize;
          }
        }
        canvas.width = width;
        canvas.height = height;
        canvas.getContext('2d')?.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.7));
      };
    });
  };

  const sendAction = async (imgData: string | null = null, msgText: string = '') => {
    if (!coupleId) return;
    try {
      setIsUploading(true);
      let finalImgUrl = null;

      if (imgData) {
        const imgPath = isLegacy
          ? `uploads/${Date.now()}_${activeUserName}.jpg`
          : `couples/${coupleId}/uploads/${Date.now()}_${activeUserName}.jpg`;
        const storageRef = ref(storage, imgPath);
        await uploadString(storageRef, imgData, 'data_url');
        finalImgUrl = await getDownloadURL(storageRef);
      }

      const messagesRef = isLegacy
        ? collection(db, 'messages')
        : collection(db, 'couples', coupleId, 'messages');

      await addDoc(messagesRef, {
        sender: activeUserName,
        img: finalImgUrl,
        text: msgText,
        timestamp: serverTimestamp(),
      });

      sendPushToPartner({
        coupleData,
        senderId: userId,
        title: `${activeUserName} ❤️`,
        body: msgText
          ? msgText
          : imgData
            ? 'Ti ha inviato una foto!'
            : 'Ti ha mandato un cuore!',
        url: msgText || imgData ? '/chat' : '/',
      });

      setTempImg(null);
      setTextMsg('');
      setShowOptions(false);
      setIsUploading(false);
    } catch (e) {
      console.error('Errore:', e);
      setIsUploading(false);
    }
  };

  const oggiStr = new Date().toLocaleDateString();
  const messaggiOggi = messages.filter((m: any) =>
    m.timestamp?.toDate ? m.timestamp.toDate().toLocaleDateString() === oggiStr : false
  ).length;

  const registeredNames: string[] = Object.values(coupleData?.memberNames || {});
  const partner1Name = isLegacy
    ? 'Tizzi'
    : registeredNames[0] || activeUserName || 'Tu';
  const partner2Name = isLegacy
    ? 'Sofia'
    : registeredNames[1] || 'Partner';

  const cuoriPartner1 = messages.filter(
    (m: any) => m.sender?.trim().toLowerCase() === partner1Name.trim().toLowerCase()
  ).length;
  const cuoriPartner2 = messages.filter(
    (m: any) => m.sender?.trim().toLowerCase() === partner2Name.trim().toLowerCase()
  ).length;

  const answerKey = userId || activeUserName;
  const answersMap = questionDoc?.answers || {};
  const myAnswerObj = answersMap[answerKey];
  const partnerEntry = Object.entries(answersMap).find(([key]) => key !== answerKey);
  const partnerAnswerObj = partnerEntry ? (partnerEntry[1] as any) : null;
  const bothAnswered = !!myAnswerObj && !!partnerAnswerObj;

  return (
    <div className="flex flex-col h-full p-4 pt-16 overflow-y-auto pb-28 text-white">
      <button
        onClick={() => window.location.reload()}
        className="absolute top-12 right-3 bg-black/30 border border-white/15 w-8 h-8 rounded-full z-50 backdrop-blur-md flex items-center justify-center hover:bg-black/50 active:scale-95 transition"
      >
        <RefreshCw size={14} />
      </button>

      {/* Box Ora e Data */}
      <div className="bg-black/40 backdrop-blur-md p-4 rounded-3xl border border-white/10 text-center mb-4">
        <h1 className="text-4xl font-bold leading-tight">
          {time.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </h1>
        <div className="mt-2 bg-white/10 py-1 px-3 rounded-full inline-block text-xs font-medium uppercase tracking-widest">
          {new Date().toLocaleDateString('it-IT', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          })}
        </div>
        <p className="text-red-400 text-sm font-bold mt-2">{giorniInsieme} giorni insieme</p>
      </div>

      {/* Statistiche */}
      <div className="grid grid-cols-4 gap-2 mb-5">
        <div className="bg-white/10 backdrop-blur-md p-2 rounded-xl text-center border border-white/5">
          <p className="text-[9px] opacity-70">Oggi</p>
          <p className="text-lg font-bold">{messaggiOggi}</p>
        </div>
        <div className="bg-white/10 backdrop-blur-md p-2 rounded-xl text-center border border-white/5">
          <p className="text-[9px] opacity-70">Tot.</p>
          <p className="text-lg font-bold">{messages.length}</p>
        </div>
        <div className="bg-blue-600/20 backdrop-blur-md p-2 rounded-xl text-center border border-blue-500/20">
          <p className="text-[9px] opacity-70 truncate">{partner1Name}</p>
          <p className="text-lg font-bold">{cuoriPartner1}</p>
        </div>
        <div className="bg-pink-600/20 backdrop-blur-md p-2 rounded-xl text-center border border-pink-500/20">
          <p className="text-[9px] opacity-70 truncate">{partner2Name}</p>
          <p className="text-lg font-bold">{cuoriPartner2}</p>
        </div>
      </div>

      {/* DOMANDA DEL GIORNO */}
      <div className="bg-black/45 backdrop-blur-md p-4 rounded-3xl mb-5 border border-white/10 shadow-lg space-y-3">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-300">
            <Sparkles size={13} /> Domanda del Giorno
          </span>
          {bothAnswered ? (
            <span className="flex items-center gap-1 text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full font-semibold">
              <Unlock size={10} /> Sbloccata
            </span>
          ) : (
            <span className="flex items-center gap-1 text-[10px] bg-white/10 text-white/60 px-2 py-0.5 rounded-full font-semibold">
              <Lock size={10} /> Segreta
            </span>
          )}
        </div>

        <p className="text-sm font-bold leading-snug text-white">{todayQuestion}</p>

        {!bothAnswered && partnerAnswerObj && (
          <div className="bg-amber-500/15 border border-amber-400/30 rounded-2xl p-3 flex items-center gap-2.5 text-xs text-amber-200">
            <Lock size={16} className="shrink-0 text-amber-300" />
            <span>
              <strong>{partnerAnswerObj.name || partner2Name}</strong> ha già risposto! Scrivi la tua risposta per sbloccarla.
            </span>
          </div>
        )}

        {!myAnswerObj || isEditingMyAnswer ? (
          <form onSubmit={handleSaveDailyAnswer} className="flex gap-2 pt-1">
            <input
              type="text"
              value={myAnswerInput}
              onChange={(e) => setMyAnswerInput(e.target.value)}
              placeholder="Scrivi la tua risposta..."
              className="flex-1 bg-white/10 border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white placeholder-white/40 focus:outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={isSavingAnswer || !myAnswerInput.trim()}
              className="bg-amber-500 text-black font-bold px-3.5 rounded-xl text-xs flex items-center gap-1 active:scale-95 transition disabled:opacity-40"
            >
              <Send size={13} />
            </button>
          </form>
        ) : (
          <div className="space-y-2.5 pt-1">
            <div className="bg-white/10 border border-white/10 rounded-2xl p-3">
              <div className="flex items-center justify-between mb-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-red-300">
                  {activeUserName} (Tu)
                </span>
                {!bothAnswered && (
                  <button
                    type="button"
                    onClick={() => {
                      setMyAnswerInput(myAnswerObj.text);
                      setIsEditingMyAnswer(true);
                    }}
                    className="text-[10px] text-white/50 hover:text-white underline"
                  >
                    Modifica
                  </button>
                )}
              </div>
              <p className="text-xs text-white/90 leading-relaxed">{myAnswerObj.text}</p>
            </div>

            {bothAnswered ? (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-gradient-to-r from-red-500/20 to-amber-500/20 border border-amber-400/30 rounded-2xl p-3"
              >
                <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-300 mb-1">
                  {partnerAnswerObj.name || partner2Name}
                </span>
                <p className="text-xs text-white leading-relaxed">{partnerAnswerObj.text}</p>
              </motion.div>
            ) : (
              <div className="bg-black/30 border border-white/5 rounded-2xl p-3 flex items-center gap-2 text-xs text-white/50 italic">
                <Lock size={13} />
                <span>In attesa della risposta del tuo partner per sbloccare...</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* COUNTDOWN MULTIPLI */}
      <div className="mb-6 space-y-2.5">
        <div className="flex items-center justify-between px-1">
          <p className="text-[10px] uppercase opacity-70 tracking-wider font-bold">
            I Nostri Countdown ({countdowns.length})
          </p>
          <button
            onClick={openAddCountdown}
            className="flex items-center gap-1 bg-white/15 hover:bg-white/25 border border-white/15 px-2.5 py-1 rounded-full text-[11px] font-bold active:scale-95 transition"
          >
            <Plus size={12} /> Aggiungi
          </button>
        </div>

        {countdowns.length === 0 ? (
          <div
            onClick={openAddCountdown}
            className="bg-gradient-to-r from-red-600/20 to-purple-600/20 backdrop-blur-md p-4 rounded-3xl border border-white/10 flex justify-between items-center cursor-pointer"
          >
            <div>
              <p className="font-bold text-sm">Nessun countdown attivo</p>
              <p className="text-xs text-white/60 mt-0.5">Tocca qui per aggiungere una data speciale</p>
            </div>
            <Plus size={18} className="text-red-400" />
          </div>
        ) : (
          <div className="space-y-2.5">
            {countdowns.map((cd) => (
              <div
                key={cd.id}
                className="bg-gradient-to-r from-red-600/20 to-purple-600/20 backdrop-blur-md p-4 rounded-3xl border border-white/10 flex justify-between items-center"
              >
                <div className="pr-2">
                  <p className="font-bold text-base leading-tight">{cd.title}</p>
                  <p className="text-sm font-mono text-red-400 mt-1 font-bold">
                    {getCountdownString(cd.date)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => openEditCountdown(cd)}
                    className="p-2 bg-white/10 rounded-full hover:bg-white/20 transition-colors"
                    aria-label="Modifica countdown"
                  >
                    <Edit2 size={14} />
                  </button>
                  <button
                    onClick={() => handleDeleteCountdown(cd.id)}
                    className="p-2 bg-red-500/15 text-red-300 rounded-full hover:bg-red-500/30 transition-colors"
                    aria-label="Elimina countdown"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pulsantone Cuore */}
      <div className="flex flex-col items-center mb-8 gap-4">
        <motion.button
          whileTap={{ scale: 0.9 }}
          onClick={() => setShowOptions(!showOptions)}
          className="w-32 h-32 bg-red-600 rounded-full shadow-lg text-5xl flex items-center justify-center border border-red-500/50"
        >
          ❤️
        </motion.button>

        <AnimatePresence>
          {showOptions && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="flex flex-col gap-2 w-full max-w-[250px] bg-black/50 backdrop-blur-md p-3 rounded-3xl border border-white/10"
            >
              <button
                onClick={() => sendAction(null)}
                className="bg-white/10 p-3 rounded-xl text-sm font-bold"
              >
                Solo Cuore
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="bg-white/10 p-3 rounded-xl text-sm font-bold"
              >
                Cuore con Foto
              </button>
              <div className="flex gap-2">
                <input
                  placeholder="Scrivi..."
                  value={textMsg}
                  onChange={(e) => setTextMsg(e.target.value)}
                  className="bg-white/5 p-3 rounded-xl flex-1 text-sm text-white focus:outline-none border border-white/10"
                />
                <button
                  onClick={() => sendAction(null, textMsg)}
                  className="bg-red-500 px-4 rounded-xl font-bold"
                >
                  OK
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <input
        type="file"
        ref={fileInputRef}
        hidden
        accept="image/*"
        onChange={async (e) => {
          if (e.target.files?.[0]) {
            const reader = new FileReader();
            reader.onload = async (ev) =>
              setTempImg(await compressImage(ev.target?.result as string));
            reader.readAsDataURL(e.target.files[0]);
          }
        }}
      />

      {/* Attività Live */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold opacity-50 uppercase px-2 flex items-center gap-2">
          Attività live (ultimi 10)
          <span className="normal-case text-[10px] opacity-70 italic text-red-300">
            (clicca per espandere)
          </span>
        </h3>
        {messages.slice(0, 10).map((m: any) => {
          const d = m.timestamp?.toDate ? m.timestamp.toDate() : new Date();
          return (
            <div
              key={m.id}
              onClick={() => setSelectedLiveMessage(m)}
              className="bg-black/40 p-3 rounded-xl text-xs flex justify-between items-center border border-white/5 active:bg-white/5 cursor-pointer transition-all hover:bg-white/5"
            >
              <span className="flex-1 font-bold">
                {m.sender}{' '}
                <span className="font-normal opacity-80">
                  {m.img && m.text
                    ? 'cuore, foto e testo'
                    : m.img
                      ? 'cuore e foto'
                      : m.text
                        ? `testo: "${m.text.substring(0, 10)}..."`
                        : 'un cuore'}
                </span>
              </span>
              <div className="flex items-center gap-1 ml-2">
                <span className="bg-white/10 px-1.5 py-0.5 rounded">
                  {d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                <ChevronRight size={16} className="text-red-400 opacity-70 ml-1" />
              </div>
            </div>
          );
        })}
      </div>

      {/* MODALI GLOBALI SOPRA LA BARRA DI NAVIGAZIONE */}
      {createPortal(
        <>
          <AnimatePresence>
            {isCountdownModalOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsCountdownModalOpen(false)}
                className="fixed inset-0 z-[300] bg-black/80 backdrop-blur-md p-6 flex items-center justify-center text-white"
              >
                <motion.form
                  initial={{ scale: 0.95, y: 15 }}
                  animate={{ scale: 1, y: 0 }}
                  exit={{ scale: 0.95, y: 15 }}
                  onSubmit={handleSaveCountdown}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-sm bg-zinc-900 border border-white/15 rounded-3xl p-5 space-y-4 shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-white/10 pb-3">
                    <h3 className="text-base font-bold text-red-400">
                      {editingCountdownId ? 'Modifica Countdown' : 'Nuovo Countdown'}
                    </h3>
                    <button
                      type="button"
                      onClick={() => setIsCountdownModalOpen(false)}
                      className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs text-white/60 mb-1">Titolo evento</label>
                    <input
                      type="text"
                      required
                      placeholder="Es. Il nostro prossimo viaggio"
                      value={cdTitleInput}
                      onChange={(e) => setCdTitleInput(e.target.value)}
                      className="w-full bg-white/10 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-red-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs text-white/60 mb-1">Data e ora</label>
                    <input
                      type="datetime-local"
                      required
                      value={cdDateInput}
                      onChange={(e) => setCdDateInput(e.target.value)}
                      className="w-full bg-white/10 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-red-400"
                    />
                  </div>

                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setIsCountdownModalOpen(false)}
                      className="flex-1 py-2.5 rounded-xl bg-white/10 text-xs font-bold"
                    >
                      Annulla
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 rounded-xl bg-red-600 text-xs font-bold shadow-lg"
                    >
                      Salva
                    </button>
                  </div>
                </motion.form>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {selectedLiveMessage && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[300] bg-black/90 backdrop-blur-md p-6 flex flex-col justify-center items-center text-white"
              >
                <button
                  onClick={() => setSelectedLiveMessage(null)}
                  className="absolute top-6 right-6 bg-white/10 p-3 rounded-full text-white"
                >
                  <X size={20} />
                </button>

                <div className="w-full max-w-sm bg-white/5 border border-white/10 p-4 rounded-3xl flex flex-col gap-4 text-center">
                  <div>
                    <p className="text-lg font-bold text-red-400">{selectedLiveMessage.sender}</p>
                    <p className="text-[10px] opacity-50">
                      {selectedLiveMessage.timestamp?.toDate
                        ? selectedLiveMessage.timestamp.toDate().toLocaleString('it-IT')
                        : new Date().toLocaleString('it-IT')}
                    </p>
                  </div>

                  {selectedLiveMessage.img ? (
                    <div className="w-full max-h-[50vh] rounded-2xl overflow-hidden bg-black/20 border border-white/10 flex items-center justify-center">
                      <img
                        src={selectedLiveMessage.img}
                        alt="Foto Live"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="text-6xl my-4 animate-pulse">❤️</div>
                  )}

                  {selectedLiveMessage.text && (
                    <div className="bg-black/30 p-4 rounded-xl border border-white/5">
                      <p className="text-sm text-white text-left italic">
                        "{selectedLiveMessage.text}"
                      </p>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {tempImg && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[300] bg-black/90 backdrop-blur-md p-6 flex flex-col justify-center text-white"
              >
                <img src={tempImg} className="w-full rounded-3xl mb-4 max-h-[60vh] object-contain" />
                <div className="flex gap-2 mb-4">
                  <input
                    placeholder="Aggiungi messaggio..."
                    value={textMsg}
                    onChange={(e) => setTextMsg(e.target.value)}
                    className="bg-white/5 p-4 rounded-2xl flex-1 text-sm text-white focus:outline-none border border-white/10"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setTempImg(null)}
                    disabled={isUploading}
                    className="bg-white/10 flex-1 py-4 rounded-2xl font-bold text-sm"
                  >
                    Annulla
                  </button>
                  <button
                    onClick={() => sendAction(tempImg, textMsg)}
                    disabled={isUploading}
                    className="bg-red-600 flex-[2] py-4 rounded-2xl font-bold text-sm"
                  >
                    {isUploading ? 'Invio in corso...' : 'Invia'}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>,
        document.body
      )}
    </div>
  );
}
