import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
  doc,
  updateDoc,
  addDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { ref, uploadString, getDownloadURL } from 'firebase/storage';
import { auth, db, storage } from './firebase';
import { sendPushToPartner } from './notifications';
import { CornerDownRight, Send, X, Gift, Image as ImageIcon, MessageSquare } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

// Ridimensiona la foto (max 800px, JPEG) prima di caricarla
function compressPhoto(file: File) {
  return new Promise<string>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 800 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.7));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Foto non leggibile'));
    };
    img.src = url;
  });
}

interface ChatProps {
  userName: string;
  coupleId?: string | null;
  coupleData?: any;
}

export default function Chat({ userName, coupleId, coupleData }: ChatProps) {
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [msgLimit, setMsgLimit] = useState(80);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');

  const [activeTab, setActiveTab] = useState<'bacheca' | 'foto'>('bacheca');
  const [selectedPhotoMsg, setSelectedPhotoMsg] = useState<any | null>(null);

  const [giftPopup, setGiftPopup] = useState<any | null>(null);
  const [isGiftOpened, setIsGiftOpened] = useState(false);

  // Barra di invio rapido
  const [newText, setNewText] = useState('');
  const [newPhoto, setNewPhoto] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const isInitialMount = useRef(true);

  const isLegacy = coupleId === 'TIZZI-SOFIA' || coupleData?.isLegacy === true;

  useEffect(() => {
    if (!coupleId) return;

    const messagesRef = isLegacy
      ? collection(db, 'messages')
      : collection(db, 'couples', coupleId, 'messages');

    const q = query(messagesRef, orderBy('timestamp', 'desc'), limit(msgLimit));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetched = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      setChatMessages(fetched.reverse());

      if (!isInitialMount.current) {
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added') {
            const data = change.doc.data();
            if (data.sender !== userName && (data.text || data.img)) {
              setGiftPopup({ id: change.doc.id, ...data });
              setIsGiftOpened(false);
            }
          }
        });
      } else {
        isInitialMount.current = false;
      }
    });
    return () => unsubscribe();
  }, [msgLimit, userName, coupleId, isLegacy]);

  useEffect(() => {
    if (activeTab === 'bacheca') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, replyingTo, giftPopup, activeTab]);

  const handleReplySubmit = async (msgId: string) => {
    if (!replyText.trim() || !coupleId) return;
    const cleanReply = replyText.trim();
    try {
      const msgDocRef = isLegacy
        ? doc(db, 'messages', msgId)
        : doc(db, 'couples', coupleId, 'messages', msgId);

      await updateDoc(msgDocRef, {
        reply: {
          sender: userName,
          text: cleanReply,
        },
      });

      sendPushToPartner({
        coupleData,
        senderId: auth.currentUser?.uid,
        title: `Risposta da ${userName} 💬`,
        body: cleanReply,
        url: '/chat',
      });

      setReplyingTo(null);
      setReplyText('');
    } catch (error) {
      console.error("Errore nell'invio della risposta:", error);
    }
  };

  const handlePhotoPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setNewPhoto(await compressPhoto(file));
    } catch (error) {
      console.error(error);
      alert('Non riesco a leggere questa foto. Provane un’altra.');
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = newText.trim();
    if ((!text && !newPhoto) || !coupleId || isSending) return;
    try {
      setIsSending(true);
      let imgUrl: string | null = null;
      if (newPhoto) {
        const path = isLegacy
          ? `uploads/${Date.now()}_${userName}.jpg`
          : `couples/${coupleId}/uploads/${Date.now()}_${userName}.jpg`;
        const storageRef = ref(storage, path);
        await uploadString(storageRef, newPhoto, 'data_url');
        imgUrl = await getDownloadURL(storageRef);
      }

      const messagesRef = isLegacy
        ? collection(db, 'messages')
        : collection(db, 'couples', coupleId, 'messages');

      await addDoc(messagesRef, {
        sender: userName,
        img: imgUrl,
        text,
        timestamp: serverTimestamp(),
      });

      sendPushToPartner({
        coupleData,
        senderId: auth.currentUser?.uid,
        title: `${userName} ❤️`,
        body: text || 'Ti ha inviato una foto!',
        url: '/chat',
      });

      setNewText('');
      setNewPhoto(null);
    } catch (error) {
      console.error('Errore invio messaggio:', error);
      alert('Invio non riuscito. Controlla la connessione e riprova.');
    } finally {
      setIsSending(false);
    }
  };

  const formatDateSeparator = (date: Date) => {
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    if (date.toDateString() === today.toDateString()) return 'OGGI';
    if (date.toDateString() === yesterday.toDateString()) return 'IERI';
    return date
      .toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' })
      .toUpperCase();
  };

  const displayMessages = chatMessages.filter((m) => m.img || m.text);
  const photoMessages = [...chatMessages].filter((m) => m.img).reverse();

  return (
    <div className="flex flex-col h-full text-white bg-transparent relative">
      {/* Intestazione con Selettore Bacheca / Foto */}
      <div className="p-4 pt-12 border-b border-white/10 bg-black/45 backdrop-blur-md sticky top-0 z-40 space-y-3">
        <h2 className="text-xl font-bold uppercase tracking-wider italic text-red-400 drop-shadow-md text-center">
          La Nostra Bacheca
        </h2>

        <div className="flex bg-white/10 p-1 rounded-2xl max-w-xs mx-auto border border-white/10">
          <button
            onClick={() => setActiveTab('bacheca')}
            className={`flex-1 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'bacheca'
                ? 'bg-red-600 text-white shadow-md'
                : 'text-white/60 hover:text-white'
            }`}
          >
            <MessageSquare size={13} /> Messaggi
          </button>
          <button
            onClick={() => setActiveTab('foto')}
            className={`flex-1 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition ${
              activeTab === 'foto'
                ? 'bg-red-600 text-white shadow-md'
                : 'text-white/60 hover:text-white'
            }`}
          >
            <ImageIcon size={13} /> Foto ❤️ ({photoMessages.length})
          </button>
        </div>
      </div>

      {activeTab === 'bacheca' ? (
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-6 pb-4 scroll-smooth">
          {displayMessages.length >= msgLimit && (
            <div className="text-center py-2">
              <button
                onClick={() => setMsgLimit((prev) => prev + 50)}
                className="text-xs bg-white/10 border border-white/10 px-3 py-1.5 rounded-full opacity-80 active:scale-95 transition-all font-semibold"
              >
                Carica precedenti
              </button>
            </div>
          )}

          {displayMessages.map((m, index) => {
            const isMe = m.sender === userName;
            const date = m.timestamp?.toDate ? m.timestamp.toDate() : new Date();
            const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

            const prevMsg = index > 0 ? displayMessages[index - 1] : null;
            const prevDate = prevMsg?.timestamp?.toDate ? prevMsg.timestamp.toDate() : null;
            const showSeparator = !prevDate || date.toDateString() !== prevDate.toDateString();

            return (
              <div key={m.id} className="space-y-4 flex flex-col">
                {showSeparator && (
                  <div className="flex justify-center my-4">
                    <span className="bg-black/50 border border-white/5 px-3 py-1 rounded-full text-[9px] font-bold tracking-widest text-white/60 backdrop-blur-sm">
                      {formatDateSeparator(date)}
                    </span>
                  </div>
                )}

                <div className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} relative group`}>
                  <span className="text-[9px] opacity-50 mb-1 px-1 font-semibold">{m.sender}</span>

                  <div
                    className={`p-3 rounded-2xl border backdrop-blur-sm relative min-w-[120px] max-w-[80%] ${
                      isMe
                        ? 'bg-red-600/30 border-red-500/40 rounded-tr-none text-right'
                        : 'bg-black/60 border-white/10 rounded-tl-none text-left'
                    }`}
                  >
                    {m.img && (
                      <img
                        src={m.img}
                        alt="media"
                        onClick={() => setSelectedPhotoMsg(m)}
                        className="w-full rounded-xl mb-2 max-h-48 object-cover border border-white/5 cursor-pointer hover:opacity-90 transition"
                      />
                    )}
                    {m.text && <p className="text-sm break-words leading-relaxed">{m.text}</p>}

                    <span className="block text-[8px] opacity-40 mt-2 font-mono">{timeStr}</span>

                    {m.reply && (
                      <div
                        className={`mt-3 pt-2 border-t border-white/20 text-left ${
                          isMe ? 'text-right' : 'text-left'
                        }`}
                      >
                        <span className="text-[9px] opacity-60 font-bold block mb-1 text-red-300">
                          {m.reply.sender} ha risposto:
                        </span>
                        <p className="text-sm italic opacity-90">{m.reply.text}</p>
                      </div>
                    )}
                  </div>

                  {!m.reply && (
                    <div className={`mt-1 flex flex-col ${isMe ? 'items-end' : 'items-start'}`}>
                      {replyingTo === m.id ? (
                        <div className="flex items-center gap-2 bg-black/60 p-1.5 rounded-xl border border-white/10 mt-1 backdrop-blur-md w-64 z-10 shadow-xl">
                          <input
                            autoFocus
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            placeholder="Scrivi una risposta..."
                            className="bg-transparent text-xs text-white px-2 focus:outline-none flex-1 placeholder-white/40"
                          />
                          <button
                            onClick={() => handleReplySubmit(m.id)}
                            className="bg-red-600 p-1.5 rounded-lg text-white active:scale-95"
                          >
                            <Send size={12} />
                          </button>
                          <button
                            onClick={() => {
                              setReplyingTo(null);
                              setReplyText('');
                            }}
                            className="bg-white/10 p-1.5 rounded-lg text-white/60 active:scale-95"
                          >
                            <X size={12} />
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setReplyingTo(m.id)}
                          className="flex items-center gap-1 text-[10px] uppercase font-bold text-white/40 hover:text-white/80 transition-colors px-1 py-1"
                        >
                          <CornerDownRight size={12} /> Rispondi
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={chatEndRef} />
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-4 pb-28">
          {photoMessages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-center opacity-50">
              <ImageIcon size={42} className="mb-3" />
              <p className="text-sm font-semibold">Nessuna foto inviata con il cuore</p>
              <p className="text-xs mt-1">Le foto che vi inviate compaiono qui!</p>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {photoMessages.map((m) => {
                const d = m.timestamp?.toDate ? m.timestamp.toDate() : new Date();
                return (
                  <motion.div
                    key={m.id}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setSelectedPhotoMsg(m)}
                    className="relative aspect-square rounded-2xl overflow-hidden border border-white/10 bg-black/40 cursor-pointer group"
                  >
                    <img
                      src={m.img}
                      alt="Foto cuore"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-1.5">
                      <p className="text-[9px] font-bold text-white truncate">{m.sender}</p>
                      <p className="text-[8px] text-white/60 font-mono">
                        {d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' })}
                      </p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Barra di invio rapido, sopra la navigazione */}
      {activeTab === 'bacheca' && (
        <form
          onSubmit={handleSend}
          className="shrink-0 mb-24 px-3 py-2 bg-black/55 backdrop-blur-md border-t border-white/10"
        >
          {newPhoto && (
            <div className="relative inline-block mb-2">
              <img
                src={newPhoto}
                alt="Anteprima"
                className="h-20 rounded-xl border border-white/15"
              />
              <button
                type="button"
                onClick={() => setNewPhoto(null)}
                disabled={isSending}
                aria-label="Rimuovi foto"
                className="absolute -top-2 -right-2 bg-red-600 p-1 rounded-full"
              >
                <X size={12} />
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              disabled={isSending}
              aria-label="Aggiungi foto"
              className="shrink-0 w-10 h-10 rounded-full bg-white/10 border border-white/15 flex items-center justify-center active:scale-95 disabled:opacity-40"
            >
              <ImageIcon size={18} />
            </button>
            <input
              type="text"
              value={newText}
              onChange={(e) => setNewText(e.target.value)}
              placeholder={isSending ? 'Invio in corso...' : 'Scrivi un messaggio...'}
              className="flex-1 min-w-0 h-10 bg-white/10 border border-white/15 rounded-full px-4 text-base text-white placeholder-white/40 focus:outline-none focus:border-red-400"
            />
            <button
              type="submit"
              disabled={isSending || (!newText.trim() && !newPhoto)}
              aria-label="Invia"
              className="shrink-0 w-10 h-10 rounded-full bg-red-600 flex items-center justify-center active:scale-95 disabled:opacity-40"
            >
              <Send size={16} />
            </button>
          </div>

          <input type="file" ref={photoInputRef} hidden accept="image/*" onChange={handlePhotoPick} />
        </form>
      )}

      {createPortal(
        <>
          <AnimatePresence>
            {selectedPhotoMsg && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSelectedPhotoMsg(null)}
                className="fixed inset-0 z-[300] bg-black/95 backdrop-blur-xl p-6 flex flex-col justify-center items-center text-white"
              >
                <button
                  onClick={() => setSelectedPhotoMsg(null)}
                  className="absolute top-6 right-6 bg-white/10 p-3 rounded-full text-white"
                >
                  <X size={20} />
                </button>

                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-md flex flex-col items-center gap-4 text-center"
                >
                  <div>
                    <p className="text-base font-bold text-red-400">{selectedPhotoMsg.sender}</p>
                    <p className="text-[11px] text-white/50 font-mono">
                      {selectedPhotoMsg.timestamp?.toDate
                        ? selectedPhotoMsg.timestamp.toDate().toLocaleString('it-IT')
                        : ''}
                    </p>
                  </div>

                  <div className="w-full max-h-[60vh] rounded-3xl overflow-hidden border border-white/15 bg-black flex items-center justify-center shadow-2xl">
                    <img
                      src={selectedPhotoMsg.img}
                      alt="Foto ingrandita"
                      className="w-full h-full object-contain"
                    />
                  </div>

                  {selectedPhotoMsg.text && (
                    <div className="bg-white/10 border border-white/15 px-4 py-3 rounded-2xl max-w-sm">
                      <p className="text-sm italic text-white">"{selectedPhotoMsg.text}"</p>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {giftPopup && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[300] bg-black/90 backdrop-blur-md flex flex-col justify-center items-center p-6 text-white"
              >
                {!isGiftOpened ? (
                  <motion.div
                    initial={{ scale: 0.5, y: 50 }}
                    animate={{ scale: 1, y: 0 }}
                    exit={{ scale: 0, opacity: 0 }}
                    className="flex flex-col items-center gap-6"
                  >
                    <div className="text-center space-y-2">
                      <h3 className="text-2xl font-bold text-white">Sorpresa!</h3>
                      <p className="text-sm text-white/60">
                        Hai ricevuto un regalo da {giftPopup.sender}
                      </p>
                    </div>

                    <motion.button
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.9 }}
                      animate={{ y: [0, -10, 0] }}
                      transition={{ repeat: Infinity, duration: 2 }}
                      onClick={() => setIsGiftOpened(true)}
                      className="bg-red-600 p-8 rounded-full shadow-[0_0_40px_rgba(220,38,38,0.5)] border-4 border-red-400/30"
                    >
                      <Gift size={64} className="text-white" />
                    </motion.button>

                    <p className="text-xs font-bold text-white/40 uppercase tracking-widest animate-pulse mt-4">
                      Tocca per scartare
                    </p>
                  </motion.div>
                ) : (
                  <motion.div
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    className="w-full max-w-sm bg-white/10 border border-white/20 p-6 rounded-3xl flex flex-col gap-4 text-center shadow-2xl relative"
                  >
                    <div className="absolute -top-4 -right-4">
                      <button
                        onClick={() => setGiftPopup(null)}
                        className="bg-red-500 p-2 rounded-full text-white shadow-lg active:scale-95"
                      >
                        <X size={20} />
                      </button>
                    </div>

                    <p className="text-xs font-bold text-red-400 uppercase tracking-widest">
                      Da {giftPopup.sender}
                    </p>

                    {giftPopup.img && (
                      <div className="w-full max-h-[40vh] rounded-2xl overflow-hidden bg-black/40 border border-white/10 flex items-center justify-center">
                        <img
                          src={giftPopup.img}
                          alt="Regalo"
                          className="w-full h-full object-contain"
                        />
                      </div>
                    )}

                    {giftPopup.text && (
                      <div className="bg-black/30 p-4 rounded-xl border border-white/5">
                        <p className="text-base text-white font-medium italic">"{giftPopup.text}"</p>
                      </div>
                    )}

                    <button
                      onClick={() => setGiftPopup(null)}
                      className="mt-4 bg-white/10 py-3 rounded-xl text-sm font-bold active:scale-95"
                    >
                      Vai alla Bacheca
                    </button>
                  </motion.div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </>,
        document.body
      )}
    </div>
  );
}