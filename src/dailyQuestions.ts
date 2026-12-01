export const DAILY_QUESTIONS: string[] = [
    "Qual è il primo dettaglio che hai notato di me la prima volta che ci siamo visti?",
    "Qual è il ricordo più bello che abbiamo vissuto insieme finora?",
    "Se potessimo teletrasportarci ovunque per 24 ore adesso, dove vorresti portarmi?",
    "Qual è una piccola cosa che faccio ogni giorno che ti fa sorridere?",
    "Quale canzone ti fa pensare subito a noi due?",
    "Qual è stato il momento in cui hai capito che tra noi stava nascendo qualcosa di speciale?",
    "Che cosa vorresti fare insieme entro la fine di quest'anno?",
    "Qual è il complimento più bello che vorresti sentirti dire oggi?",
    "Se dovessimo descrivere la nostra storia con il titolo di un film, quale sceglieresti?",
    "Qual è il posto in cui ti senti più al sicuro quando sei con me?",
    "Qual è una cosa nuova che vorresti provare o imparare insieme a me?",
    "Quale fotografia nostra ti piace di più e perché?",
    "Cosa ti manca di più quando passiamo una giornata lontani?",
    "Qual è stata la nostra risata più bella e incontrollabile?",
    "Se potessi rivivere un nostro appuntamento identico a com'è stato, quale sceglieresti?",
    "Qual è una qualità che ammiri tantissimo in me?",
    "Come immagini la nostra domenica mattina ideale tra cinque anni?",
    "Qual è il gesto d'affetto che preferisci ricevere da me?",
    "C'è un viaggio che sogni di fare insieme a me prima o poi?",
    "Qual è stato il momento più divertente o imbarazzante che abbiamo vissuto insieme?",
    "Cosa ti ha fatto innamorare ancora di più di me col passare del tempo?",
    "Qual è il piatto o la cena che associerai sempre a noi due?",
    "Se oggi avessimo una serata completamente libera senza telefoni, come la passeremmo?",
    "Qual è una cosa che non mi hai mai detto ma che pensi spesso di me?",
    "In che modo senti che siamo cresciuti o migliorati insieme?",
    "Qual è il messaggio o la dedica che ti ha emozionato di più ricevere da me?",
    "Quale abitudine nostra non vorresti perdere mai?",
    "Cosa ti rende più orgoglioso/a di noi come coppia?",
    "Se dovessi organizzare una sorpresa per me domani, da dove inizieresti?",
    "Qual è la prima cosa che vorresti fare la prossima volta che ci abbracciamo?"
  ];
  
  export function getTodayQuestionInfo() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const dateKey = `${year}-${month}-${day}`;
  
    // Calcola un indice deterministico basato sul giorno locale
    const epochDays = Math.floor(new Date(year, now.getMonth(), now.getDate()).getTime() / (1000 * 60 * 60 * 24));
    const index = Math.abs(epochDays) % DAILY_QUESTIONS.length;
  
    return {
      dateKey,
      question: DAILY_QUESTIONS[index],
    };
  }