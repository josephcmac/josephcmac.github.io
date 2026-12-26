import type { Messages } from '../app/i18n.ts';

/** The words of the game on the Italian page. `en.ts` says what the texts are for, and how Usta speaks. The player is “Lei”
 *  with a capital, so sentences call her price and her floor by her name; on the small plaque, “Prezzo” is enough. No word
 *  tells whether the player is a man. */
export default {
  title: 'Il gatto sulla bilancia', game: 'La trattativa',
  offer: 'Offrire', refuse: 'Rifiutare', renegotiate: 'Rinegoziare', inspect: 'Esaminare',
  piece: 'Pezzo', herPrice: 'Prezzo', youPaid: 'Prezzo pagato', herFloor: 'Minimo di Usta', roomWon: 'Margine ottenuto',
  akce: 'akçe', percent: '{n}%', quote: '«{line}»', stop: '.',
  sipsLeft: { one: 'Resta 1 sorso', other: 'Restano {n} sorsi' },
  tea: { one: '1 sorso', other: '{n} sorsi' },
  hagglers: { usta: 'Usta' },
  pieces: { woven: 'Bracciale a treccia' },
  moods: { warm: 'Cordiale', businesslike: 'Pragmatica', stubborn: 'Testarda', offended: 'Offesa' },

  faces: {
    warm: 'Sembra cordiale e Le offre un pezzo di lokum.',
    businesslike: 'Sembra pragmatica e allunga la mano verso la bilancia.',
    stubborn: 'Sembra testarda: braccia conserte, mento e sopracciglia in su.',
    offended: 'Sembra offesa e lucida un anello con gli occhi bassi.',
  },
  cat: {
    warm: 'Il gatto fa le fusa a occhi chiusi.',
    businesslike: 'Il gatto La osserva.',
    stubborn: 'Il gatto si è girato di spalle.',
    offended: 'Il gatto ha le orecchie basse e la coda dritta.',
    away: 'Il gatto non c’è.',
  },
  catTells: { warm: 'fa le fusa, occhi chiusi', businesslike: 'La osserva', stubborn: 'girato di spalle', offended: 'orecchie basse, coda dritta' },

  shouts: { 'yok-artik': 'Ma non scherziamo!', insaf: 'Un po’ di cuore!', 'son-fiyat': 'Ultimo prezzo!', 'hayirli-olsun': 'Che Le porti fortuna!' },

  landings: {
    fair: 'Offerta onesta: non sotto il minimo di Usta',
    low: 'Offerta bassa: sotto il minimo di Usta',
    insult: 'Un insulto: meno del 60% del prezzo di Usta',
    walkaway: 'Qualche passo verso la porta',
    caught: 'Beccata!',
    wrong: 'Niente da contestare',
    admired: 'Uno sguardo con la lente',
    again: 'Affermazione già contestata',
  },

  herClaim: 'Usta afferma',
  topics: { weight: 'Peso', handwork: 'Lavorazione', stamp: 'Punzone', age: 'Età' },
  marks: { open: 'da verificare', true: 'vero', stretched: 'esagerato', called: 'contestato' },
  claims: {
    weight: 'Trentaquattro grammi.',
    handwork: 'Intrecciato a mano, maglia per maglia.',
    stamp: 'Ventidue carati. Legga Lei.',
    age: 'Ottant’anni, e mai riparato.',
  },
  findings: {
    weight: { true: 'Vero: la bilancia dice trentaquattro.', stretched: 'Esagerato: la bilancia dice ventinove.' },
    handwork: { true: 'Vero: non ci sono due maglie uguali.', stretched: 'Esagerato: metà delle maglie è uscita da una macchina.' },
    stamp: { true: 'Vero: il punzone dice 916, cioè 22 carati.', stretched: 'Esagerato: il punzone dice 585, cioè 14 carati.' },
    age: { true: 'Vero: il fermaglio è consumato quanto il resto.', stretched: 'Esagerato: il fermaglio è nuovo.' },
  },

  lines: {
    fair: {
      warm: [
        'Meglio. Mia madre metterebbe ancora quest’offerta alla porta, ma con un sorriso.',
        'Ecco un numero che posso ripetere al bracciale senza arrossire.',
        '{offer}. Vede? Non ha fatto male, e nessuno ha pianto.',
      ],
      businesslike: [
        '{offer}. Finalmente un numero vero. Ha dei fratelli maggiori?',
        'Quest’offerta ha buone maniere. Peccato per l’ambizione.',
        'Oggi ho sentito di peggio. Ho sentito anche di meglio, ma l’avevo detto io.',
      ],
      stubborn: [
        'Mah. Quel numero sta in piedi da solo. Uscire col mio bracciale è un altro paio di maniche.',
        'Mi ha fatto alzare un sopracciglio. L’altro costa di più.',
        'Un’offerta onesta. La lasci sul bancone, la notte porta consiglio.',
      ],
      offended: [
        '{offer}. Le mie orecchie hanno sentito. Il mio orgoglio è ancora nel retrobottega.',
        'Era quasi gentile. Lucido questo anello finché non ne sono sicura.',
        'Un numero decente, detto di fretta. Lo lasci sedere un momento.',
      ],
    },
    low: {
      warm: [
        'A {offer} dovrei vendere anche le lampade, e poi pentirmene al buio.',
        'Che tenerezza. Adesso da capo, ma con dentro un po’ più d’oro.',
        'Ho un debole per Lei, quindi diciamo che il tè faceva troppo rumore.',
      ],
      businesslike: [
        'Ho messo {offer} sulla bilancia. Non se n’è accorta.',
        'Con questo paghiamo il fermaglio. E per il bracciale, che cosa propone?',
        '{offer}? Solo l’oro mi è costato di più, e l’oro non sa nemmeno trattare.',
      ],
      stubborn: [
        'No. Potrei spiegare, ma è una parola così corta e così completa.',
        'Quel numero va nella direzione giusta. Però ci va a piedi.',
        'A quel prezzo il bracciale resta a me, e a ciascuno la sua dignità.',
      ],
      offended: [
        '{offer}. Perfino questo anello ha distolto lo sguardo.',
        'Lucido finché non dimentico quel numero. L’anello è piccolo, e il numero ancora di più.',
        'Mia nonna chiedeva di più, e lei i bracciali li regalava.',
      ],
    },
    insult: {
      warm: [
        '{offer}! Lei mi fa ridere, e ridere è gratis. Il bracciale no.',
        '{offer}? Questa la racconto a cena. Adesso mi dica un numero a cui possa vendere.',
        'Ah, questa è bella. Per {offer} può guardarlo due volte.',
      ],
      businesslike: [
        '{offer}? A quel prezzo Le vendo la scatola. Beva il Suo tè e ricominciamo.',
        '{offer}. Me lo segno, per un giorno in cui avrò bisogno di ridere.',
        'Per {offer} posso offrirLe il tè. E un po’ lo ha già bevuto.',
      ],
      stubborn: [
        '{offer}? Le sopracciglia mi sono salite da sole. Scendono quando sale il Suo numero.',
        'Non ho sentito {offer}. Nessuno ha sentito. Era il vento.',
        '{offer} non è un prezzo. È un numero civico.',
      ],
      offended: [
        '{offer}. Il bracciale ha sentito tutto. Chieda scusa a lui, non a me.',
        'Quarant’anni dietro questo bancone, e {offer} riesce ancora a sorprendermi.',
        'A {offer} sarei io a pagare Lei. Guardiamo questo anello e respiriamo.',
      ],
    },
    walkaway: {
      warm: [
        'Se ne va? Il tè ha ancora molto da dire, e io anche.',
        'Si alza benissimo. Adesso mi faccia vedere come si siede.',
        'La porta ci è abituata. Vede passare molta gente due volte.',
        'Vada pure fino alla lampada. Vicino alla lampada si pensa meglio.',
      ],
      businesslike: [
        'Ecco la porta. Funziona in tutte e due le direzioni.',
        'Alzarsi, sedersi, alzarsi. Le mie ginocchia chiederebbero un supplemento.',
        'Prima di uscire, lo dica Lei al bracciale. Io non faccio ambasciate.',
        'Vada pure, certo. Il tè resta qui, e da solo si annoia.',
        'Questa passeggiata la conosco. Il ritorno è sempre più corto.',
        'Attenzione al gradino. Chi esce senza il bracciale ci inciampa sempre.',
      ],
      stubborn: [
        'La porta è dove l’ha lasciata.',
        'Vada. Io spolvero il punto in cui stava per comprare qualcosa.',
        'Non corro dietro ai clienti. Ci ho provato una volta, e tintinnavano tutti i bracciali.',
        'Bella uscita. L’ultimo cliente l’ha fatta con il cappello.',
        'Cammina molto bene. L’oro non ha alzato lo sguardo.',
        'La strada è piena di porte. Dietro questa c’è il bracciale.',
      ],
      offended: [
        'E allora vada. Questo anello e io abbiamo da parlare.',
        'Adesso parlo con il Suo cappotto. È un cappotto molto ragionevole.',
        'Non sbatta la porta. L’oro sta dormendo.',
        'Siamo dunque arrivati a quel momento del pomeriggio. Lucido finché non passa.',
      ],
    },
    caught: {
      warm: [
        'Che occhio! Le offrirei uno sgabello da questa parte del bancone, ma poi dovrei pagarLa.',
        'Beccata. Però era una bella storia. Ammetta che Le è piaciuta.',
        'Allora ascolta davvero. Quasi tutti si limitano ad annuire davanti all’oro.',
      ],
      businesslike: [
        'Ho arrotondato. Dalla parte generosa, che è la mia.',
        'Va bene. Togliamo quella frase e rifacciamo i conti.',
        'Un dettaglio. Un dettaglio grosso, adesso che lo mette alla luce.',
        'Ben trovato. Dalla primavera non me lo chiedeva nessuno.',
      ],
      stubborn: [
        'Ho detto quel che ho detto. Non ho detto che fosse tutto così.',
        'Esagerato? Io preferisco la parola generoso.',
        'Ha ragione Lei. Lo dico due volte l’anno, quindi si segni la data.',
      ],
      offended: [
        'Non c’era bisogno di dirlo così forte. Gli altri bracciali ci sentono.',
        'E va bene, la storia è Sua. La tratti bene, era la mia migliore.',
        'E l’avevo raccontata così bene. Poteva almeno dirlo sottovoce.',
      ],
    },
    wrong: {
      warm: [
        'Lì non c’è niente. Però mi piace come cerca.',
        'Ha bussato, e non c’era nessuno in casa. Provi un’altra porta.',
        'Una bella pesca, ma c’era solo acqua. Il tè è più buono.',
      ],
      businesslike: [
        'Sotto quel sasso non c’è niente. Lo so, ce l’ho messo io.',
        'Ha tirato il filo, e all’altro capo non c’era niente. Capita ai migliori, e oggi a Lei.',
        'Le mie storie stanno in un altro cassetto. Quello era vuoto.',
      ],
      stubborn: [
        'No. E adesso, dopo questa, dobbiamo continuare a guardarci in faccia.',
        'Cassetto sbagliato. Aspetto che lo richiuda.',
        'Mi si sono alzate le sopracciglia, e per niente.',
      ],
      offended: [
        'Con tutte le cose di cui si può dubitare, proprio di quella. Questo anello scuote la testa.',
        'Me ne ricorderò. E se ne ricorderà anche l’anello.',
        'Cercava una storia e ha trovato me. Sono molto meno divertente.',
      ],
    },
    admired: {
      warm: [
        'Guardi quanto vuole. Lui La guarda fin dal primo momento.',
        'Finalmente qualcuno che guarda prima di parlare.',
        'Bene. All’oro piace più una domanda che un numero.',
        'Soffi sulla lente, non sull’oro. Ecco, adesso è di casa.',
        'Con calma. Il bracciale non va da nessuna parte, e nemmeno io.',
        'Il mio maestro guardava tutto tre volte. Beveva anche tre tè, quindi chissà perché.',
        'Tiene la lente dal verso giusto. Metà dei clienti non ci arriva.',
      ],
      businesslike: [
        'Ecco, prenda la mia lente buona. Ha visto più di quanto io abbia raccontato.',
        'Controlli. Al Suo posto io lo farei, e mi conosco.',
        'Lì c’è la bilancia, lì c’è la luce. Io mi limito a versare il tè.',
        'Chieda all’oro. Tiene i segreti ancora peggio di me.',
        'Che prudenza. Di solito ne vedo così tanta una volta l’anno.',
        'Lo giri verso la luce. No, l’altra luce. Quella fa sembrare belli tutti.',
      ],
      stubborn: [
        'E allora guardi. Guardare è gratis fino a giovedì.',
        'Una lente fa sembrare le cose più grandi. Più economiche, mai.',
        'Trovi quello che riesce a trovare. Io resto qui, a braccia conserte.',
        'Esamini quanto vuole. Io ho già passato l’esame di mia madre.',
      ],
      offended: [
        'Una domanda, invece di un numero. Forse tra poco alzo perfino gli occhi.',
        'Piano. L’oro non Le ha fatto niente.',
        'A Lei la lente, a me il panno. È quasi una conversazione.',
      ],
    },
  },
  lastPrice: [
    '{price}. È la mia ultima parola, e le altre le ho finite tutte.',
    'Il bicchiere è vuoto, quindi ecco qui: {price}. Sì o no, e senza rancore.',
    '{price}, e me ne vergogno già. Lo prenda prima che ci ripensi.',
  ],
  deals: [
    [
      'Lo porti in buona salute. Sarei potuta scendere a {floor}, ma in queste cose sono timida.',
      'Venduto! A questo prezzo dovrei portarlo io a casa Sua. Il mio minimo era {floor}.',
      'Che brilli quanto brillerà la mia serata. Il mio minimo era {floor}, tra l’altro.',
    ],
    [
      'Venduto. Il mio minimo era {floor}, quindi stanotte dormirò benissimo.',
      'È Suo. Il mio minimo era {floor}, e non l’abbiamo nemmeno svegliato.',
      'Un buon prezzo, e un po’ più buono per me che per Lei. Il mio minimo era {floor}.',
    ],
    [
      'Ci siamo incontrati a metà strada, da buoni vicini. Il mio minimo era {floor}, se cerca qualcosa a cui pensare.',
      'Metà a Lei, metà a me, e al gatto niente. Il mio minimo era {floor}.',
      'Siamo pari. Ha smascherato circa metà delle mie storie, e il mio minimo era {floor}.',
    ],
    [
      'Tratta come si tratta nella mia famiglia. Il mio minimo era {floor}, e se ne sentiva già il profumo.',
      'Niente male. Il mio minimo era {floor}, e sentivo già bussare alla sua porta.',
      'Lo prenda in fretta, prima che io faccia i conti. Il mio minimo era {floor}, e mancava poco.',
    ],
    [
      'Lo porti in buona salute. Il mio minimo era {floor}, e davanti al gatto lo negherò.',
      'Il mio minimo era {floor}. Ancora un sorso di tè, e il negozio era Suo.',
      'Mi ha letta come un cartellino del prezzo. Il mio minimo era {floor}, quindi non lo insegni a nessuno.',
      'Vada, prima che lo sappiano gli altri orafi. Il mio minimo era {floor}, e di Lei sono piuttosto fiera.',
    ],
  ],
  fullPrice: 'Il primo prezzo! Mia madre mi parlava di clienti così, e non le ho mai creduto. Il mio minimo era {floor}.',
  noDeal: {
    putAway: [
      'Per oggi basta. Il bracciale torna nella sua scatola. Ripassi quando me ne sarò dimenticata.',
      'La scatola è chiusa. Non sono arrabbiata, ho solo finito.',
      'Ha insistito una volta di troppo. Il bracciale dorme, e tra poco dormo anch’io.',
    ],
    left: [
      'Stia bene. Il tè lo offre la casa, e il bracciale sarà qui quando Le mancherà.',
      'No? Allora resta con me. Detto tra noi, ne sono un po’ sollevata.',
      'Allora torna in vetrina. Gli piace il panorama, e ha visto tornare molta gente.',
    ],
  },

  greeting: {
    firstOfTheDay: 'Prego, si accomodi! La prima vendita del giorno porta fortuna a chi compra e a chi vende. Il tè è caldo.',
    later: 'Si accomodi, si accomodi. Il tè è appena fatto, il bracciale è lo stesso, e ho pensato a nuove storie.',
  },
  firstWords: [
    '{price}. Lo dico piano, perché è la parte che preferisco.',
    'Costa {price}. Guardi come brilla quando nessuno discute.',
    'Il prezzo è {price}. Adesso dica qualcosa, o il tè si raffredda.',
    '{price}. Mia madre dice che costa troppo poco, e non l’ha mai visto.',
  ],
  task: 'Ha sette sorsi di tè per far scendere il prezzo. Ogni mossa costa un sorso.',
  sitDown: 'Sedersi',

  tips: {
    catFirst: 'Il gatto non bluffa mai: Usta è davvero {mood}.',
    catAgrees: 'Il gatto dice lo stesso, quindi è vero.',
    catDiffers: 'Quella faccia è un bluff! Il gatto non bluffa mai: Usta è {mood}.',
    noCat: 'Senza gatto, guardi la faccia di Usta. Attenzione: una volta su quattro è un bluff.',
    noCatAgain: 'Senza gatto, guardi la faccia di Usta.',
    faceDoubtful: 'Senza gatto, e dopo quanto è successo, è più probabile che Usta sia {mood}.',
    warm: 'Faccia per andarsene. Di solito Usta allora abbassa il prezzo: Rifiutare.',
    offended: 'Insistere ora può far saltare tutto. Chiedere di vedere qualcosa la calma: Esaminare.',
    careful: 'Forse è offesa, e allora insistere farebbe saltare tutto. Per sicurezza: Esaminare.',
    stubborn: 'Adesso la smuovono solo i soldi veri: Offrire.',
    howMuch: 'Non sa ancora quanti soldi la smuoverebbero. Prima ne migliori l’umore: Esaminare.',
    higher: 'La Sua ultima offerta era sotto il minimo di Usta, quindi salga: Offrire.',
    polite: 'Insistere può far saltare tutto, ma un’offerta educata è sicura: Offrire.',
    nothingToCatch: 'Niente da ridire su questa affermazione, quindi parli di soldi: Offrire.',
    unknown: 'Due delle quattro affermazioni sono esagerate. Se ne scopre una, Usta cede molto: Rinegoziare.',
    oneLeft: 'Due delle quattro affermazioni sono esagerate, e una l’ha già trovata. Questa può essere l’altra: Rinegoziare.',
    known: 'Sa già che questa affermazione è esagerata. È il momento di dirlo: Rinegoziare.',
    last: 'Il tè è finito, e questo è l’ultimo prezzo. Lo accetti, o se ne vada senza il bracciale.',
  },
  moodWords: { warm: 'cordiale', businesslike: 'pragmatica', stubborn: 'testarda', offended: 'offesa' },

  yourOffer: 'La Sua offerta', less: '10 in meno', more: '10 in più', back: 'Indietro',
  offerThis: 'Offrire {amount}', takeIt: 'Comprare a {price}', leave: 'Andarsene',
  insultLine: 'Sotto {amount} Usta lo prende come un insulto.',
  insultNow: 'Usta prenderà {amount} come un insulto!',
  offerRule: 'Le offerte possono solo salire, e Usta non chiede mai meno della Sua migliore.',
  yourMove: 'Tocca a Lei', itIsOver: 'La trattativa è finita',
  playAgain: 'Rigiocare', ledgerButton: 'I conti',
  beads: '{n} delle 5 perline di vetro',
  noDealShort: 'Invenduto',

  bar: { first: 'La Sua prima trattativa, con consigli', other: 'Una trattativa con Usta', sound: 'Audio', on: 'attivo', off: 'disattivato' },
  tipLabel: 'Consiglio',
  beside: {
    reading: 'Come leggere Usta',
    mood: 'Umore', cat: 'Il gatto', button: 'Pulsante',
    bluff: 'Il gatto ha sempre ragione, ma non c’è sempre. La faccia di Usta mostra gli stessi umori, e una volta su quattro è un bluff.',
    soFar: 'La trattativa finora',
    nothing: 'Qui compariranno le Sue mosse, con ciò che ha visto e ciò che Usta ha risposto.',
    seen: '{face}, {cat}', noCat: 'senza gatto', catWas: 'il gatto dice: {mood}', firstPrice: 'Primo prezzo',
  },

  heard: {
    start: '{piece}. Il primo prezzo di Usta è di {price} akçe.',
    stays: 'Il prezzo di Usta resta a {price} akçe.',
    falls: 'Il prezzo di Usta scende a {price} akçe.',
    says: '{name}: {line}',
    shout: '{shout} {meaning}',
    claim: 'Affermazione di Usta ({mark}): {claim}',
    paid: 'Ha pagato {price} akçe. Il minimo di Usta era di {floor} akçe. Margine ottenuto: {share}, con {beads}.',
    noDeal: 'Il bracciale è rimasto invenduto. Il minimo di Usta era di {floor} akçe.',
    tip: 'Consiglio: {tip}',
    ledger: 'Il libro dei conti è aperto più sotto. Mostra che cosa nascondeva Usta, e che cosa avrebbe saputo un lettore perfetto.',
  },

  ledger: {
    title: 'Il libro dei conti',
    lead: 'Che cosa nascondeva {name}, accanto a ciò che un lettore perfetto avrebbe saputo dalle stesse facce, dagli stessi gatti e dagli stessi prezzi.',
    suited: 'Mosse secondo la regola pratica', countOf: '{k} su {n}',
    roomNote: 'Il minimo di Usta era il prezzo più basso che poteva accettare. Il margine è la distanza tra questo minimo e il primo prezzo: {room} akçe.',
    moves: 'Mossa per mossa',
    movesNote: 'La probabilità di ogni umore un attimo prima che Lei premesse il pulsante, secondo la regola di Bayes e tutto ciò che aveva visto. Il vero umore di Usta ha un quadrato e la barra rossa. Dove quella barra è corta, perfino un lettore perfetto sarebbe rimasto sorpreso.',
    movesLucky: 'Quel giorno nessuno aveva ancora comprato niente, quindi era certo che all’inizio Usta fosse cordiale.',
    ruleNote: 'Segua l’umore più probabile di Usta: rifiuti quando è cordiale, rinegozi quando è pragmatica, offra quando è testarda ed esamini quando è offesa. Tre cose cambiano questa regola, in quest’ordine. Finché c’è più di una probabilità su venti che sia offesa, esamini invece di rifiutare, o di rinegoziare un’affermazione che può essere vera. Finché non sa più o meno dov’è il minimo di Usta e non ha ancora fatto un’offerta onesta, esamini invece di offrire. Quando nell’affermazione di Usta non c’è più niente da contestare, offra invece di rinegoziare o di esaminare, e con l’ultimo sorso offra invece di esaminare. È una buona regola, non il modo migliore di giocare.',
    sipsLeft: 'Sorsi rimasti', herFace: 'Faccia di Usta', theCat: 'Il gatto dice', youPressed: 'La Sua mossa', likeliest: 'Regola pratica',
    chances: 'Probabilità di ogni umore', under: '<{chance}', over: '>{chance}',
    floorRange: 'Minimo di Usta, intervallo al 90%', range: 'da {low} a {high}', none: '–',
    bluff: '(bluff)', differs: '(diversa)', insult: '(un insulto)', atMost: ', al massimo {amount}', trueMood: '(il vero umore di Usta)',
    funnel: 'Usta ha tradito il suo minimo', funnelStill: 'Il prezzo e il minimo di Usta',
    funnelNote: 'La fascia conteneva il minimo di Usta con una probabilità di almeno il 90%. Il prezzo la restringe: ogni ribasso è una parte di ciò che resta sopra il minimo di Usta e insieme sopra la Sua migliore offerta, e questa parte dipende solo dall’umore di Usta e dall’effetto della Sua mossa. La restringe anche la risposta a un’offerta, perché dice da quale parte dell’offerta sta il minimo. Ma dopo un’offerta sopra il minimo, i ribassi successivi non ne dicono più niente.',
    funnelAlt: '{price} All’inizio l’intervallo al 90% per il minimo di Usta era: {before}. Alla fine: {after}. Il minimo era {floor}. Le cifre e la tabella qui sopra riportano tutti i numeri.',
    fell: 'Il prezzo di Usta è sceso da {from} a {to} akçe.', stayed: 'Il prezzo di Usta è rimasto a {from} akçe.',
    slotTip: '{left}. Prezzo di Usta: {price}. Minimo di Usta, intervallo al 90%: {range}',
    sipsAxis: 'Sorsi di tè rimasti',
    faces: 'La faccia di Usta e il suo umore',
    facesNote: 'Ogni momento in cui l’ha vista, in tutte le trattative senza consigli che ha portato a termine. La diagonale è la faccia sincera.',
    faceShowed: 'La faccia di Usta mostrava', sheWas: 'Usta era',
    verdict: 'Finora la percentuale di bluff di Usta è {share}: {bluffed} su {seen}.',
    verdictRange: 'Qualsiasi percentuale vera tra {low} e {high} è compatibile con questo conteggio (intervallo di confidenza di Wilson al 95%).',
    firstNote: 'Questa trattativa è stata scelta per mostrarLe tutti e quattro gli umori, quindi qui non conta. Contano le trattative senza consigli.',
  },
} satisfies Messages;
