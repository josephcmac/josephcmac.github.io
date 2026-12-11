// User-visible strings for Sperner's Curse, in English (en), Portuguese (pt-PT)
// and French (fr-FR). Plain browser script: load before the other game scripts.
// Each row is key: [en, pt-PT, fr-FR]. Placeholders use {name}.
(function (global) {
    'use strict';

    var ROWS = {
        'colour.red': ['Red', 'Vermelho', 'Rouge'],
        'colour.green': ['Green', 'Verde', 'Vert'],
        'colour.blue': ['Blue', 'Azul', 'Bleu'],
        'colour.red.mid': ['Red', 'vermelho', 'rouge'],
        'colour.green.mid': ['Green', 'verde', 'vert'],
        'colour.blue.mid': ['Blue', 'azul', 'bleu'],

        'size.small': ['Small', 'Pequeno', 'Petit'],
        'size.medium': ['Medium', 'Médio', 'Moyen'],
        'size.large': ['Large', 'Grande', 'Grand'],
        'size.small.mid': ['small', 'pequeno', 'petit'],
        'size.medium.mid': ['medium', 'médio', 'moyen'],
        'size.large.mid': ['large', 'grande', 'grand'],

        'player.1': ['Player 1', 'Jogador 1', 'Joueur 1'],
        'player.2': ['Player 2', 'Jogador 2', 'Joueur 2'],
        'player.generic': ['Player', 'Jogador', 'Joueur'],

        'turn.over': ['Game over', 'Jogo terminado', 'Partie terminée'],
        'turn.you': ['Your turn', 'A sua vez', 'À vous de jouer'],
        'turn.computer': ["Computer's turn", 'Vez do computador', 'Tour de l’ordinateur'],
        'turn.player': ["{player}'s turn", 'Vez do {player}', 'Tour de {player}'],

        'board.aria': ["Sperner's Curse game board", 'Tabuleiro de A Maldição de Sperner', 'Plateau de La Malédiction de Sperner'],
        'board.info': [
            'Board: {size} · {vertices} vertices · {triangles} triangles · smallest angle {angle}°.',
            'Tabuleiro: {size} · {vertices} vértices · {triangles} triângulos · menor ângulo {angle}°.',
            'Plateau : {size} · {vertices} sommets · {triangles} triangles · plus petit angle {angle}°.',
        ],
        'edge.label': ['{first} + {second}', '{first} + {second}', '{first} + {second}'],

        'desc.corner': ['fixed {colour} corner', 'canto fixo de {colour}', 'coin fixe {colour}'],
        'desc.boundary': [
            'boundary vertex {n} on the {first}–{second} edge',
            'vértice de fronteira {n} na aresta {first}–{second}',
            'sommet de bord {n} sur l’arête {first}–{second}',
        ],
        'desc.interior': ['interior vertex {n}', 'vértice interior {n}', 'sommet intérieur {n}'],
        'state.uncoloured': ['uncoloured', 'sem cor', 'non colorié'],
        'state.coloured': ['coloured {colour}', 'pintado de {colour}', 'colorié en {colour}'],
        'state.legal': ['legal colours: {colours}', 'cores permitidas: {colours}', 'couleurs autorisées : {colours}'],
        'state.gameOver': ['game over', 'jogo terminado', 'partie terminée'],

        'result.draw.title': ['Draw', 'Empate', 'Match nul'],
        'result.draw.text': [
            'The board filled without a rainbow triangle, which should not happen under Sperner’s Lemma.',
            'O tabuleiro ficou cheio sem triângulo arco-íris, o que não deveria acontecer pelo Lema de Sperner.',
            'Le plateau est rempli sans triangle arc-en-ciel, ce qui ne devrait pas arriver selon le lemme de Sperner.',
        ],
        'phrase.one': ['a rainbow triangle', 'um triângulo arco-íris', 'un triangle arc-en-ciel'],
        'phrase.many': ['{count} rainbow triangles', '{count} triângulos arco-íris', '{count} triangles arc-en-ciel'],
        'result.lose.title': ['You lose', 'Você perde', 'Vous perdez'],
        'result.lose.text': [
            'You completed {phrase}. The computer wins.',
            'Você completou {phrase}. O computador ganha.',
            'Vous avez complété {phrase}. L’ordinateur gagne.',
        ],
        'result.win.title': ['You win', 'Você ganha', 'Vous gagnez'],
        'result.win.text': [
            'The computer completed {phrase} and loses.',
            'O computador completou {phrase} e perde.',
            'L’ordinateur a complété {phrase} et perd.',
        ],
        'result.pvp.title': ['{loser} loses', '{loser} perde', '{loser} perd'],
        'result.pvp.text': [
            '{loser} completed {phrase}, so {winner} wins.',
            '{loser} completou {phrase}, por isso {winner} ganha.',
            '{loser} a complété {phrase}, donc {winner} gagne.',
        ],

        'order.p1first': ['Player 1 first', 'Jogador 1 primeiro', 'Joueur 1 commence'],
        'order.p2first': ['Player 2 first', 'Jogador 2 primeiro', 'Joueur 2 commence'],
        'order.first': ['Play first', 'Jogar primeiro', 'Commencer'],
        'order.second': ['Play second', 'Jogar em segundo', 'Jouer en second'],
        'setup.hh': [
            'Local pass-and-play: both players share this screen. Changing mode starts a fresh game; other setup changes take effect when you start a new game.',
            'Jogo local por turnos: os dois jogadores partilham este ecrã. Mudar o modo inicia um novo jogo; as outras alterações entram em vigor ao iniciar um novo jogo.',
            'Jeu local à tour de rôle : les deux joueurs partagent cet écran. Changer de mode lance une nouvelle partie ; les autres réglages prennent effet au lancement d’une nouvelle partie.',
        ],
        'hint.random': [
            'Novice chooses uniformly from every legal move.',
            'O principiante escolhe uniformemente entre todas as jogadas legais.',
            'Le novice choisit uniformément parmi tous les coups légaux.',
        ],
        'hint.tactical': [
            'Tactical avoids immediate losses and tries to reduce your safe replies.',
            'O tático evita derrotas imediatas e tenta reduzir as suas respostas seguras.',
            'Le tactique évite les défaites immédiates et tente de réduire vos réponses sûres.',
        ],
        'hint.strategic': [
            'Strategic searches ahead for roughly half a second in a background worker.',
            'O estratégico analisa as jogadas seguintes durante cerca de meio segundo num processo em segundo plano.',
            'Le stratège explore les coups suivants pendant environ une demi-seconde en arrière-plan.',
        ],
        'setup.tail': [
            'Changing mode starts a fresh game; other setup changes take effect when you start a new game.',
            'Mudar o modo inicia um novo jogo; as outras alterações entram em vigor ao iniciar um novo jogo.',
            'Changer de mode lance une nouvelle partie ; les autres réglages prennent effet au lancement d’une nouvelle partie.',
        ],

        'announce.thinking': ['The computer is still thinking.', 'O computador ainda está a pensar.', 'L’ordinateur réfléchit encore.'],
        'announce.alreadyColoured': ['{vertex} is already coloured.', '{vertex} já está pintado.', '{vertex} est déjà colorié.'],
        'announce.illegal': [
            '{colour} is not legal for this vertex.',
            '{colour} não é permitido neste vértice.',
            '{colour} n’est pas autorisé pour ce sommet.',
        ],
        'announce.notAllowed': ['{colour} is not allowed there.', '{colour} não é permitido aqui.', '{colour} n’est pas autorisé ici.'],
        'announce.undone': ['Move undone.', 'Jogada anulada.', 'Coup annulé.'],
        'move.you': ['You coloured {vertex} {colour}.', 'Você pintou {vertex} de {colour}.', 'Vous avez colorié {vertex} en {colour}.'],
        'move.computer': [
            'The computer coloured {vertex} {colour}.',
            'O computador pintou {vertex} de {colour}.',
            'L’ordinateur a colorié {vertex} en {colour}.',
        ],
        'move.player': ['{actor} coloured {vertex} {colour}.', '{actor} pintou {vertex} de {colour}.', '{actor} a colorié {vertex} en {colour}.'],
        'start.player': ['{player} starts.', '{player} começa.', '{player} commence.'],
        'start.you': ['You start.', 'Você começa.', 'Vous commencez.'],
        'start.computer': ['The computer starts.', 'O computador começa.', 'L’ordinateur commence.'],
        'announce.newBoard': ['New {size} board. {starter}', 'Novo tabuleiro {size}. {starter}', 'Nouveau plateau {size}. {starter}'],
        'fatal.title': ['Could not create a board', 'Não foi possível criar o tabuleiro', 'Impossible de créer le plateau'],
        'fatal.text': [
            'The triangulation generator could not produce a valid board. Please try again.',
            'O gerador de triangulação não conseguiu produzir um tabuleiro válido. Tente novamente.',
            'Le générateur de triangulation n’a pas pu produire un plateau valide. Veuillez réessayer.',
        ],
        'fatal.announce': [
            'The board generator failed. Please try again.',
            'O gerador de tabuleiros falhou. Tente novamente.',
            'Le générateur de plateau a échoué. Veuillez réessayer.',
        ],

        'picker.title': ['Vertex {n}: choose a colour', 'Vértice {n}: escolha uma cor', 'Sommet {n} : choisissez une couleur'],
        'aria.choose': ['Choose {colour} for vertex {n}', 'Escolher {colour} para o vértice {n}', 'Choisir {colour} pour le sommet {n}'],
    };

    var LANGS = ['en', 'pt-PT', 'fr-FR'];
    var tables = {};
    LANGS.forEach(function (lang, index) {
        tables[lang] = {};
        Object.keys(ROWS).forEach(function (key) {
            tables[lang][key] = ROWS[key][index];
        });
    });
    global.SpernerStrings = tables;

    function currentLanguage() {
        var lang = '';
        try {
            lang = (document.documentElement && document.documentElement.lang) || '';
        } catch (error) {
            lang = '';
        }
        if (/^pt/i.test(lang)) {
            return 'pt-PT';
        }
        if (/^fr/i.test(lang)) {
            return 'fr-FR';
        }
        return 'en';
    }

    function gameText(key, values) {
        var lang = currentLanguage();
        var text = tables[lang] ? tables[lang][key] : undefined;
        if (text === undefined) {
            text = tables.en[key];
        }
        if (text === undefined) {
            return key;
        }
        if (!values) {
            return text;
        }
        return text.replace(/\{(\w+)\}/g, function (match, name) {
            return Object.prototype.hasOwnProperty.call(values, name) ? String(values[name]) : match;
        });
    }

    global.gameText = gameText;
})(typeof window !== 'undefined' ? window : this);
