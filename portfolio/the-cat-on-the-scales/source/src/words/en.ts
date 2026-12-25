/**
 * Every word of the game on the English page. The build makes words.en.js of this file, and the page loads it before
 * app.js. A part in braces, such as {price}, is filled in by `fill`.
 *
 * Usta is dry, quick and fond of the player. She makes fun of the offer, never of the person. A line has at most three
 * short sentences and 140 characters. Her lines depend on how a move landed and on the face that she shows after it. They
 * must fit whatever she hides: they never say what her price does, whether a claim is true, or where the cat is.
 */
export default {
  title: 'The Cat on the Scales',
  offer: 'Offer', refuse: 'Refuse', renegotiate: 'Renegotiate', inspect: 'Inspect',
  piece: 'Piece', herPrice: 'Her price', youPaid: 'You paid', herFloor: 'Her floor', roomWon: 'Room won',
  akce: 'akçe', percent: '{n}%', quote: '‘{line}’',
  herPriceIs: 'Her price: {price} akçe',
  sipsLeft: { one: '1 sip left', other: '{n} sips left' },
  hagglers: { usta: 'Usta' },
  pieces: { woven: 'Woven bracelet' },
  moods: { warm: 'Warm', businesslike: 'Businesslike', stubborn: 'Stubborn', offended: 'Offended' },

  /** What the player sees: her face, which can bluff, and the cat, who can’t. */
  faces: {
    warm: 'She looks warm, and offers you a piece of lokum.',
    businesslike: 'She looks businesslike, and reaches for the scales.',
    stubborn: 'She looks stubborn: arms folded, chin up, eyebrows raised.',
    offended: 'She looks offended, and polishes a ring with her eyes down.',
  },
  cat: {
    warm: 'The cat is purring, eyes shut.',
    businesslike: 'The cat is watching you.',
    stubborn: 'The cat has turned his back.',
    offended: 'The cat’s ears are flat, and his tail is up.',
    away: 'The cat is not here.',
  },
  catTells: { warm: 'purring, eyes shut', businesslike: 'watching you', stubborn: 'back turned', offended: 'ears flat, tail up' },

  /** What the Turkish shouts mean. */
  shouts: { 'yok-artik': 'You can’t be serious!', insaf: 'Have a heart!', 'son-fiyat': 'Last price!', 'hayirli-olsun': 'May it bring you luck!' },

  /** How a move landed, in the fewest words that say it plainly. */
  landings: {
    fair: 'Fair offer: not under her floor',
    low: 'Low offer: under her floor',
    insult: 'An insult: under 60% of her price',
    walkaway: 'You got up to leave',
    caught: 'You caught a stretched claim',
    wrong: 'There was nothing to catch',
    admired: 'You looked through the loupe',
  },

  /** She says the same words whether a claim is true or stretched. Only what the loupe finds is different. */
  herClaim: 'Her claim',
  topics: { weight: 'Weight', handwork: 'Handwork', stamp: 'Stamp', age: 'Age' },
  marks: { open: 'not checked', true: 'true', stretched: 'stretched', called: 'called' },
  claims: {
    weight: 'Thirty-four grams.',
    handwork: 'Looped by hand, every stitch.',
    stamp: 'Twenty-two carat. Read it yourself.',
    age: 'Eighty years old, and never repaired.',
  },
  findings: {
    weight: { true: 'True: the scales say thirty-four.', stretched: 'Stretched: the scales say twenty-nine.' },
    handwork: { true: 'True: no two loops are quite alike.', stretched: 'Stretched: half of the loops came out of a machine.' },
    stamp: { true: 'True: the stamp reads 916, which is 22 carat.', stretched: 'Stretched: the stamp reads 585, which is 14 carat.' },
    age: { true: 'True: the clasp is as worn as the band.', stretched: 'Stretched: the clasp is new.' },
  },

  lines: {
    fair: {
      warm: [
        'Better. My mother would still throw you out, but she would do it kindly.',
        'Now that is a number I can repeat to the bracelet without blushing.',
        '{offer}. You see? It did not hurt, and we are still friends.',
      ],
      businesslike: [
        '{offer}. A real number at last. Has it any bigger brothers?',
        'That offer has manners. It only lacks ambition.',
        'I have heard worse today. I have also heard better, but that was from me.',
      ],
      stubborn: [
        'Hm. That number can stand up by itself. It cannot walk out with my bracelet.',
        'You raised one of my eyebrows. You should see what the other one costs.',
        'An honest offer. Put it on the counter, and let it think about itself.',
      ],
      offended: [
        '{offer}. My ears heard it. My pride is still in the back room.',
        'That was almost polite. I will polish this ring until I am sure.',
        'A decent number, said in a hurry. Let it sit down for a moment.',
      ],
    },
    low: {
      warm: [
        'At {offer} I would have to sell the lamps too, and then regret it in the dark.',
        'Sweet. Now the same again, with a little more gold in it.',
        'I like you, so I will pretend that the tea was too loud.',
      ],
      businesslike: [
        'I have put {offer} on the scales. They did not notice.',
        'That covers the clasp. And what do you propose for the bracelet?',
        '{offer}? The gold alone cost me more, and gold does not even haggle.',
      ],
      stubborn: [
        'No. I could explain, but the word is so short and so complete.',
        'That number is walking in the right direction. It has not arrived.',
        'At that price I keep the bracelet, and we both keep our dignity.',
      ],
      offended: [
        '{offer}. Even this ring looked away.',
        'I will polish until I have forgotten that number. It is a small ring and a very small number.',
        'My grandmother asked for more than that, and she was giving it away.',
      ],
    },
    insult: {
      warm: [
        '{offer}! You make me laugh, and laughing is free. The bracelet is not.',
        '{offer}? I will tell that one at dinner. Now tell me one that I can sell for.',
        'Oh, that is good. For {offer} you may look at it twice.',
      ],
      businesslike: [
        '{offer}? For that I can sell you the box it comes in. Drink your tea and start again.',
        '{offer}. Let me write that down, for a day when I need cheering up.',
        'For {offer} I can offer you the tea. You have already had some of it.',
      ],
      stubborn: [
        '{offer}? My eyebrows went up by themselves. They come down when your number goes up.',
        'I did not hear {offer}. Nobody heard it. It was the wind.',
        '{offer} is not a price. It is a house number.',
      ],
      offended: [
        '{offer}. The bracelet heard you. Apologise to it, not to me.',
        'Forty years at this counter, and {offer} can still surprise me.',
        'At {offer} I would be paying you. Let us both look at this ring and breathe.',
      ],
    },
    walkaway: {
      warm: [
        'Leaving? Your tea is still warm, and so am I.',
        'You stand up beautifully. Now show me how you sit down.',
        'The door knows you already. It sees a lot of people twice.',
        'Go as far as the lamp, if you like. People think better near the lamp.',
      ],
      businesslike: [
        'That is the door. It works in both directions.',
        'Stand up, sit down, stand up. My knees would charge extra for that.',
        'Before you go, tell the bracelet yourself. I am not carrying that message.',
        'You may leave, of course. The tea stays, and it gets lonely.',
        'I have seen that walk before. It is always shorter on the way back.',
        'Mind the step. Everybody who leaves without the bracelet trips on it.',
      ],
      stubborn: [
        'The door is where you left it.',
        'Go. I will dust the place where you almost bought something.',
        'I do not run after customers. I tried it once, and the bangles rattled.',
        'A fine exit. The last customer did it with a hat.',
        'You walk very well. It has no effect on gold.',
        'The street is full of doors. This one has the bracelet behind it.',
      ],
      offended: [
        'Walk, then. This ring and I have things to discuss.',
        'Now I am talking to your coat. Your coat is very reasonable.',
        'Do not slam the door. The gold is asleep.',
        'So we have reached that part of the afternoon. I will polish until it is over.',
      ],
    },
    caught: {
      warm: [
        'Good eyes. I would offer you a stool behind the counter, but then I would have to pay you.',
        'Caught. It was a good story, though. Admit that you liked it.',
        'So you do listen. Most people only nod at the gold.',
      ],
      businesslike: [
        'I rounded it. In the generous direction, which is mine.',
        'Fine. We take that sentence back, and we count again.',
        'A detail. A large one, now that you hold it up to the light.',
        'Well found. Nobody has asked me about that since the spring.',
      ],
      stubborn: [
        'I said what I said. I did not say that all of it was so.',
        'Stretched? I prefer the word generous.',
        'You are right. I say that twice a year, so remember the date.',
      ],
      offended: [
        'You did not have to say it so loudly. The other bracelets can hear.',
        'Very well, you have it. Be careful with it, it was my best one.',
        'And I told it so nicely. You could at least have whispered.',
      ],
    },
    wrong: {
      warm: [
        'Nothing there. But I like the way you look for it.',
        'You knocked, and nobody was at home. Try another door.',
        'You went fishing there, and it was only water. The tea is better.',
      ],
      businesslike: [
        'There is nothing under that stone. I know, because I put it there.',
        'You called, and nothing answered. It happens to the best of us, and today to you.',
        'I keep my stories in another drawer. That one was empty.',
      ],
      stubborn: [
        'No. And now we have to go on looking at each other after that.',
        'Wrong drawer. I will wait while you close it.',
        'My eyebrows went up, and all for nothing.',
      ],
      offended: [
        'Of all the things to doubt, that one. This ring is shaking its head.',
        'I will remember that. The ring will remember it too.',
        'You looked for a story, and you found me. I am much less amusing.',
      ],
    },
    admired: {
      warm: [
        'Look as long as you like. It has been looking at you since you came in.',
        'At last, somebody who looks before they talk.',
        'Good. Gold likes a question better than a number.',
        'Breathe on the glass, not on the gold. There, now you look like one of us.',
        'Take your time. The bracelet is not going anywhere, and neither am I.',
        'My teacher looked at everything three times. He also drank three teas, so we never knew why.',
        'You hold the loupe the right way round. That puts you in the better half.',
      ],
      businesslike: [
        'Here, use my good loupe. It has seen more than I have told.',
        'Check it. In your place I would, and I know me.',
        'The scales are there, and the light is there. I only pour the tea.',
        'Ask the gold. It is worse at keeping secrets than I am.',
        'A careful customer. We used to get one every year.',
        'Turn it to the light. No, the other light. That one flatters everybody.',
      ],
      stubborn: [
        'Look, then. Looking is free until Thursday.',
        'A loupe makes things bigger. It has never made them cheaper.',
        'Find what you can find. I will be here, with my arms folded.',
        'Inspect all you like. I have been inspected by my mother.',
      ],
      offended: [
        'A question, instead of a number. I may even look up soon.',
        'Gently. The gold has done nothing to you.',
        'You look, and I polish. It is nearly a conversation.',
      ],
    },
  },
  lastPrice: [
    '{price}. That is my last word, and I have used up all the others.',
    'The glass is empty, so here it is: {price}. Yes or no, and no hard feelings.',
    '{price}, and I am already ashamed of myself. Take it before I think again.',
  ],
  /** One for each number of beads. The game shows her floor after every haggle, so she may as well say it. */
  deals: [
    'Wear it in good health. I would have gone down to {floor}, but you did not ask, and I am shy.',
    'Sold. My floor was {floor}. Next time, let your tea get colder.',
    'We met in the middle, like good neighbours. My floor was {floor}, if you want something to think about.',
    'You haggle like one of my cousins. My floor was {floor}, and you could already smell it.',
    'Wear it in good health. My floor was {floor}, and I will deny it in front of the cat.',
  ],
  fullPrice: 'The first price! My mother told me about such customers, and I never believed her. My floor was {floor}.',
  noDeal: {
    putAway: [
      'Enough for today. The bracelet goes back into its box. Come again when I have forgotten this.',
      'The box is closed. I am not angry, I am only finished.',
    ],
    left: [
      'Go well. The tea was free, and the bracelet will be here when you miss it.',
      'No? Then it stays with me. Between us, I am a little relieved.',
    ],
  },

  /** Before the haggle. She is always warm to the first customer of the day. */
  greeting: {
    firstOfTheDay: 'Welcome! The first sale of the day brings luck to us both. Sit, the tea is hot.',
    later: 'Sit, sit. The tea is fresh, the bracelet is the same, and I have thought of new stories.',
  },
  task: 'You have seven sips of tea to bring her price down. Every move costs one sip.',
  sitDown: 'Sit down',

  /** The tips of the first haggle. They know only what the player can see. */
  tips: {
    catFirst: 'The cat can’t bluff, so she really is {mood}.',
    catAgrees: 'The cat says the same, so it is true.',
    catDiffers: 'Her face is bluffing! The cat can’t bluff, so she is {mood}.',
    noCat: 'Without the cat, trust her face, but not too much: one time in four it bluffs.',
    warm: 'Get up to leave, and she will come down to keep you: Refuse.',
    offended: 'Do not push her now. Ask to look at something, and she calms down: Inspect.',
    stubborn: 'Only real money moves her now: Offer.',
    unknown: 'She will give a lot if you catch a stretched claim. First check this one: Inspect.',
    known: 'You know that this claim is stretched. Now is the time to say so: Renegotiate.',
    trueClaim: 'This claim is true, so there is nothing to catch. Make an Offer.',
    last: 'The tea is finished, and this is her last price. Take it, or leave without the bracelet.',
  },
  moodWords: { warm: 'warm', businesslike: 'businesslike', stubborn: 'stubborn', offended: 'offended' },

  yourOffer: 'Your offer', less: '10 less', more: '10 more', back: 'Back',
  offerThis: 'Offer {amount}', takeIt: 'Take it for {price}', leave: 'Leave',
  insultLine: 'Under {amount} she takes it as an insult. Offers only go up, and she never asks for less than your best one.',
  yourMove: 'Your move', itIsOver: 'The haggle is over',
  playAgain: 'Play again', ledgerButton: 'Ledger',
  beads: '{n} of 5 beads',
  noDealShort: 'No deal',

  bar: { first: 'Your first haggle, with tips', other: 'A haggle with Usta', soundOn: 'Sound on', soundOff: 'Sound off' },
  beside: {
    reading: 'How to read her',
    mood: 'Mood', cat: 'The cat', button: 'Button',
    bluff: 'The cat is always right, but not always there. Her face shows the same moods, and one time in four it bluffs.',
    soFar: 'The haggle so far',
    nothing: 'Your moves will stand here, with what you saw and what she answered.',
    noCat: 'no cat', catWas: 'cat: {mood}', firstPrice: 'First price',
  },

  /** What a screen reader hears, together with the lines above. */
  heard: {
    start: '{piece}. Her first price is {price} akçe.',
    stays: 'Her price stays at {price} akçe.',
    falls: 'Her price falls to {price} akçe.',
    shout: '{shout} {meaning}',
    claim: 'Her claim: {claim} {mark}.',
    paid: 'You paid {price} akçe. Her floor was {floor} akçe, so you won {share} of the room, and {beads}.',
    noDeal: 'There is no deal. Her floor was {floor} akçe.',
    ledger: 'The ledger is open below.',
  },

  ledger: {
    title: 'The ledger',
    lead: 'What {name} hid, beside what a perfect reader would have known from the same faces, cats and prices.',
    suited: 'Moves by the rule of thumb', countOf: '{k} of {n}',
    moves: 'Move by move',
    movesNote: 'Each row gives the chance of each mood just before you pressed, by Bayes’ rule. The red bar is the mood she was really in.',
    ruleNote: 'The rule of thumb: refuse when she is warm, renegotiate when she is businesslike, offer when she is stubborn, and inspect when she is offended. Three things go before it. Do not push her while there is more than one chance in twenty that she is offended. Do not offer until her price has shown you roughly where her floor is. Do not call or inspect a claim that you know is true. It is a good rule, not the best play.',
    sipsLeft: 'Sips left', herFace: 'Her face', theCat: 'The cat', youPressed: 'You pressed', likeliest: 'Rule of thumb',
    floorRange: 'Her floor, 90% range', range: '{low} to {high}', none: '–',
    bluff: '(bluff)', differs: '(differs)', insult: '(an insult)', atMost: ', at most {amount}', trueMood: '(her true mood)',
    funnel: 'Her price gave her floor away',
    funnelNote: 'Each drop is a fixed share of the room left, so its size narrows down where her floor can be.',
    funnelAlt: 'Her price fell from {from} to {to} akçe. Her floor was {floor}. The table above has every number.',
    bandTip: '{sips} sips left: her floor was between {low} and {high}, with a chance of at least 90%',
    sipsAxis: 'Sips of tea left', floorIs: 'Her floor, {floor}',
    faces: 'Her face against her mood',
    facesNote: 'Every moment you have seen her, in all your haggles. The diagonal is an honest face.',
    faceShowed: 'Her face showed', sheWas: 'She was',
    verdict: 'Her face bluffed in {bluffed} of {seen} moments: {share}.',
    verdictRange: 'With {seen} moments, any bluff rate from {low} to {high} fits what you saw (Wilson’s 95% interval).',
    firstNote: 'Your first haggle was chosen to show you all four moods, so it does not count here. The next one will.',
  },
};
