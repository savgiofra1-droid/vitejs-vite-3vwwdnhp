import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Sparkles, Lock, Send, Calendar, Heart, Search } from 'lucide-react';
import { collection, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { getTodayQuestionInfo } from './dailyQuestions';

const MOOD_PRESETS = [
  { emoji: '🥺', label: 'Mi manchi' },
  { emoji: '❤️', label: 'Ti penso' },
  { emoji: '😊', label: 'Felice' },
  { emoji: '📚', label: 'Studio / Lavoro' },
  { emoji: '😴', label: 'Ho sonno' },
  { emoji: '🍔', label: 'Ho fame' },
  { emoji: '🎉', label: 'Voglia di uscire' },
  { emoji: '🧘', label: 'Relax' },
  { emoji: '😤', label: 'Stressato/a' },
  { emoji: '🤒', label: 'Un po’ giù' },
];

interface DiarioProps {
  userId?: string;
  userName?: string | null;
  coupleId?: string | null;
  coupleData?: any;
}

export default function Diario({
  userId,
  userName,
  coupleId,
  coupleData,
}: DiarioProps) {
  const activeUserName = userName || localStorage.getItem('userName') || 'Utente';
  const myKey = userId || activeUserName;
  const isLegacy = coupleId === 'TIZZI-SOFIA' || coupleData?.isLegacy === true;

  const [noteInput, setNoteInput] = useState('');
  const [savingMood, setSavingMood] = useState(false);
  const [historyList, setHistoryList] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const { dateKey: todayDateKey } = getTodayQuestionInfo();

  const moodsMap = coupleData?.moods || {};
  const myMood = moodsMap[myKey] || null;
  const partnerMoodEntry = Object.entries(moodsMap).find(([key]) => key !== myKey);
  const partnerMood = partnerMoodEntry ? (partnerMoodEntry[1] as any) : null;

  const registeredNames: string[] = Object.values(coupleData?.memberNames || {});
  const partnerFallbackName =
    registeredNames.find((n) => n && n !== activeUserName) ||
    (isLegacy ? (activeUserName === 'Tizzi' ? 'Sofia' : 'Tizzi') : 'Partner');

  useEffect(() => {
    if (myMood?.note !== undefined) {
      setNoteInput(myMood.note);
    }
  }, [myMood?.note]);

  // Carica SOLO le domande a cui almeno uno dei due ha già risposto
  useEffect(() => {
    if (!coupleId) return;

    const filterAnsweredQuestions = (rawDocs: any[]) => {
      return rawDocs
        .filter((item) => {
          const answersObj = item.answers || {};
          const validResponses = Object.values(answersObj).filter(
            (ans: any) => ans && typeof ans.text === 'string' && ans.text.trim().length > 0
          );
          return validResponses.length > 0;
        })
        .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
    };

    if (isLegacy) {
      const unsubscribe = onSnapshot(collection(db, 'settings'), (snap) => {
        const mapped = snap.docs
          .filter((d) => d.id.startsWith('question_'))
          .map((d) => ({
            dateKey: d.id.replace('question_', ''),
            ...d.data(),
          }));
        setHistoryList(filterAnsweredQuestions(mapped));
      });
      return () => unsubscribe();
    } else {
      const unsubscribe = onSnapshot(
        collection(db, 'couples', coupleId, 'questions'),
        (snap) => {
          const mapped = snap.docs.map((d) => ({
            dateKey: d.id,
            ...d.data(),
          }));
          setHistoryList(filterAnsweredQuestions(mapped));
        }
      );
      return () => unsubscribe();
    }
  }, [coupleId, isLegacy]);

  const handleSelectMood = async (emoji: string, label: string) => {
    if (!coupleId) return;
    setSavingMood(true);
    try {
      await updateDoc(doc(db, 'couples', coupleId), {
        [`moods.${myKey}`]: {
          emoji,
          label,
          note: noteInput.trim(),
          name: activeUserName,
          updatedAt: new Date().toISOString(),
        },
      });
    } catch (err) {
      console.error('Errore aggiornamento mood:', err);
    } finally {
      setSavingMood(false);
    }
  };

  const handleSaveMoodNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coupleId) return;
    const currentEmoji = myMood?.emoji || '❤️';
    const currentLabel = myMood?.label || 'Ti penso';
    await handleSelectMood(currentEmoji, currentLabel);
  };

  const formatMoodTime = (isoString?: string) => {
    if (!isoString) return '';
    try {
      const d = new Date(isoString);
      const today = new Date();
      const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      if (d.toDateString() === today.toDateString()) return `Oggi alle ${timeStr}`;
      return `${d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })} alle ${timeStr}`;
    } catch {
      return '';
    }
  };

  const formatQuestionDate = (dKey: string) => {
    try {
      const d = new Date(`${dKey}T00:00:00`);
      return d.toLocaleDateString('it-IT', {
        weekday: 'short',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
    } catch {
      return dKey;
    }
  };

  const filteredHistory = historyList.filter((item) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const inQuestion = item.question?.toLowerCase().includes(q);
    const inAnswers = Object.values(item.answers || {}).some((a: any) =>
      a?.text?.toLowerCase().includes(q)
    );
    return inQuestion || inAnswers;
  });

  return (
    <div className="flex flex-col h-full p-4 pt-16 overflow-y-auto pb-28 text-white space-y-6">
      {/* Intestazione */}
      <div className="text-center">
        <h2 className="text-2xl font-bold uppercase tracking-widest italic text-red-400 drop-shadow-md">
          Diario
        </h2>
        <p className="text-xs text-white/60 mt-1">Mood live e domande già risposte</p>
      </div>

      {/* SEZIONE 1: MOOD LIVE */}
      <div className="bg-black/45 backdrop-blur-md border border-white/10 rounded-3xl p-4 space-y-4 shadow-xl">
        <div className="flex items-center gap-2">
          <Heart size={16} className="text-red-400" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-white/80">
            Come state adesso
          </h3>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {/* Il mio stato */}
          <div className="bg-red-600/15 border border-red-500/30 rounded-2xl p-3 flex flex-col items-center text-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-red-300 mb-1">
              {activeUserName} (Tu)
            </span>
            <span className="text-4xl my-1">{myMood?.emoji || '✨'}</span>
            <span className="text-xs font-bold text-white">
              {myMood?.label || 'Scegli mood'}
            </span>
            {myMood?.note && (
              <p className="text-[11px] text-white/75 italic mt-1 line-clamp-2">
                "{myMood.note}"
              </p>
            )}
            {myMood?.updatedAt && (
              <span className="text-[9px] text-white/40 mt-1.5 font-mono">
                {formatMoodTime(myMood.updatedAt)}
              </span>
            )}
          </div>

          {/* Stato del Partner */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-3 flex flex-col items-center text-center">
            <span className="text-[10px] font-bold uppercase tracking-wider text-white/60 mb-1">
              {partnerMood?.name || partnerFallbackName}
            </span>
            <span className="text-4xl my-1">{partnerMood?.emoji || '💭'}</span>
            <span className="text-xs font-bold text-white">
              {partnerMood?.label || 'Nessuno stato'}
            </span>
            {partnerMood?.note && (
              <p className="text-[11px] text-white/75 italic mt-1 line-clamp-2">
                "{partnerMood.note}"
              </p>
            )}
            {partnerMood?.updatedAt && (
              <span className="text-[9px] text-white/40 mt-1.5 font-mono">
                {formatMoodTime(partnerMood.updatedAt)}
              </span>
            )}
          </div>
        </div>

        {/* Griglia selezione veloce Mood */}
        <div>
          <p className="text-[10px] uppercase tracking-wider text-white/50 mb-2 font-semibold">
            Aggiorna il tuo mood con un tocco:
          </p>
          <div className="grid grid-cols-5 gap-1.5">
            {MOOD_PRESETS.map((m) => {
              const isSelected = myMood?.label === m.label;
              return (
                <motion.button
                  key={m.label}
                  whileTap={{ scale: 0.9 }}
                  disabled={savingMood}
                  onClick={() => handleSelectMood(m.emoji, m.label)}
                  className={`p-2 rounded-xl border flex flex-col items-center justify-center gap-1 transition ${
                    isSelected
                      ? 'bg-red-600/35 border-red-400 shadow-md'
                      : 'bg-white/5 border-white/10 hover:bg-white/10'
                  }`}
                >
                  <span className="text-xl">{m.emoji}</span>
                  <span className="text-[9px] font-medium leading-tight text-center line-clamp-1">
                    {m.label}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Nota personalizzata veloce */}
        <form onSubmit={handleSaveMoodNote} className="flex gap-2 pt-1">
          <input
            type="text"
            maxLength={60}
            value={noteInput}
            onChange={(e) => setNoteInput(e.target.value)}
            placeholder="Aggiungi una nota breve (es. Sto tornando a casa)..."
            className="flex-1 bg-white/10 border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-white/40 focus:outline-none focus:border-red-400"
          />
          <button
            type="submit"
            disabled={savingMood}
            className="bg-red-600 px-3 rounded-xl text-xs font-bold flex items-center justify-center active:scale-95 transition"
          >
            <Send size={13} />
          </button>
        </form>
      </div>

      {/* SEZIONE 2: STORICO DOMANDE GIÀ FATTE */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-amber-300" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-white/80">
              Domande Già Fatte ({historyList.length})
            </h3>
          </div>
        </div>

        {historyList.length > 2 && (
          <div className="relative">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cerca tra le domande o risposte..."
              className="w-full bg-black/40 border border-white/10 rounded-2xl pl-9 pr-4 py-2.5 text-xs text-white placeholder-white/40 focus:outline-none focus:border-amber-400/50"
            />
          </div>
        )}

        {filteredHistory.length === 0 ? (
          <div className="bg-black/35 border border-white/10 rounded-3xl p-6 text-center text-xs text-white/50">
            {historyList.length === 0
              ? 'Nessuna domanda risposta ancora. Rispondi alla domanda nella Home per iniziare il vostro diario!'
              : 'Nessun risultato trovato per questa ricerca.'}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredHistory.map((item) => {
              const answers = item.answers || {};
              const myAns = answers[myKey];
              const partnerEntry = Object.entries(answers).find(([k]) => k !== myKey);
              const partnerAns = partnerEntry ? (partnerEntry[1] as any) : null;

              const isToday = item.dateKey === todayDateKey;
              const hidePartnerToday = isToday && !myAns && !!partnerAns;

              return (
                <div
                  key={item.dateKey}
                  className="bg-black/45 backdrop-blur-md border border-white/10 rounded-3xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between text-[10px] text-amber-300/80 font-mono uppercase">
                    <span className="flex items-center gap-1">
                      <Calendar size={11} /> {formatQuestionDate(item.dateKey)}
                    </span>
                    {isToday && (
                      <span className="bg-amber-500/20 text-amber-200 px-2 py-0.5 rounded-full font-sans font-bold">
                        Oggi
                      </span>
                    )}
                  </div>

                  <p className="text-sm font-bold text-white leading-snug">{item.question}</p>

                  <div className="space-y-2 pt-1">
                    {/* Risposta mia */}
                    <div className="bg-white/5 border border-white/10 rounded-2xl p-2.5">
                      <span className="block text-[10px] font-bold text-red-300 uppercase mb-0.5">
                        {activeUserName}
                      </span>
                      <p className="text-xs text-white/90">
                        {myAns?.text || (
                          <span className="italic text-white/40">Non hai ancora risposto</span>
                        )}
                      </p>
                    </div>

                    {/* Risposta partner */}
                    <div className="bg-white/5 border border-white/10 rounded-2xl p-2.5">
                      <span className="block text-[10px] font-bold text-amber-300 uppercase mb-0.5">
                        {partnerAns?.name || partnerFallbackName}
                      </span>
                      {hidePartnerToday ? (
                        <p className="text-xs text-amber-200/80 italic flex items-center gap-1.5">
                          <Lock size={12} /> Rispondi nella Home alla domanda di oggi per sbloccare!
                        </p>
                      ) : (
                        <p className="text-xs text-white/90">
                          {partnerAns?.text || (
                            <span className="italic text-white/40">In attesa di risposta</span>
                          )}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}