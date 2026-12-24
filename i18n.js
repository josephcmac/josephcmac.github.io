/*
 * Site language switcher (English UK, Português de Portugal, Français, Español, Italiano,
 * Deutsch, עברית, العربية, 简体中文, 日本語).
 *
 * How it works
 * - The English text is written directly in the HTML, so the page reads correctly
 *   without JavaScript and for search engines.
 * - Elements with data-i18n="key" get their text replaced by MESSAGES[language][key].
 *   Use data-i18n-html when the translation contains markup (links, <strong>, …).
 *   Use data-i18n-attr="aria-label:key;alt:key2" to translate attributes.
 * - Language priority: ?lang= in the URL, then the saved choice, then the browser
 *   language, then English (UK). The choice is saved in localStorage so it carries
 *   over to every page of the site.
 * - Other scripts can call window.siteI18n.t(key) and listen for the
 *   "sitelanguagechange" event on document.
 */
(() => {
    'use strict';

    const STORAGE_KEY = 'site-language';
    const DEFAULT_LANGUAGE = 'en-GB';
    const LANGUAGES = ['en-GB', 'pt-PT', 'fr-FR', 'es-ES', 'it-IT', 'de-DE', 'he-IL', 'ar', 'zh-CN', 'ja-JP'];
    const RIGHT_TO_LEFT = ['he-IL', 'ar'];

    // English values used only by scripts. Visible English text stays in the HTML.
    const MESSAGES = {
        'en-GB': {
            'meta.title': 'José Manuel Rodríguez Caballero | Statistics · Verification',
            'meta.description': 'University of Porto PhD candidate and Associate Statistician (A.Stat.). Research in computational statistics and formal verification.',
            'speed.paused': 'Paused',
            'speed.slow': 'Slow',
            'speed.medium': 'Medium',
            'speed.fast': 'Fast',
            'speed.extreme': 'Extremely fast',
            'speed.reduced': 'Paused (reduced motion)',
        },
        'pt-PT': {
            'blog.title1': 'Software para Planeamento de Experiências: Associar Ferramentas a Problemas Experimentais',
            'blog.title2': 'Planos de Experiências Errados Publicados: Estudos de Caso Instrutivos',
            'blog.title3': 'Auditorias Metodológicas de Âmbito Geral e Críticas a Classes de Desenho',
            'games.name': 'A Maldição de Sperner',
            'meta.title': 'José Manuel Rodríguez Caballero | Estatística · Verificação',
            'meta.description': 'Doutorando na Universidade do Porto e Estatístico Associado (A.Stat.). Investigação em estatística computacional e verificação formal.',
            'skip': 'Ir para o conteúdo principal',
            'nav.primary': 'Navegação principal',
            'theme.label': 'Tema',
            'theme.light': 'Claro',
            'theme.dark': 'Escuro',
            'theme.system': 'Sistema',
            'lang.label': 'Idioma',
            'speed.paused': 'Em pausa',
            'speed.slow': 'Lenta',
            'speed.medium': 'Média',
            'speed.fast': 'Rápida',
            'speed.extreme': 'Muito rápida',
            'speed.reduced': 'Em pausa (movimento reduzido)',
            'anim.label': 'Velocidade da animação de fundo',
            'hero.portraitAlt': 'Retrato de José Manuel Rodríguez Caballero',
            'hero.role': 'Doutorando em Engenharia Informática (FEUP, Universidade do Porto) <span aria-hidden="true">·</span> Estatístico Associado (A.Stat.)',
            'hero.affiliation': '<a href="https://sr-lab.github.io/author/Jose-Caballero/" rel="noreferrer">Software Reliability Lab</a>, DEI – Faculdade de Engenharia da Universidade do Porto (FEUP)',
            'sec.research': 'Perfil de investigação',
            'badges.aria': 'Habilitações e graus académicos',
            'badge.stats': 'Mestrado em Estatística',
            'badge.mathcs': 'Mestrado em Matemática (especialização em Informática)',
            'badge.math': 'Mestrado em Matemática',
            'research.lead': 'Investigador doutorando em Engenharia Informática na Faculdade de Engenharia da Universidade do Porto (PRODEI–FEUP) e estatístico associado acreditado (<strong>A.Stat.</strong>, Statistical Society of Canada, 2026), com três mestrados em estatística, em matemática (especialização em Informática) e em matemática.',
            'research.body1': 'A minha investigação situa-se na interseção da <strong>estatística computacional</strong>, do <strong>planeamento estatístico de experiências</strong>, da <strong>verificação formal</strong> e da <strong>aprendizagem automática</strong>. Estudo de que forma a estrutura matemática – recorrendo à teoria das probabilidades, à inferência causal, à demonstração interativa de teoremas e à teoria das categorias aplicada – pode reforçar a fiabilidade, a transparência e a reprodutibilidade das análises baseadas em dados e do software científico.',
            'research.body2': 'Os meus trabalhos publicados abrangem a análise funcional formalizada para criptografia quântica em Isabelle/HOL, a teoria combinatória e analítica dos números, a modelação preditiva e a consultoria estatística interdisciplinar. Tanto no trabalho teórico como no aplicado, estou comprometido com ferramentas científicas de código aberto, com rigor empírico e com investigação matematicamente fundamentada, de impacto duradouro na fiabilidade do software, na saúde pública e na resiliência climática.',
            'metrics.aria': 'Resumo da investigação',
            'metric.papers': 'Artigos com revisão por pares',
            'metric.afpEntries': '3 entradas',
            'metric.masters': 'Mestrados',
            'metric.mastersValue': '3 mestrados',
            'metric.accreditation': 'Acreditação',
            'sec.profiles': 'Contas oficiais e referências em linha',
            'cat.identifiers': 'Identificadores e bases de dados de investigação',
            'cat.affiliations': 'Afiliações académicas e arquivos formais',
            'cat.code': 'Código e criptografia',
            'cat.social': 'Redes sociais',
            'link.sscDirectory': 'Diretório SSC (A.Stat.)',
            'sec.publications': 'Publicações com revisão por pares',
            'pub.note': 'Listadas por ordem cronológica inversa (excluindo pré-publicações). As métricas completas de citação estão disponíveis no <a href="https://scholar.google.com/citations?hl=en&amp;user=D8zDZ7IAAAAJ&amp;view_op=list_works&amp;sortby=pubdate" rel="noreferrer">Google Scholar</a> e no <a href="https://orcid.org/0000-0002-3100-1722" rel="noreferrer">ORCID</a>. Os títulos e as publicações são apresentados na língua original.',
            'pub.journalHeading': 'Artigos em revistas e atas de conferências (12)',
            'pub.afpHeading': 'Archive of Formal Proofs – formalizações revistas por pares (três)',
            'sec.blog': 'Blogue científico',
            'blog.summary1': 'Diretório de bibliotecas de código aberto, pacotes autónomos e suites comerciais para o planeamento estatístico de experiências (DoE), com os respetivos sítios oficiais.',
            'blog.summary2': 'Diretório de estudos publicados com falhas documentadas no planeamento estatístico de experiências, com ligações para cada fonte original e para a crítica metodológica ou correção publicada.',
            'blog.summary3': 'Diretório de auditorias de âmbito setorial que documentam problemas recorrentes de desenho experimental, incluindo disposições sistemáticas, pseudorreplicação, confundimento pré-clínico e interferência entre tratamento e controlo.',
            'blog.read': 'Ler a entrada &rarr;',
            'sec.portfolio': 'Portefólio de desenvolvimento de software',
            'portfolio.lead': 'Programas que são executados no seu navegador, com o respetivo código-fonte. Quando um resultado pode ser provado, pode verificar a prova no seu próprio computador.',
            'portfolio.rainproof': 'Um planeador de dinheiro e decisões. Desenha um plano como uma árvore, um processo de decisão de Markov encontra as melhores escolhas e uma lógica lativa diz o que o plano garante. O Lean 4 prova as respostas no seu próprio computador.',
            'portfolio.open': 'Abrir o planeador &rarr;',
            'portfolio.lean': 'Verificar com o Lean 4',
            'sec.experience': 'Experiência de investigação e académica',
            'exp.1.role': 'Investigador doutorando',
            'exp.1.org': 'Software Reliability Lab, FEUP – Universidade do Porto, Portugal',
            'exp.1.date': '2026 até à atualidade',
            'exp.3.org': 'Universidade de Tartu, Estónia',
            'exp.1.b1': 'Desenvolvimento de fundamentos formais e probabilísticos para a fiabilidade do software, a experimentação estatística e a análise quantitativa de risco.',
            'exp.1.b2': 'Integração da demonstração interativa de teoremas, da metodologia estatística, da modelação probabilística e da análise empírica em sistemas de software científico.',
            'exp.2.role': 'Consultor estatístico',
            'exp.2.b1': 'Aconselhamento a equipas de investigação interdisciplinares em modelação estatística, planeamento de experiências e arquitetura de dados estruturados.',
            'exp.2.b2': 'Tradução de problemas matemáticos e computacionais complexos em pipelines de dados reprodutíveis e análises preditivas.',
            'exp.3.role': 'Investigador júnior em criptografia quântica',
            'exp.3.b1': 'Investigação no projeto internacional <em>Verification of Quantum Cryptography</em> (financiado pela Força Aérea dos EUA – AFOSR – e pelo programa Horizonte 2020 da UE).',
            'exp.3.b2': 'Utilização de provadores interativos de teoremas (Isabelle/HOL) para a verificação formal de protocolos de comunicação quântica, fazendo a ponte entre a física teórica e a engenharia de software.',
            'exp.4.role': 'Professor e assistente de ensino',
            'exp.4.b1': 'Lecionação e apoio a unidades curriculares de matemática avançada e de aplicações de informática para estudantes de engenharia e de matemática.',
            'sec.education': 'Formação académica e especializada',
            'edu.phd.title': 'Doutoramento em Engenharia Informática (PRODEI)',
            'edu.phd.date': 'setembro de 2026 até à atualidade',
            'edu.phd.org': 'Faculdade de Engenharia da Universidade do Porto (FEUP), Portugal',
            'edu.phd.desc': 'Investigação no Software Reliability Lab sobre a fiabilidade do software em condições de incerteza, combinando experimentação estatística, modelação probabilística, engenharia de software empírica, teoria das categorias aplicada e engenharia de provas formais.',
            'edu.phd.meta': '<strong>Unidades curriculares (2026/27):</strong> Metodologias para a Investigação Científica (PRODEI032), Planeamento da Investigação (PRODEI036), Simulação Social e Sistemas de Análise Complexa (PRODEI041).',
            'edu.msc1.title': 'Mestrado em Estatística',
            'edu.msc1.desc': 'Especialização em modelação preditiva avançada, análise computacional de dados, planeamento de experiências e inferência estatística.',
            'edu.msc2.title': 'Mestrado em Matemática (especialização em Informática)',
            'edu.msc3.title': 'Mestrado em Matemática',
            'edu.training': 'Formação especializada e bolsas (2018–21)',
            'edu.t1': '<strong>Advanced Data Science Specialization</strong>, IBM (2021) – Pipelines empresariais de aprendizagem automática e infraestrutura de big data.',
            'edu.t2': '<strong>Quantum Information Training (Winter School)</strong>, Universidade Hebraica de Jerusalém (2019) – Fundamentos matemáticos da computação quântica.',
            'edu.t3': '<strong>Bolsa de investigação em matemática computacional</strong>, LaBRI, Universidade de Bordéus, França (2018) – Matemática algorítmica e aplicações em engenharia informática.',
            'sec.skills': 'Competências técnicas, línguas e distinções',
            'sk.1.t': 'Estatística, inferência causal e aprendizagem automática',
            'sk.1.p': 'Planeamento estatístico de experiências, inferência causal, modelação preditiva, programação probabilística, análise quantitativa de risco e processamento de dados em grande escala.',
            'sk.2.t': 'Métodos formais e cálculo simbólico',
            'sk.2.p': 'Demonstração interativa de teoremas (Isabelle/HOL, Coq e Lean), resolução SMT (Z3), verificação formal e matemática simbólica.',
            'sk.3.t': 'Programação e engenharia de software',
            'sk.3.p': 'Python, R, TypeScript, Scala, Haskell, C++ e Mathematica; engenharia de software científico e pipelines de dados reprodutíveis.',
            'sk.4.t': 'Fundamentos matemáticos',
            'sk.4.p': 'Estatística computacional, teoria das probabilidades, teoria das categorias aplicada, criptografia clássica e quântica, e teoria dos números.',
            'skills.languages': 'Línguas',
            'lang.spanish': 'Espanhol',
            'lang.english': 'Inglês',
            'lang.french': 'Francês',
            'lang.portuguese': 'Português',
            'lang.native': 'Nativo',
            'lang.fluent': 'Fluente',
            'lang.learning': 'Em aprendizagem',
            'skills.awards': 'Prémios, bolsas e acreditações',
            'award.1': '<strong>Estatístico Associado (A.Stat.)</strong>, Statistical Society of Canada (2026) – Acreditação profissional em estatística.',
            'award.2': '<strong>Bolsa Charles-Brindamour</strong> – Atribuída a investigação baseada em dados, com impacto social, sobre os efeitos estatísticos das alterações climáticas na saúde pública.',
            'award.3': '<strong>Bolsa ERASMUS+</strong> – Bolsa europeia competitiva de mobilidade académica e de investigação colaborativa.',
            'award.4': '<strong>Prémio AARMS–CMS de posters para estudantes</strong> – Distinção pela investigação sobre os fundamentos matemáticos formais das publicações científicas.',
            'sec.games': 'Jogos',
            'games.lead': 'Jogos matemáticos interativos jogados inteiramente no navegador, com suporte para teclado e toque e com adversários computorizados sempre que faz sentido.',
            'games.aria': 'Jogos disponíveis',
            'games.sperner': 'um jogo combinatório para dois jogadores sobre triangulações, cores e triângulos arco-íris inevitáveis, baseado no lema de Sperner.',
            'sec.contact': 'Contacto e verificação',
            'contact.intro': 'Correio eletrónico público para questões académicas e colaboração:',
            'contact.protocolAria': 'Protocolo de segurança',
            'contact.protocolIntro': '<strong>Protocolo de segurança:</strong> trate qualquer contacto de contas não listadas como <strong>não verificado</strong>:',
            'contact.1': 'Não clique em ligações nem descarregue anexos de contas não verificadas.',
            'contact.2': 'Nunca partilhe palavras-passe ou informações pessoais.',
            'contact.3': 'Verifique a identidade através das contas oficiais listadas acima.',
            'contact.4': 'Se suspeitar de usurpação de identidade, informe-me através do correio eletrónico público deste sítio.',
            'footer.hosted': 'Alojado em',
            'footer.terms': 'Termos e condições',
            'footer.top': 'Voltar ao topo &uarr;',
            'page.notice': 'Esta entrada está disponível apenas em inglês. A navegação e as informações gerais do sítio estão traduzidas.',
            'page.breadcrumb': 'Percurso de navegação',
            'page.blogNav': 'Navegação do blogue',
            'page.navBlog': 'Blogue',
            'page.navAbout': 'Sobre mim',
            'page.navResearch': 'Investigação',
            'page.navPublications': 'Publicações',
            'page.navContact': 'Contacto',
            'page.navGame': 'A Maldição de Sperner',
            'page.studyNav': 'Navegação do estudo',
            'page.gameNav': 'Navegação do jogo',
            'page.gameNotice': 'Este jogo e as suas instruções estão disponíveis apenas em inglês. A navegação e as informações gerais do sítio estão traduzidas.',
            'nav.settings': 'Definições do sítio',
        },
        'fr-FR': {
            'blog.title1': 'Logiciels pour le plan d’expériences : associer les outils aux problèmes expérimentaux',
            'blog.title2': 'Plans d’expériences erronés publiés : études de cas instructives',
            'blog.title3': "Audits méthodologiques à l'échelle du terrain et critiques de classes de plans",
            'games.name': 'La Malédiction de Sperner',
            'meta.title': 'José Manuel Rodríguez Caballero | Statistique · Vérification',
            'meta.description': "Doctorant à l'Université de Porto et statisticien associé (A.Stat.). Recherche en statistique computationnelle et en vérification formelle.",
            'skip': 'Aller au contenu principal',
            'nav.primary': 'Navigation principale',
            'theme.label': 'Thème',
            'theme.light': 'Clair',
            'theme.dark': 'Sombre',
            'theme.system': 'Système',
            'lang.label': 'Langue',
            'speed.paused': 'En pause',
            'speed.slow': 'Lente',
            'speed.medium': 'Moyenne',
            'speed.fast': 'Rapide',
            'speed.extreme': 'Très rapide',
            'speed.reduced': 'En pause (mouvement réduit)',
            'anim.label': "Vitesse de l'animation d'arrière-plan",
            'hero.portraitAlt': 'Portrait de José Manuel Rodríguez Caballero',
            'hero.role': 'Doctorant en ingénierie informatique (FEUP, Université de Porto) <span aria-hidden="true">·</span> Statisticien associé (A.Stat.)',
            'hero.affiliation': '<a href="https://sr-lab.github.io/author/Jose-Caballero/" rel="noreferrer">Software Reliability Lab</a>, DEI – Faculté d\'ingénierie de l\'Université de Porto (FEUP)',
            'sec.research': 'Profil de recherche',
            'badges.aria': 'Diplômes et qualifications',
            'badge.stats': 'Master en statistique',
            'badge.mathcs': 'Master en mathématiques (spécialisation informatique)',
            'badge.math': 'Master en mathématiques',
            'research.lead': "Doctorant en ingénierie informatique à la Faculté d'ingénierie de l'Université de Porto (PRODEI–FEUP) et statisticien associé accrédité (<strong>A.Stat.</strong>, Société statistique du Canada, 2026), titulaire de trois masters en statistique, en mathématiques (spécialisation informatique) et en mathématiques.",
            'research.body1': "Mes recherches se situent à l'intersection de la <strong>statistique computationnelle</strong>, du <strong>plan d'expériences statistique</strong>, de la <strong>vérification formelle</strong> et de l'<strong>apprentissage automatique</strong>. J'étudie comment une structure mathématique – qui s'appuie sur la théorie des probabilités, l'inférence causale, la preuve interactive de théorèmes et la théorie des catégories appliquée – peut renforcer la fiabilité, la transparence et la reproductibilité des analyses fondées sur les données et des logiciels scientifiques.",
            'research.body2': "Mes travaux publiés couvrent l'analyse fonctionnelle formalisée pour la cryptographie quantique dans Isabelle/HOL, la théorie combinatoire et analytique des nombres, la modélisation prédictive et le conseil statistique interdisciplinaire. Qu'il s'agisse de travaux théoriques ou appliqués, je m'engage en faveur d'outils scientifiques libres, de la rigueur empirique et d'une recherche fondée mathématiquement, à impact durable sur la fiabilité des logiciels, la santé publique et la résilience climatique.",
            'metrics.aria': 'Résumé de la recherche',
            'metric.papers': 'Articles évalués par les pairs',
            'metric.afpEntries': '3 entrées',
            'metric.masters': 'Masters',
            'metric.mastersValue': '3 masters',
            'metric.accreditation': 'Accréditation',
            'sec.profiles': 'Comptes officiels et références en ligne',
            'cat.identifiers': 'Identifiants et bases de données de recherche',
            'cat.affiliations': 'Affiliations académiques et archives formelles',
            'cat.code': 'Code et cryptographie',
            'cat.social': 'Réseaux sociaux',
            'link.sscDirectory': 'Annuaire SSC (A.Stat.)',
            'sec.publications': 'Publications évaluées par les pairs',
            'pub.note': 'Classées par ordre chronologique inverse (hors prépublications). Les indicateurs complets de citations sont disponibles sur <a href="https://scholar.google.com/citations?hl=en&amp;user=D8zDZ7IAAAAJ&amp;view_op=list_works&amp;sortby=pubdate" rel="noreferrer">Google Scholar</a> et <a href="https://orcid.org/0000-0002-3100-1722" rel="noreferrer">ORCID</a>. Les titres et les noms des revues ou conférences sont donnés dans leur langue d\'origine.',
            'pub.journalHeading': 'Articles de revues et de conférences (12)',
            'pub.afpHeading': 'Archive of Formal Proofs – formalisations évaluées par les pairs (trois)',
            'sec.blog': 'Blog scientifique',
            'blog.summary1': "Répertoire de bibliothèques libres, de paquets autonomes et de suites commerciales pour le plan d'expériences statistique (DoE), avec leurs sites officiels.",
            'blog.summary2': "Répertoire d'études publiées présentant des défauts documentés dans leur plan d'expériences statistique, avec des liens vers chaque source originale et vers la critique méthodologique ou la correction publiée.",
            'blog.summary3': "Répertoire d'audits à l'échelle d'un domaine, documentant des problèmes récurrents de plan expérimental : dispositions systématiques, pseudoréplication, facteurs de confusion précliniques et interférences entre traitement et témoin.",
            'blog.read': "Lire l'article &rarr;",
            'sec.portfolio': 'Portfolio de développement logiciel',
            'portfolio.lead': "Des programmes qui s'exécutent dans votre navigateur, avec leur code source. Lorsqu'un résultat peut être prouvé, vous pouvez vérifier la preuve sur votre propre ordinateur.",
            'portfolio.rainproof': "Un planificateur d'argent et de décisions. Vous dessinez un plan sous forme d'arbre, un processus de décision markovien trouve les meilleurs choix et une logique lative dit ce que le plan garantit. Lean 4 prouve les réponses sur votre propre ordinateur.",
            'portfolio.open': 'Ouvrir le planificateur &rarr;',
            'portfolio.lean': 'Vérifier avec Lean 4',
            'sec.experience': 'Expérience de recherche et académique',
            'exp.1.role': 'Chercheur doctorant',
            'exp.1.org': 'Software Reliability Lab, FEUP – Université de Porto, Portugal',
            'exp.1.date': '2026 à aujourd\'hui',
            'exp.3.org': 'Université de Tartu, Estonie',
            'exp.1.b1': "Développement de fondements formels et probabilistes pour la fiabilité des logiciels, l'expérimentation statistique et l'analyse quantitative des risques.",
            'exp.1.b2': "Intégration de la preuve interactive de théorèmes, de la méthodologie statistique, de la modélisation probabiliste et de l'analyse empirique dans des systèmes logiciels scientifiques.",
            'exp.2.role': 'Consultant statistique',
            'exp.2.b1': "Conseil à des équipes de recherche interdisciplinaires en modélisation statistique, plan d'expériences et architecture de données structurées.",
            'exp.2.b2': 'Traduction de problèmes mathématiques et informatiques complexes en chaînes de traitement de données reproductibles et en analyses prédictives.',
            'exp.3.role': 'Chercheur junior en cryptographie quantique',
            'exp.3.b1': "Recherche au sein du projet international <em>Verification of Quantum Cryptography</em> (financé par l'Air Force Office of Scientific Research et par le programme européen Horizon 2020).",
            'exp.3.b2': "Utilisation d'assistants de preuve interactifs (Isabelle/HOL) pour la vérification formelle de protocoles de communication quantique, à la jonction de la physique théorique et du génie logiciel.",
            'exp.4.role': "Chargé de cours et assistant d'enseignement",
            'exp.4.b1': "Enseignement et accompagnement de cours de mathématiques avancées et d'applications informatiques pour des étudiants en ingénierie et en mathématiques.",
            'sec.education': 'Formation et perfectionnement spécialisé',
            'edu.phd.title': 'Doctorat en ingénierie informatique (PRODEI)',
            'edu.phd.date': 'septembre 2026 à aujourd\'hui',
            'edu.phd.org': "Faculté d'ingénierie de l'Université de Porto (FEUP), Portugal",
            'edu.phd.desc': "Recherche au Software Reliability Lab sur la fiabilité des logiciels en présence d'incertitude, combinant expérimentation statistique, modélisation probabiliste, génie logiciel empirique, théorie des catégories appliquée et ingénierie des preuves formelles.",
            'edu.phd.meta': '<strong>Enseignements (2026/27) :</strong> méthodologie de la recherche scientifique (PRODEI032), planification de la recherche (PRODEI036), simulation sociale et systèmes d\'analyse complexes (PRODEI041).',
            'edu.msc1.title': 'Master en statistique',
            'edu.msc1.desc': "Spécialisation en modélisation prédictive avancée, analyse computationnelle des données, plan d'expériences et inférence statistique.",
            'edu.msc2.title': 'Master en mathématiques (spécialisation informatique)',
            'edu.msc3.title': 'Master en mathématiques',
            'edu.training': 'Formation spécialisée et bourses (2018–21)',
            'edu.t1': '<strong>Advanced Data Science Specialization</strong>, IBM (2021) – Chaînes d\'apprentissage automatique en entreprise et infrastructure de big data.',
            'edu.t2': '<strong>Quantum Information Training (Winter School)</strong>, université hébraïque de Jérusalem (2019) – Fondements mathématiques de l\'informatique quantique.',
            'edu.t3': '<strong>Bourse de recherche en mathématiques computationnelles</strong>, LaBRI, université de Bordeaux, France (2018) – Mathématiques algorithmiques et applications en génie informatique.',
            'sec.skills': 'Compétences techniques, langues et distinctions',
            'sk.1.t': 'Statistique, inférence causale et apprentissage automatique',
            'sk.1.p': "Plan d'expériences statistique, inférence causale, modélisation prédictive, programmation probabiliste, analyse quantitative des risques et traitement de données à grande échelle.",
            'sk.2.t': 'Méthodes formelles et calcul symbolique',
            'sk.2.p': 'Preuve interactive de théorèmes (Isabelle/HOL, Coq et Lean), résolution SMT (Z3), vérification formelle et mathématiques symboliques.',
            'sk.3.t': 'Programmation et génie logiciel',
            'sk.3.p': 'Python, R, TypeScript, Scala, Haskell, C++ et Mathematica ; génie logiciel scientifique et chaînes de traitement de données reproductibles.',
            'sk.4.t': 'Fondements mathématiques',
            'sk.4.p': 'Statistique computationnelle, théorie des probabilités, théorie des catégories appliquée, cryptographie classique et quantique, et théorie des nombres.',
            'skills.languages': 'Langues',
            'lang.spanish': 'Espagnol',
            'lang.english': 'Anglais',
            'lang.french': 'Français',
            'lang.portuguese': 'Portugais',
            'lang.native': 'Langue maternelle',
            'lang.fluent': 'Courant',
            'lang.learning': "En cours d'apprentissage",
            'skills.awards': 'Prix, bourses et accréditations',
            'award.1': '<strong>Statisticien associé (A.Stat.)</strong>, Société statistique du Canada (2026) – Accréditation professionnelle en statistique.',
            'award.2': '<strong>Bourse Charles-Brindamour</strong> – Attribuée pour une recherche fondée sur les données, à fort impact social, sur les effets statistiques du changement climatique sur la santé publique.',
            'award.3': '<strong>Bourse ERASMUS+</strong> – Bourse européenne compétitive de mobilité académique et de recherche collaborative.',
            'award.4': '<strong>Prix AARMS–CMS du meilleur poster étudiant</strong> – Distinction pour des recherches sur les fondements mathématiques formels des publications scientifiques.',
            'sec.games': 'Jeux',
            'games.lead': "Jeux mathématiques interactifs, jouables entièrement dans le navigateur, avec prise en charge du clavier et du tactile, et adversaires informatiques lorsque c'est pertinent.",
            'games.aria': 'Jeux disponibles',
            'games.sperner': "un jeu combinatoire à deux joueurs sur des triangulations, des couleurs et des triangles arc-en-ciel inévitables, fondé sur le lemme de Sperner.",
            'sec.contact': 'Contact et vérification',
            'contact.intro': 'Adresse électronique publique pour les demandes académiques et la collaboration :',
            'contact.protocolAria': 'Protocole de sécurité',
            'contact.protocolIntro': '<strong>Protocole de sécurité :</strong> considérez tout contact provenant de comptes non listés comme <strong>non vérifié</strong> :',
            'contact.1': 'Ne cliquez sur aucun lien et ne téléchargez aucune pièce jointe provenant de comptes non vérifiés.',
            'contact.2': 'Ne communiquez jamais de mot de passe ni d\'informations personnelles.',
            'contact.3': 'Vérifiez l\'identité à l\'aide des comptes officiels listés ci-dessus.',
            'contact.4': 'En cas de soupçon d\'usurpation d\'identité, merci de me prévenir à l\'adresse électronique publique de ce site.',
            'footer.hosted': 'Hébergé sur',
            'footer.terms': 'Conditions d\'utilisation',
            'footer.top': 'Retour en haut &uarr;',
            'page.notice': "Cette entrée n'est disponible qu'en anglais. La navigation et les informations générales du site sont traduites.",
            'page.breadcrumb': 'Fil d\'Ariane',
            'page.blogNav': 'Navigation du blog',
            'page.navBlog': 'Blog',
            'page.navAbout': 'À propos',
            'page.navResearch': 'Recherche',
            'page.navPublications': 'Publications',
            'page.navContact': 'Contact',
            'page.navGame': 'La Malédiction de Sperner',
            'page.studyNav': "Navigation de l'étude",
            'page.gameNav': 'Navigation du jeu',
            'page.gameNotice': "Ce jeu et ses instructions ne sont disponibles qu'en anglais. La navigation et les informations générales du site sont traduites.",
            'nav.settings': 'Paramètres du site',
        },
        'es-ES': {
            'blog.title1': 'Software para el diseño de experimentos: herramientas adecuadas para cada problema experimental',
            'blog.title2': 'Diseños experimentales erróneos publicados: casos de estudio instructivos',
            'blog.title3': 'Auditorías metodológicas de ámbito general y críticas de clases de diseño',
            'games.name': 'La maldición de Sperner',
            'meta.title': 'José Manuel Rodríguez Caballero | Estadística · Verificación',
            'meta.description': 'Doctorando por la Universidad de Oporto y Estadístico Asociado (A.Stat.). Investigación en estadística computacional y verificación formal.',
            'skip': 'Ir al contenido principal',
            'nav.primary': 'Navegación principal',
            'theme.label': 'Tema',
            'theme.light': 'Claro',
            'theme.dark': 'Oscuro',
            'theme.system': 'Sistema',
            'lang.label': 'Idioma',
            'speed.paused': 'Pausado',
            'speed.slow': 'Lento',
            'speed.medium': 'Medio',
            'speed.fast': 'Rápido',
            'speed.extreme': 'Muy rápido',
            'speed.reduced': 'Pausado (movimiento reducido)',
            'anim.label': 'Velocidad de la animación de fondo',
            'hero.portraitAlt': 'Retrato de José Manuel Rodríguez Caballero',
            'hero.role': 'Doctorando en Ingeniería Informática (FEUP, Universidad de Oporto) <span aria-hidden="true">·</span> Estadístico Asociado (A.Stat.)',
            'hero.affiliation': '<a href="https://sr-lab.github.io/author/Jose-Caballero/" rel="noreferrer">Software Reliability Lab</a>, DEI – Facultad de Ingeniería, Universidad de Oporto (FEUP)',
            'sec.research': 'Perfil investigador',
            'badges.aria': 'Titulaciones y acreditaciones',
            'badge.stats': 'Máster en Estadística',
            'badge.mathcs': 'Máster en Matemáticas (especialidad en informática)',
            'badge.math': 'Máster en Matemáticas',
            'research.lead': 'Investigador doctoral en Ingeniería Informática en la Facultad de Ingeniería de la Universidad de Oporto (PRODEI–FEUP) y Estadístico Asociado acreditado (<strong>A.Stat.</strong>, Sociedad Estadística de Canadá, 2026), con tres másteres: en estadística, en matemáticas (especialidad en informática) y en matemáticas.',
            'research.body1': 'Mi investigación se sitúa en la intersección de la <strong>estadística computacional</strong>, el <strong>diseño estadístico de experimentos</strong>, la <strong>verificación formal</strong> y el <strong>aprendizaje automático</strong>. Estudio cómo la estructura matemática —apoyada en la teoría de la probabilidad, la inferencia causal, la demostración interactiva de teoremas y la teoría de categorías aplicada— puede reforzar la fiabilidad, la transparencia y la reproducibilidad de los análisis basados en datos y del software científico.',
            'research.body2': 'Mi obra publicada abarca el análisis funcional formalizado para la criptografía cuántica en Isabelle/HOL, la teoría de números combinatoria y analítica, la modelización predictiva y la consultoría estadística interdisciplinar. Tanto en el trabajo teórico como en el aplicado, me comprometo con las herramientas científicas de código abierto, el rigor empírico y la investigación con fundamento matemático y un impacto duradero en la fiabilidad del software, la salud pública y la resiliencia frente al clima.',
            'metrics.aria': 'Resumen de investigación',
            'metric.papers': 'Artículos revisados por pares',
            'metric.afpEntries': '3 entradas',
            'metric.masters': 'Másteres',
            'metric.mastersValue': '3 másteres',
            'metric.accreditation': 'Acreditación',
            'sec.profiles': 'Cuentas oficiales y referencias en línea',
            'cat.identifiers': 'Identificadores de investigador e índices',
            'cat.affiliations': 'Afiliaciones académicas y archivos formales',
            'cat.code': 'Código y criptografía',
            'cat.social': 'Cuentas en redes sociales',
            'link.sscDirectory': 'Directorio SSC (A.Stat.)',
            'sec.publications': 'Publicaciones revisadas por pares',
            'pub.note': 'Ordenadas de la más reciente a la más antigua (sin incluir preimpresiones). Las métricas completas de citas están disponibles en <a href="https://scholar.google.com/citations?hl=en&amp;user=D8zDZ7IAAAAJ&amp;view_op=list_works&amp;sortby=pubdate" rel="noreferrer">Google Scholar</a> y <a href="https://orcid.org/0000-0002-3100-1722" rel="noreferrer">ORCID</a>.',
            'pub.journalHeading': 'Artículos de revista y de congreso (12)',
            'pub.afpHeading': 'Archive of Formal Proofs: formalizaciones revisadas por pares (tres)',
            'sec.blog': 'Blog científico',
            'blog.summary1': 'Un directorio de bibliotecas de código abierto, paquetes independientes y suites comerciales para el diseño estadístico de experimentos (DoE), junto con sus sitios web oficiales.',
            'blog.summary2': 'Un directorio de estudios publicados con defectos documentados en su diseño estadístico de experimentos, con enlaces a cada fuente original y a una crítica o corrección metodológica publicada.',
            'blog.summary3': 'Un directorio de auditorías de ámbito general que documentan problemas recurrentes en el diseño experimental, incluidos los diseños sistemáticos, la pseudorreplicación, la confusión preclínica y la interferencia entre tratamiento y control.',
            'blog.read': 'Leer entrada →',
            'sec.portfolio': 'Portafolio de desarrollo de software',
            'portfolio.lead': 'Programas que se ejecutan en el navegador, con su código fuente. Cuando un resultado puede demostrarse, puede comprobar la demostración en su propio ordenador.',
            'portfolio.rainproof': 'Un planificador de finanzas y decisiones. Usted dibuja un plan como un árbol, un proceso de decisión de Markov encuentra las mejores elecciones y una lógica lativa indica lo que el plan garantiza. Lean 4 demuestra las respuestas en su propio ordenador.',
            'portfolio.open': 'Abrir el planificador →',
            'portfolio.lean': 'Compruébelo con Lean 4',
            'sec.experience': 'Experiencia investigadora y académica',
            'exp.1.role': 'Investigador doctoral',
            'exp.1.org': 'Software Reliability Lab, FEUP – Universidad de Oporto, Portugal',
            'exp.1.date': '2026 – actualidad',
            'exp.3.org': 'Universidad de Tartu, Estonia',
            'exp.1.b1': 'Desarrollo de fundamentos formales y probabilísticos para la fiabilidad del software, la experimentación estadística y el análisis cuantitativo de riesgos.',
            'exp.1.b2': 'Integración de la demostración interactiva de teoremas, la metodología estadística, la modelización probabilística y el análisis empírico en sistemas de software científico.',
            'exp.2.role': 'Consultor estadístico',
            'exp.2.b1': 'Asesoramiento a equipos de investigación interdisciplinares sobre modelización estadística, diseño de experimentos y arquitectura de datos estructurados.',
            'exp.2.b2': 'Traducción de problemas matemáticos y computacionales complejos en flujos de datos reproducibles y análisis predictivos.',
            'exp.3.role': 'Investigador júnior en criptografía cuántica',
            'exp.3.b1': 'Investigación en el proyecto internacional <em>Verificación de la criptografía cuántica</em> (financiado por la Oficina de Investigación Científica de la Fuerza Aérea de EE. UU. y por el programa Horizonte 2020 de la UE).',
            'exp.3.b2': 'Uso de demostradores interactivos de teoremas (Isabelle/HOL) para la verificación formal de protocolos de comunicación cuántica, uniendo la física teórica y la ingeniería de software.',
            'exp.4.role': 'Profesor y profesor ayudante',
            'exp.4.b1': 'Impartición y apoyo de asignaturas de matemáticas avanzadas y de aplicaciones informáticas para estudiantes de ingeniería y matemáticas.',
            'sec.education': 'Formación académica y especializada',
            'edu.phd.title': 'Doctorado en Ingeniería Informática (PRODEI)',
            'edu.phd.date': 'Septiembre de 2026 – actualidad',
            'edu.phd.org': 'Facultad de Ingeniería, Universidad de Oporto (FEUP), Portugal',
            'edu.phd.desc': 'Investigación en el Software Reliability Lab sobre la fiabilidad del software en condiciones de incertidumbre, combinando experimentación estadística, modelización probabilística, ingeniería de software empírica, teoría de categorías aplicada e ingeniería de demostraciones formales.',
            'edu.phd.meta': '<strong>Asignaturas (2026/27):</strong> Metodologías de la investigación científica (PRODEI032), Planificación de la investigación (PRODEI036) y Sistemas de simulación social y de análisis complejo (PRODEI041).',
            'edu.msc1.title': 'Máster en Estadística',
            'edu.msc1.desc': 'Especialización en modelización predictiva avanzada, análisis computacional de datos, diseño de experimentos e inferencia estadística.',
            'edu.msc2.title': 'Máster en Matemáticas (especialidad en informática)',
            'edu.msc3.title': 'Máster en Matemáticas',
            'edu.training': 'Formación especializada y becas (2018–21)',
            'edu.t1': '<strong>Especialización avanzada en ciencia de datos</strong>, IBM (2021) – Canales de aprendizaje automático empresarial e infraestructuras de big data.',
            'edu.t2': '<strong>Formación en información cuántica (escuela de invierno)</strong>, Universidad Hebrea de Jerusalén (2019) – Fundamentos matemáticos de la computación cuántica.',
            'edu.t3': '<strong>Beca de investigación en matemática computacional</strong>, LaBRI, Universidad de Burdeos, Francia (2018) – Matemática algorítmica y aplicaciones de ingeniería informática.',
            'sec.skills': 'Competencias técnicas, idiomas y distinciones',
            'sk.1.t': 'Estadística, inferencia causal y aprendizaje automático',
            'sk.1.p': 'Diseño estadístico de experimentos, inferencia causal, modelización predictiva, programación probabilística, análisis cuantitativo de riesgos y procesamiento de datos a gran escala.',
            'sk.2.t': 'Métodos formales y cálculo simbólico',
            'sk.2.p': 'Demostración interactiva de teoremas (Isabelle/HOL, Coq y Lean), resolución SMT (Z3), verificación formal y matemática simbólica.',
            'sk.3.t': 'Programación e ingeniería de software',
            'sk.3.p': 'Python, R, TypeScript, Scala, Haskell, C++ y Mathematica; ingeniería de software científico y flujos de datos reproducibles.',
            'sk.4.t': 'Fundamentos matemáticos',
            'sk.4.p': 'Estadística computacional, teoría de la probabilidad, teoría de categorías aplicada, criptografía clásica y cuántica, y teoría de números.',
            'skills.languages': 'Idiomas',
            'lang.spanish': 'Español',
            'lang.english': 'Inglés',
            'lang.french': 'Francés',
            'lang.portuguese': 'Portugués',
            'lang.native': 'Nativo',
            'lang.fluent': 'Fluido',
            'lang.learning': 'En aprendizaje',
            'skills.awards': 'Premios, becas y acreditaciones',
            'award.1': '<strong>Estadístico Asociado (A.Stat.)</strong>, Sociedad Estadística de Canadá (2026) – Acreditación profesional en estadística.',
            'award.2': '<strong>Beca Charles-Brindamour</strong> – Concedida a una investigación basada en datos y de impacto social sobre los efectos estadísticos del cambio climático en la salud pública.',
            'award.3': '<strong>Beca ERASMUS+</strong> – Ayuda europea competitiva para la movilidad académica y la investigación colaborativa.',
            'award.4': '<strong>Premio AARMS–CMS al póster de estudiante</strong> – Reconocimiento a la investigación sobre los fundamentos matemáticos formales de las publicaciones científicas.',
            'sec.games': 'Juegos',
            'games.lead': 'Juegos matemáticos interactivos que se juegan íntegramente en el navegador, con soporte para teclado y pantalla táctil y, cuando procede, con oponentes informáticos.',
            'games.aria': 'Juegos disponibles',
            'games.sperner': 'un juego combinatorio para dos jugadores de triangulaciones, colores y triángulos arcoíris inevitables, basado en el lema de Sperner.',
            'sec.contact': 'Contacto y verificación',
            'contact.intro': 'Correo público para consultas académicas y colaboración:',
            'contact.protocolAria': 'Protocolo de seguridad',
            'contact.protocolIntro': '<strong>Protocolo de seguridad:</strong> trate cualquier contacto de cuentas no listadas como <strong>no verificado</strong>:',
            'contact.1': 'No haga clic en enlaces ni descargue archivos adjuntos de cuentas no verificadas.',
            'contact.2': 'No comparta nunca contraseñas ni datos personales.',
            'contact.3': 'Verifique la identidad mediante las cuentas oficiales indicadas más arriba.',
            'contact.4': 'Si sospecha de una suplantación de identidad, notifíquemelo a través del correo público de este sitio.',
            'footer.hosted': 'Alojado en',
            'footer.terms': 'Términos y condiciones',
            'footer.top': 'Volver arriba ↑',
            'page.notice': 'Esta entrada solo está disponible en inglés. La navegación del sitio y la información general están traducidas.',
            'page.breadcrumb': 'Ruta de navegación',
            'page.blogNav': 'Navegación del blog',
            'page.navBlog': 'Blog',
            'page.navAbout': 'Acerca de',
            'page.navResearch': 'Investigación',
            'page.navPublications': 'Publicaciones',
            'page.navContact': 'Contacto',
            'page.navGame': 'La maldición de Sperner',
            'page.studyNav': 'Navegación de la entrada',
            'page.gameNav': 'Navegación del juego',
            'page.gameNotice': 'Este juego y sus instrucciones solo están disponibles en inglés. La navegación del sitio y la información general están traducidas.',
            'nav.settings': 'Ajustes del sitio',
        },
        'it-IT': {
            'blog.title1': 'Software per il disegno degli esperimenti: scegliere gli strumenti in base ai problemi sperimentali',
            'blog.title2': 'Disegni sperimentali errati pubblicati: casi di studio istruttivi',
            'blog.title3': 'Audit metodologici di settore e critiche alle classi di disegni',
            'games.name': 'La maledizione di Sperner',
            'meta.title': 'José Manuel Rodríguez Caballero | Statistica · Verifica',
            'meta.description': 'Candidato al dottorato presso l\'Università di Porto e statistico associato (A.Stat.). Ricerca in statistica computazionale e verifica formale.',
            'skip': 'Vai al contenuto principale',
            'nav.primary': 'Navigazione principale',
            'theme.label': 'Tema',
            'theme.light': 'Chiaro',
            'theme.dark': 'Scuro',
            'theme.system': 'Sistema',
            'lang.label': 'Lingua',
            'speed.paused': 'In pausa',
            'speed.slow': 'Lenta',
            'speed.medium': 'Media',
            'speed.fast': 'Veloce',
            'speed.extreme': 'Velocissima',
            'speed.reduced': 'In pausa (movimento ridotto)',
            'anim.label': 'Velocità dell\'animazione di sfondo',
            'hero.portraitAlt': 'Ritratto di José Manuel Rodríguez Caballero',
            'hero.role': 'Candidato al dottorato in Ingegneria informatica (FEUP, Università di Porto) <span aria-hidden="true">·</span> Statistico associato (A.Stat.)',
            'hero.affiliation': '<a href="https://sr-lab.github.io/author/Jose-Caballero/" rel="noreferrer">Software Reliability Lab</a>, DEI – Facoltà di Ingegneria, Università di Porto (FEUP)',
            'sec.research': 'Profilo di ricerca',
            'badges.aria': 'Titoli e lauree',
            'badge.stats': 'MSc in Statistica',
            'badge.mathcs': 'MSc in Matematica (specializzazione in informatica)',
            'badge.math': 'MSc in Matematica',
            'research.lead': 'Dottorando in Ingegneria informatica presso la Facoltà di Ingegneria dell\'Università di Porto (PRODEI–FEUP) e statistico associato accreditato (<strong>A.Stat.</strong>, Statistical Society of Canada, 2026), con tre lauree magistrali in statistica, matematica (specializzazione in informatica) e matematica.',
            'research.body1': 'La mia ricerca si colloca all\'intersezione tra <strong>statistica computazionale</strong>, <strong>disegno statistico degli esperimenti</strong>, <strong>verifica formale</strong> e <strong>apprendimento automatico</strong>. Studio come la struttura matematica – attingendo alla teoria della probabilità, all\'inferenza causale, alla dimostrazione interattiva di teoremi e alla teoria delle categorie applicata – possa rafforzare l\'affidabilità, la trasparenza e la riproducibilità delle analisi basate sui dati e del software scientifico.',
            'research.body2': 'I miei lavori pubblicati spaziano dall\'analisi funzionale formalizzata per la crittografia quantistica in Isabelle/HOL alla teoria dei numeri combinatoria e analitica, dalla modellazione predittiva alla consulenza statistica interdisciplinare. Nel lavoro sia teorico sia applicato, mi impegno per strumenti scientifici open source, rigore empirico e ricerca matematicamente fondata, con un impatto duraturo sull\'affidabilità del software, sulla sanità pubblica e sulla resilienza climatica.',
            'metrics.aria': 'Sintesi della ricerca',
            'metric.papers': 'Articoli sottoposti a revisione paritaria',
            'metric.afpEntries': '3 voci',
            'metric.masters': 'Lauree magistrali',
            'metric.mastersValue': '3 MSc',
            'metric.accreditation': 'Accreditamento',
            'sec.profiles': 'Profili ufficiali e riferimenti online',
            'cat.identifiers': 'Identificativi e indici di ricerca',
            'cat.affiliations': 'Affiliazioni accademiche e archivi formali',
            'cat.code': 'Codice e crittografia',
            'cat.social': 'Profili social',
            'link.sscDirectory': 'Elenco SSC (A.Stat.)',
            'sec.publications': 'Pubblicazioni sottoposte a revisione paritaria',
            'pub.note': 'Elencate in ordine cronologico inverso (esclusi i preprint). Le metriche complete delle citazioni sono disponibili su <a href="https://scholar.google.com/citations?hl=en&amp;user=D8zDZ7IAAAAJ&amp;view_op=list_works&amp;sortby=pubdate" rel="noreferrer">Google Scholar</a> e <a href="https://orcid.org/0000-0002-3100-1722" rel="noreferrer">ORCID</a>.',
            'pub.journalHeading': 'Articoli su riviste e atti di convegni (12)',
            'pub.afpHeading': 'Archive of Formal Proofs – formalizzazioni sottoposte a revisione paritaria (tre)',
            'sec.blog': 'Blog scientifico',
            'blog.summary1': 'Un elenco di librerie open source, pacchetti autonomi e suite commerciali per il disegno statistico degli esperimenti (DoE), con i rispettivi siti ufficiali.',
            'blog.summary2': 'Un elenco di studi pubblicati con difetti documentati nel disegno statistico degli esperimenti, con collegamenti a ciascuna fonte originale e a una critica metodologica o a una correzione pubblicata.',
            'blog.summary3': 'Un elenco di audit di settore che documentano problemi ricorrenti nel disegno sperimentale, tra cui disposizioni sistematiche, pseudoreplicazione, confondimento preclinico e interferenza tra controllo e trattamento nei test di mercato.',
            'blog.read': 'Leggere la voce →',
            'sec.portfolio': 'Portfolio di sviluppo software',
            'portfolio.lead': 'Programmi che girano nel browser, con il loro codice sorgente. Quando un risultato può essere dimostrato, è possibile verificarne la dimostrazione sul proprio computer.',
            'portfolio.rainproof': 'Un pianificatore per denaro e decisioni. Si disegna un piano come un albero, un processo decisionale di Markov individua le scelte migliori e una logica lativa dice che cosa il piano garantisce. Lean 4 dimostra le risposte sul proprio computer.',
            'portfolio.open': 'Aprire il pianificatore →',
            'portfolio.lean': 'Verificare con Lean 4',
            'sec.experience': 'Esperienza di ricerca e accademica',
            'exp.1.role': 'Dottorando di ricerca',
            'exp.1.org': 'Software Reliability Lab, FEUP – Università di Porto, Portogallo',
            'exp.1.date': 'Dal 2026 a oggi',
            'exp.3.org': 'Università di Tartu, Estonia',
            'exp.1.b1': 'Sviluppo di fondamenti formali e probabilistici per l\'affidabilità del software, la sperimentazione statistica e l\'analisi quantitativa del rischio.',
            'exp.1.b2': 'Integrazione della dimostrazione interattiva di teoremi, della metodologia statistica, della modellazione probabilistica e dell\'analisi empirica nei sistemi di software scientifico.',
            'exp.2.role': 'Consulente statistico',
            'exp.2.b1': 'Ho assistito team di ricerca interdisciplinari nella modellazione statistica, nel disegno sperimentale e nell\'architettura di dati strutturati.',
            'exp.2.b2': 'Ho tradotto problemi matematici e computazionali complessi in pipeline di dati riproducibili e analisi predittive.',
            'exp.3.role': 'Ricercatore junior in crittografia quantistica',
            'exp.3.b1': 'Ho svolto ricerca nell\'ambito del progetto internazionale <em>Verification of Quantum Cryptography</em> (finanziato dall\'Air Force Office of Scientific Research e dal programma europeo Horizon 2020).',
            'exp.3.b2': 'Ho utilizzato i dimostratori interattivi di teoremi (Isabelle/HOL) per la verifica formale di protocolli di comunicazione quantistica, collegando fisica teorica e ingegneria del software.',
            'exp.4.role': 'Docente e assistente alla didattica',
            'exp.4.b1': 'Ho insegnato e supportato corsi di matematica avanzata e di applicazioni informatiche per studenti di ingegneria e matematica.',
            'sec.education': 'Istruzione e formazione specialistica',
            'edu.phd.title': 'Dottorato in Ingegneria informatica (PRODEI)',
            'edu.phd.date': 'Da settembre 2026 a oggi',
            'edu.phd.org': 'Facoltà di Ingegneria, Università di Porto (FEUP), Portogallo',
            'edu.phd.desc': 'Ricerca presso il Software Reliability Lab sull\'affidabilità del software in condizioni di incertezza, combinando sperimentazione statistica, modellazione probabilistica, ingegneria del software empirica, teoria delle categorie applicata e ingegneria delle dimostrazioni formali.',
            'edu.phd.meta': '<strong>Corsi (2026/27):</strong> Metodologie per la ricerca scientifica (PRODEI032), Pianificazione della ricerca (PRODEI036), Simulazione sociale e sistemi di analisi complessa (PRODEI041).',
            'edu.msc1.title': 'MSc in Statistica',
            'edu.msc1.desc': 'Specializzazione in modellazione predittiva avanzata, analisi computazionale dei dati, disegno sperimentale e inferenza statistica.',
            'edu.msc2.title': 'MSc in Matematica (specializzazione in informatica)',
            'edu.msc3.title': 'MSc in Matematica',
            'edu.training': 'Formazione specialistica e borse di studio (2018–21)',
            'edu.t1': '<strong>Specializzazione avanzata in data science</strong>, IBM (2021) – Pipeline di apprendimento automatico per le aziende e infrastrutture per i big data.',
            'edu.t2': '<strong>Corso di formazione in informazione quantistica (Winter School)</strong>, Università Ebraica di Gerusalemme (2019) – Fondamenti matematici del calcolo quantistico.',
            'edu.t3': '<strong>Borsa di ricerca in matematica computazionale</strong>, LaBRI, Università di Bordeaux, Francia (2018) – Matematica algoritmica e applicazioni di ingegneria informatica.',
            'sec.skills': 'Competenze tecniche, lingue e riconoscimenti',
            'sk.1.t': 'Statistica, inferenza causale e apprendimento automatico',
            'sk.1.p': 'Disegno statistico degli esperimenti, inferenza causale, modellazione predittiva, programmazione probabilistica, analisi quantitativa del rischio ed elaborazione di dati su larga scala.',
            'sk.2.t': 'Metodi formali e calcolo simbolico',
            'sk.2.p': 'Dimostrazione interattiva di teoremi (Isabelle/HOL, Coq e Lean), risoluzione SMT (Z3), verifica formale e matematica simbolica.',
            'sk.3.t': 'Programmazione e ingegneria del software',
            'sk.3.p': 'Python, R, TypeScript, Scala, Haskell, C++ e Mathematica; ingegneria del software scientifico e pipeline di dati riproducibili.',
            'sk.4.t': 'Fondamenti matematici',
            'sk.4.p': 'Statistica computazionale, teoria della probabilità, teoria delle categorie applicata, crittografia classica e quantistica, e teoria dei numeri.',
            'skills.languages': 'Lingue',
            'lang.spanish': 'Spagnolo',
            'lang.english': 'Inglese',
            'lang.french': 'Francese',
            'lang.portuguese': 'Portoghese',
            'lang.native': 'Madrelingua',
            'lang.fluent': 'Fluente',
            'lang.learning': 'In apprendimento',
            'skills.awards': 'Riconoscimenti, borse di studio e accreditamenti',
            'award.1': '<strong>Statistico associato (A.Stat.)</strong>, Statistical Society of Canada (2026) – Accreditamento professionale in statistica.',
            'award.2': '<strong>Borsa di studio Charles-Brindamour</strong> – Assegnata per una ricerca basata sui dati e di rilevanza sociale sugli effetti statistici del cambiamento climatico sulla sanità pubblica.',
            'award.3': '<strong>Borsa ERASMUS+</strong> – Mobilità accademica europea competitiva e finanziamento per la ricerca collaborativa.',
            'award.4': '<strong>AARMS–CMS Student Poster Award</strong> – Riconoscimento per la ricerca sui fondamenti matematici formali delle pubblicazioni scientifiche.',
            'sec.games': 'Giochi',
            'games.lead': 'Giochi matematici interattivi giocati interamente nel browser, con supporto per tastiera e touch e avversari computerizzati dove ha senso.',
            'games.aria': 'Giochi disponibili',
            'games.sperner': 'un gioco combinatorio per due giocatori su triangolazioni, colori e triangoli arcobaleno inevitabili, basato sul lemma di Sperner.',
            'sec.contact': 'Contatti e verifica',
            'contact.intro': 'Email pubblica per richieste accademiche e collaborazioni:',
            'contact.protocolAria': 'Protocollo di sicurezza',
            'contact.protocolIntro': '<strong>Protocollo di sicurezza:</strong> considerare ogni contatto da account non elencati come <strong>non verificato</strong>:',
            'contact.1': 'Non cliccare su link e non scaricare allegati da account non verificati.',
            'contact.2': 'Non condividere mai password o informazioni personali.',
            'contact.3': 'Verificare l\'identità usando gli account ufficiali elencati sopra.',
            'contact.4': 'In caso di sospetta sostituzione di persona, si prega di segnalarlo tramite l\'email pubblica di questo sito.',
            'footer.hosted': 'Ospitato su',
            'footer.terms': 'Termini e condizioni',
            'footer.top': 'Torna su ↑',
            'page.notice': 'Questa voce è disponibile solo in inglese. La navigazione del sito e le informazioni generali sono tradotte.',
            'page.breadcrumb': 'Percorso di navigazione',
            'page.blogNav': 'Navigazione del blog',
            'page.navBlog': 'Blog',
            'page.navAbout': 'Profilo',
            'page.navResearch': 'Ricerca',
            'page.navPublications': 'Pubblicazioni',
            'page.navContact': 'Contatti',
            'page.navGame': 'La maledizione di Sperner',
            'page.studyNav': 'Navigazione dello studio',
            'page.gameNav': 'Navigazione del gioco',
            'page.gameNotice': 'Questo gioco e le sue istruzioni sono disponibili solo in inglese. La navigazione del sito e le informazioni generali sono tradotte.',
            'nav.settings': 'Impostazioni del sito',
        },
        'de-DE': {
            'blog.title1': 'Software zur Versuchsplanung: Werkzeuge passend zu experimentellen Problemen',
            'blog.title2': 'Veröffentlichte fehlerhafte Versuchspläne: lehrreiche Fallstudien',
            'blog.title3': 'Fachweite Audits und Kritiken an Versuchsklassen',
            'games.name': 'Sperners Fluch',
            'meta.title': 'José Manuel Rodríguez Caballero | Statistik · Verifikation',
            'meta.description': 'Doktorand an der Universität Porto und Associate Statistician (A.Stat.). Forschung in computergestützter Statistik und formaler Verifikation.',
            'skip': 'Direkt zum Hauptinhalt springen',
            'nav.primary': 'Hauptnavigation',
            'theme.label': 'Darstellung',
            'theme.light': 'Hell',
            'theme.dark': 'Dunkel',
            'theme.system': 'System',
            'lang.label': 'Sprache',
            'speed.paused': 'Angehalten',
            'speed.slow': 'Langsam',
            'speed.medium': 'Mittel',
            'speed.fast': 'Schnell',
            'speed.extreme': 'Sehr schnell',
            'speed.reduced': 'Angehalten (reduzierte Bewegung)',
            'anim.label': 'Geschwindigkeit der Hintergrundanimation',
            'hero.portraitAlt': 'Porträt von José Manuel Rodríguez Caballero',
            'hero.role': 'Doktorand in Informatik (FEUP, Universität Porto) <span aria-hidden="true">·</span> Associate Statistician (A.Stat.)',
            'hero.affiliation': '<a href="https://sr-lab.github.io/author/Jose-Caballero/" rel="noreferrer">Software Reliability Lab</a>, DEI – Fakultät für Ingenieurwissenschaften, Universität Porto (FEUP)',
            'sec.research': 'Forschungsprofil',
            'badges.aria': 'Qualifikationen und Abschlüsse',
            'badge.stats': 'MSc Statistik',
            'badge.mathcs': 'MSc Mathematik (Schwerpunkt Informatik)',
            'badge.math': 'MSc Mathematik',
            'research.lead': 'Doktorand der Informatik an der Fakultät für Ingenieurwissenschaften der Universität Porto (PRODEI–FEUP) und akkreditierter Associate Statistician (<strong>A.Stat.</strong>, Statistical Society of Canada, 2026), mit drei Master-Abschlüssen in Statistik, Mathematik (Schwerpunkt Informatik) und Mathematik.',
            'research.body1': 'Meine Forschung liegt an der Schnittstelle von <strong>computergestützter Statistik</strong>, <strong>statistischer Versuchsplanung</strong>, <strong>formaler Verifikation</strong> und <strong>maschinellem Lernen</strong>. Ich untersuche, wie mathematische Struktur – gestützt auf Wahrscheinlichkeitstheorie, kausale Inferenz, interaktives Beweisen und angewandte Kategorientheorie – die Verlässlichkeit, Transparenz und Reproduzierbarkeit datengetriebener Analysen und wissenschaftlicher Software stärken kann.',
            'research.body2': 'Meine veröffentlichten Arbeiten umfassen formalisierte Funktionalanalysis für Quantenkryptographie in Isabelle/HOL, kombinatorische und analytische Zahlentheorie, prädiktive Modellierung und interdisziplinäre statistische Beratung. In theoretischer wie angewandter Arbeit setze ich mich für Open-Source-Werkzeuge für wissenschaftliche Software, empirische Genauigkeit und mathematisch fundierte Forschung mit nachhaltiger Wirkung für Softwarezuverlässigkeit, öffentliche Gesundheit und Klimaresilienz ein.',
            'metrics.aria': 'Forschungsübersicht',
            'metric.papers': 'Begutachtete Veröffentlichungen',
            'metric.afpEntries': '3 Einträge',
            'metric.masters': 'Master-Abschlüsse',
            'metric.mastersValue': '3 MSc',
            'metric.accreditation': 'Akkreditierung',
            'sec.profiles': 'Offizielle Konten und Online-Verweise',
            'cat.identifiers': 'Forscherkennungen und Verzeichnisse',
            'cat.affiliations': 'Akademische Zugehörigkeiten und formale Archive',
            'cat.code': 'Code und Kryptographie',
            'cat.social': 'Soziale Konten',
            'link.sscDirectory': 'SSC-Verzeichnis (A.Stat.)',
            'sec.publications': 'Begutachtete Veröffentlichungen',
            'pub.note': 'Sortiert nach Datum, neueste zuerst (ohne Preprints). Vollständige Zitationsmetriken finden sich bei <a href="https://scholar.google.com/citations?hl=en&amp;user=D8zDZ7IAAAAJ&amp;view_op=list_works&amp;sortby=pubdate" rel="noreferrer">Google Scholar</a> und <a href="https://orcid.org/0000-0002-3100-1722" rel="noreferrer">ORCID</a>.',
            'pub.journalHeading': 'Beiträge in Zeitschriften und Konferenzbänden (12)',
            'pub.afpHeading': 'Archive of Formal Proofs – begutachtete Formalisierungen (drei)',
            'sec.blog': 'Wissenschaftlicher Blog',
            'blog.summary1': 'Ein Verzeichnis quelloffener Bibliotheken, eigenständiger Pakete und kommerzieller Suiten für die statistische Versuchsplanung (DoE), jeweils mit ihren offiziellen Websites.',
            'blog.summary2': 'Ein Verzeichnis veröffentlichter Studien mit dokumentierten Mängeln in ihrer statistischen Versuchsplanung, jeweils mit Verweis auf die Originalquelle und eine veröffentlichte methodische Kritik oder Korrektur.',
            'blog.summary3': 'Ein Verzeichnis fachweiter Audits, die wiederkehrende Probleme der Versuchsplanung dokumentieren, darunter systematische Anordnungen, Pseudoreplikation, präklinische Konfundierung und Interferenz zwischen Behandlung und Kontrolle.',
            'blog.read': 'Eintrag lesen →',
            'sec.portfolio': 'Portfolio Softwareentwicklung',
            'portfolio.lead': 'Programme, die in Ihrem Browser laufen, mit ihrem Quellcode. Wo sich ein Ergebnis beweisen lässt, können Sie den Beweis auf Ihrem eigenen Computer prüfen.',
            'portfolio.rainproof': 'Ein Planer für Geld und Entscheidungen. Sie zeichnen einen Plan als Baum, ein Markow-Entscheidungsprozess findet die besten Entscheidungen, und eine lative Logik sagt, was der Plan garantiert. Lean 4 beweist die Antworten auf Ihrem eigenen Computer.',
            'portfolio.open': 'Planer öffnen →',
            'portfolio.lean': 'Mit Lean 4 prüfen',
            'sec.experience': 'Forschungs- und akademische Erfahrung',
            'exp.1.role': 'Doktorand',
            'exp.1.org': 'Software Reliability Lab, FEUP – Universität Porto, Portugal',
            'exp.1.date': '2026 bis heute',
            'exp.3.org': 'Universität Tartu, Estland',
            'exp.1.b1': 'Entwicklung formaler und probabilistischer Grundlagen für Softwarezuverlässigkeit, statistische Experimente und quantitative Risikoanalyse.',
            'exp.1.b2': 'Integration von interaktivem Beweisen, statistischer Methodik, probabilistischer Modellierung und empirischer Analyse in wissenschaftliche Softwaresysteme.',
            'exp.2.role': 'Statistischer Berater',
            'exp.2.b1': 'Interdisziplinäre Forschungsteams zu statistischer Modellierung, Versuchsplanung und strukturierter Datenarchitektur beraten.',
            'exp.2.b2': 'Komplexe mathematische und rechnergestützte Probleme in reproduzierbare Datenpipelines und prädiktive Analysen übersetzt.',
            'exp.3.role': 'Junior Research Fellow in Quantenkryptographie',
            'exp.3.b1': 'Forschung im internationalen Projekt <em>Verification of Quantum Cryptography</em> (gefördert vom Air Force Office of Scientific Research und vom EU-Programm Horizont 2020).',
            'exp.3.b2': 'Einsatz interaktiver Beweiser (Isabelle/HOL) für die formale Verifikation von Quantenkommunikationsprotokollen, als Brücke zwischen theoretischer Physik und Softwaretechnik.',
            'exp.4.role': 'Dozent und Tutor',
            'exp.4.b1': 'Kurse in fortgeschrittener Mathematik und Informatik-Anwendungen für Studierende der Ingenieur- und Mathematikwissenschaften gehalten und betreut.',
            'sec.education': 'Ausbildung und Spezialisierung',
            'edu.phd.title': 'Promotion in Informatik (PRODEI)',
            'edu.phd.date': 'September 2026 bis heute',
            'edu.phd.org': 'Fakultät für Ingenieurwissenschaften, Universität Porto (FEUP), Portugal',
            'edu.phd.desc': 'Forschung am Software Reliability Lab zur Softwarezuverlässigkeit unter Unsicherheit, mit Verbindung von statistischem Experimentieren, probabilistischer Modellierung, empirischem Software Engineering, angewandter Kategorientheorie und Engineering formaler Beweise.',
            'edu.phd.meta': '<strong>Lehrveranstaltungen (2026/27):</strong> Methodologies for Scientific Research (PRODEI032), Research Planning (PRODEI036), Social Simulation and Complex Analysis Systems (PRODEI041).',
            'edu.msc1.title': 'MSc Statistik',
            'edu.msc1.desc': 'Spezialisiert auf fortgeschrittene prädiktive Modellierung, computergestützte Datenanalyse, Versuchsplanung und statistische Inferenz.',
            'edu.msc2.title': 'MSc Mathematik (Schwerpunkt Informatik)',
            'edu.msc3.title': 'MSc Mathematik',
            'edu.training': 'Spezialisierte Weiterbildung und Stipendien (2018–21)',
            'edu.t1': '<strong>Advanced Data Science Specialization</strong>, IBM (2021) – Machine-Learning-Pipelines für Unternehmen und Infrastruktur für Big Data.',
            'edu.t2': '<strong>Quantum Information Training (Winter School)</strong>, Hebräische Universität Jerusalem (2019) – mathematische Grundlagen des Quantencomputings.',
            'edu.t3': '<strong>Research Fellowship in Computational Mathematics</strong>, LaBRI, Université de Bordeaux, Frankreich (2018) – algorithmische Mathematik und Anwendungen im Ingenieurwesen.',
            'sec.skills': 'Technische Fähigkeiten, Sprachen und Auszeichnungen',
            'sk.1.t': 'Statistik, kausale Inferenz und maschinelles Lernen',
            'sk.1.p': 'Statistische Versuchsplanung, kausale Inferenz, prädiktive Modellierung, probabilistische Programmierung, quantitative Risikoanalyse und Verarbeitung großer Datenmengen.',
            'sk.2.t': 'Formale Methoden und symbolisches Rechnen',
            'sk.2.p': 'Interaktives Beweisen (Isabelle/HOL, Coq und Lean), SMT-Lösen (Z3), formale Verifikation und symbolische Mathematik.',
            'sk.3.t': 'Programmierung und Softwaretechnik',
            'sk.3.p': 'Python, R, TypeScript, Scala, Haskell, C++ und Mathematica; wissenschaftliche Softwaretechnik und reproduzierbare Datenpipelines.',
            'sk.4.t': 'Mathematische Grundlagen',
            'sk.4.p': 'Computergestützte Statistik, Wahrscheinlichkeitstheorie, angewandte Kategorientheorie, klassische und Quantenkryptographie sowie Zahlentheorie.',
            'skills.languages': 'Sprachen',
            'lang.spanish': 'Spanisch',
            'lang.english': 'Englisch',
            'lang.french': 'Französisch',
            'lang.portuguese': 'Portugiesisch',
            'lang.native': 'Muttersprache',
            'lang.fluent': 'fließend',
            'lang.learning': 'Grundkenntnisse',
            'skills.awards': 'Auszeichnungen, Stipendien und Akkreditierungen',
            'award.1': '<strong>Associate Statistician (A.Stat.)</strong>, Statistical Society of Canada (2026) – berufliche Akkreditierung in Statistik.',
            'award.2': '<strong>Charles-Brindamour Scholarship</strong> – verliehen für datengetriebene, gesellschaftlich wirksame Forschung über die statistischen Auswirkungen des Klimawandels auf die öffentliche Gesundheit.',
            'award.3': '<strong>ERASMUS+-Stipendium</strong> – kompetitive europäische akademische Mobilität und kollaborative Forschungsförderung.',
            'award.4': '<strong>AARMS–CMS Student Poster Award</strong> – Anerkennung für Forschung zu den formalen mathematischen Grundlagen wissenschaftlicher Publikationen.',
            'sec.games': 'Spiele',
            'games.lead': 'Interaktive mathematische Spiele, die vollständig im Browser laufen, mit Tastatur- und Touchbedienung und, wo sinnvoll, computergesteuerten Gegnern.',
            'games.aria': 'Verfügbare Spiele',
            'games.sperner': 'ein Kombinatorikspiel für zwei Personen über Triangulierungen, Farben und unvermeidbare Regenbogendreiecke, beruhend auf dem Spernerschen Lemma.',
            'sec.contact': 'Kontakt und Verifikation',
            'contact.intro': 'Öffentliche E-Mail-Adresse für akademische Anfragen und Zusammenarbeit:',
            'contact.protocolAria': 'Sicherheitsprotokoll',
            'contact.protocolIntro': '<strong>Sicherheitsprotokoll:</strong> Behandeln Sie jede Kontaktaufnahme von nicht aufgeführten Konten als <strong>nicht verifiziert</strong>:',
            'contact.1': 'Klicken Sie nicht auf Links und laden Sie keine Anhänge von nicht verifizierten Konten herunter.',
            'contact.2': 'Teilen Sie niemals Passwörter oder persönliche Informationen mit.',
            'contact.3': 'Prüfen Sie die Identität anhand der oben aufgeführten offiziellen Konten.',
            'contact.4': 'Falls Sie einen Identitätsmissbrauch vermuten, informieren Sie mich bitte über die öffentliche E-Mail-Adresse auf dieser Website.',
            'footer.hosted': 'Gehostet bei',
            'footer.terms': 'Nutzungsbedingungen',
            'footer.top': 'Nach oben ↑',
            'page.notice': 'Dieser Eintrag ist nur auf Englisch verfügbar. Navigation und allgemeine Informationen der Website sind übersetzt.',
            'page.breadcrumb': 'Brotkrümelnavigation',
            'page.blogNav': 'Blog-Navigation',
            'page.navBlog': 'Blog',
            'page.navAbout': 'Über mich',
            'page.navResearch': 'Forschung',
            'page.navPublications': 'Veröffentlichungen',
            'page.navContact': 'Kontakt',
            'page.navGame': 'Sperners Fluch',
            'page.studyNav': 'Studien-Navigation',
            'page.gameNav': 'Spielnavigation',
            'page.gameNotice': 'Dieses Spiel und seine Anleitung sind nur auf Englisch verfügbar. Navigation und allgemeine Informationen der Website sind übersetzt.',
            'nav.settings': 'Website-Einstellungen',
        },
        'he-IL': {
            'blog.title1': 'תוכנה לתכנון ניסויים: התאמת כלים לבעיות ניסוי',
            'blog.title2': 'תכנוני ניסויים שגויים שפורסמו: מקרי מבחן מלמדים',
            'blog.title3': 'ביקורות מתודולוגיות כלל-תחומיות וביקורות על סוגי תכנון',
            'games.name': 'קללת שפרנר',
            'meta.title': 'José Manuel Rodríguez Caballero | סטטיסטיקה · אימות',
            'meta.description': 'מועמד לדוקטורט באוניברסיטת פורטו וסטטיסטיקאי חבר (A.Stat.‎). מחקר בסטטיסטיקה חישובית ובאימות פורמלי.',
            'skip': 'דילוג לתוכן הראשי',
            'nav.primary': 'ניווט ראשי',
            'theme.label': 'ערכת נושא',
            'theme.light': 'בהיר',
            'theme.dark': 'כהה',
            'theme.system': 'מערכת',
            'lang.label': 'שפה',
            'speed.paused': 'מושהה',
            'speed.slow': 'איטי',
            'speed.medium': 'בינוני',
            'speed.fast': 'מהיר',
            'speed.extreme': 'מהיר מאוד',
            'speed.reduced': 'מושהה (תנועה מופחתת)',
            'anim.label': 'מהירות האנימציה ברקע',
            'hero.portraitAlt': 'תמונה של José Manuel Rodríguez Caballero',
            'hero.role': 'מועמד לדוקטורט בהנדסת מידע (FEUP, אוניברסיטת פורטו) <span aria-hidden="true">·</span> סטטיסטיקאי חבר (A.Stat.‎)',
            'hero.affiliation': '<a href="https://sr-lab.github.io/author/Jose-Caballero/" rel="noreferrer">Software Reliability Lab</a>, DEI – הפקולטה להנדסה, אוניברסיטת פורטו (FEUP)',
            'sec.research': 'פרופיל מחקרי',
            'badges.aria': 'הסמכות ותארים',
            'badge.stats': 'MSc בסטטיסטיקה',
            'badge.mathcs': 'MSc במתמטיקה (התמחות במדעי המחשב)',
            'badge.math': 'MSc במתמטיקה',
            'research.lead': 'חוקר דוקטורט בהנדסת מידע בפקולטה להנדסה של אוניברסיטת פורטו (PRODEI–FEUP) וסטטיסטיקאי חבר מוסמך (<strong>A.Stat.‎</strong>, האגודה הסטטיסטית של קנדה, 2026), בעל שלושה תארים שניים: בסטטיסטיקה, במתמטיקה (התמחות במדעי המחשב) ובמתמטיקה.',
            'research.body1': 'מחקרי נמצא בצומת שבין <strong>סטטיסטיקה חישובית</strong>, <strong>תכנון סטטיסטי של ניסויים</strong>, <strong>אימות פורמלי</strong> ו<strong>למידת מכונה</strong>. אני חוקר כיצד מבנה מתמטי – בהישענות על תורת ההסתברות, היסק סיבתי, הוכחת משפטים אינטראקטיבית ותורת הקטגוריות היישומית – יכול לחזק את האמינות, השקיפות והשחזוריות של ניתוחים מונחי נתונים ושל תוכנה מדעית.',
            'research.body2': 'העבודות שפורסמו שלי משתרעות על ניתוח פונקציונלי מפורמל לקריפטוגרפיה קוונטית ב-Isabelle/HOL, על תורת המספרים הקומבינטורית והאנליטית, על מידול חזוי ועל ייעוץ סטטיסטי בין-תחומי. בעבודה התיאורטית והיישומית כאחת, אני מחויב לכלים מדעיים בקוד פתוח, לקפדנות אמפירית ולמחקר מבוסס מתמטית בעל השפעה מתמשכת באמינות תוכנה, בבריאות הציבור ובחוסן האקלימי.',
            'metrics.aria': 'סיכום מחקרי',
            'metric.papers': 'מאמרים שנבדקו על ידי עמיתים',
            'metric.afpEntries': '3 ערכים',
            'metric.masters': 'תארים שניים',
            'metric.mastersValue': '3 MSc',
            'metric.accreditation': 'הסמכה',
            'sec.profiles': 'חשבונות רשמיים והפניות מקוונות',
            'cat.identifiers': 'מזהים מחקריים ומאגרי מידע',
            'cat.affiliations': 'שיוך אקדמי וארכיונים רשמיים',
            'cat.code': 'קוד וקריפטוגרפיה',
            'cat.social': 'חשבונות חברתיים',
            'link.sscDirectory': 'מדריך SSC (A.Stat.‎)',
            'sec.publications': 'פרסומים שנבדקו על ידי עמיתים',
            'pub.note': 'מסודרים בסדר כרונולוגי הפוך (לא כולל טיוטות מוקדמות). מדדי ציטוט מלאים זמינים ב-<a href="https://scholar.google.com/citations?hl=en&amp;user=D8zDZ7IAAAAJ&amp;view_op=list_works&amp;sortby=pubdate" rel="noreferrer">Google Scholar</a> וב-<a href="https://orcid.org/0000-0002-3100-1722" rel="noreferrer">ORCID</a>.',
            'pub.journalHeading': 'מאמרים בכתבי עת ובכנסים (12)',
            'pub.afpHeading': 'Archive of Formal Proofs – formalizations שנבדקו על ידי עמיתים (שלושה)',
            'sec.blog': 'בלוג מדעי',
            'blog.summary1': 'ספרייה של ספריות קוד פתוח, חבילות עצמאיות ומערכות מסחריות לתכנון סטטיסטי של ניסויים (DoE), יחד עם האתרים הרשמיים שלהן.',
            'blog.summary2': 'ספרייה של מחקרים שפורסמו ובהם ליקויים מתועדים בתכנון הסטטיסטי של הניסויים, יחד עם קישורים לכל מקור מקורי ולביקורת מתודולוגית או לתיקון שפורסמו.',
            'blog.summary3': 'ספרייה של ביקורות כלל-תחומיות המתעדות בעיות חוזרות בתכנון ניסויים, ובהן פריסות שיטתיות, פסאודו-רפליקציה, ערפול קליני מקדים והפרעות בין טיפול לביקורת.',
            'blog.read': 'לקריאת הערך ←',
            'sec.portfolio': 'תיק פיתוח תוכנה',
            'portfolio.lead': 'תוכניות הפועלות בדפדפן, יחד עם קוד המקור שלהן. במקום שבו אפשר להוכיח תוצאה, ניתן לבדוק את ההוכחה במחשב האישי.',
            'portfolio.rainproof': 'מתכנן לכסף ולהחלטות. מציירים תוכנית כעץ, תהליך החלטה מרקובי מוצא את הבחירות הטובות ביותר, ולוגיקה לאטיבית קובעת מה התוכנית מבטיחה. Lean 4 מוכיח את התשובות במחשב האישי.',
            'portfolio.open': 'לפתיחת המתכנן ←',
            'portfolio.lean': 'בדיקה באמצעות Lean 4',
            'sec.experience': 'ניסיון מחקרי ואקדמי',
            'exp.1.role': 'חוקר דוקטורט',
            'exp.1.org': 'Software Reliability Lab, FEUP – אוניברסיטת פורטו, פורטוגל',
            'exp.1.date': '2026 – הווה',
            'exp.3.org': 'אוניברסיטת טרטו, אסטוניה',
            'exp.1.b1': 'פיתוח יסודות פורמליים והסתברותיים לאמינות תוכנה, לניסויים סטטיסטיים ולניתוח סיכונים כמותי.',
            'exp.1.b2': 'שילוב של הוכחת משפטים אינטראקטיבית, מתודולוגיה סטטיסטית, מידול הסתברותי וניתוח אמפירי במערכות תוכנה מדעיות.',
            'exp.2.role': 'יועץ סטטיסטי',
            'exp.2.b1': 'ייעצתי לצוותי מחקר בין-תחומיים בנושאי מידול סטטיסטי, תכנון ניסויים וארכיטקטורת נתונים מובנית.',
            'exp.2.b2': 'תרגמתי בעיות מתמטיות וחישוביות מורכבות לצינורות נתונים הניתנים לשחזור ולניתוחים חזויים.',
            'exp.3.role': 'עמית מחקר זוטר בקריפטוגרפיה קוונטית',
            'exp.3.b1': 'ביצעתי מחקר במסגרת הפרויקט הבינלאומי <em>Verification of Quantum Cryptography</em> (במימון Air Force Office of Scientific Research ותוכנית Horizon 2020 של האיחוד האירופי).',
            'exp.3.b2': 'השתמשתי במוכיחי משפטים אינטראקטיביים (Isabelle/HOL) לאימות פורמלי של פרוטוקולי תקשורת קוונטית, תוך גישור בין פיזיקה תיאורטית להנדסת תוכנה.',
            'exp.4.role': 'מרצה ועוזר הוראה',
            'exp.4.b1': 'לימדתי וליוויתי קורסים במתמטיקה מתקדמת וביישומי מדעי המחשב לסטודנטים להנדסה ולמתמטיקה.',
            'sec.education': 'השכלה והכשרה מיוחדת',
            'edu.phd.title': 'דוקטורט בהנדסת מידע (PRODEI)',
            'edu.phd.date': 'ספטמבר 2026 – הווה',
            'edu.phd.org': 'הפקולטה להנדסה, אוניברסיטת פורטו (FEUP), פורטוגל',
            'edu.phd.desc': 'מחקר במעבדת Software Reliability Lab על אמינות תוכנה בתנאי אי-ודאות, תוך שילוב ניסויים סטטיסטיים, מידול הסתברותי, הנדסת תוכנה אמפירית, תורת הקטגוריות היישומית והנדסת הוכחות פורמליות.',
            'edu.phd.meta': '<strong>קורסים (2026/27):</strong> מתודולוגיות למחקר מדעי (PRODEI032), תכנון מחקר (PRODEI036), סימולציה חברתית ומערכות ניתוח מורכבות (PRODEI041).',
            'edu.msc1.title': 'MSc בסטטיסטיקה',
            'edu.msc1.desc': 'התמחות במידול חזוי מתקדם, בניתוח נתונים חישובי, בתכנון ניסויים ובהיסק סטטיסטי.',
            'edu.msc2.title': 'MSc במתמטיקה (התמחות במדעי המחשב)',
            'edu.msc3.title': 'MSc במתמטיקה',
            'edu.training': 'הכשרות מיוחדות ומלגות (2018–21)',
            'edu.t1': '<strong>התמחות מתקדמת במדע הנתונים</strong>, IBM (2021) – צינורות למידת מכונה ארגוניים ותשתיות ביג דאטה.',
            'edu.t2': '<strong>הכשרה במידע קוונטי (בית ספר חורף)</strong>, האוניברסיטה העברית בירושלים (2019) – יסודות מתמטיים של מחשוב קוונטי.',
            'edu.t3': '<strong>מלגת מחקר במתמטיקה חישובית</strong>, LaBRI, אוניברסיטת בורדו, צרפת (2018) – מתמטיקה אלגוריתמית ויישומים בהנדסת מחשבים.',
            'sec.skills': 'כישורים טכניים, שפות והוקרה',
            'sk.1.t': 'סטטיסטיקה, היסק סיבתי ולמידת מכונה',
            'sk.1.p': 'תכנון סטטיסטי של ניסויים, היסק סיבתי, מידול חזוי, תכנות הסתברותי, ניתוח סיכונים כמותי ועיבוד נתונים בקנה מידה גדול.',
            'sk.2.t': 'שיטות פורמליות וחישוב סימבולי',
            'sk.2.p': 'הוכחת משפטים אינטראקטיבית (Isabelle/HOL, Coq ו-Lean), פתרון SMT (Z3), אימות פורמלי ומתמטיקה סימבולית.',
            'sk.3.t': 'תכנות והנדסת תוכנה',
            'sk.3.p': 'Python, R, TypeScript, Scala, Haskell, C++ ו-Mathematica; הנדסת תוכנה מדעית וצינורות נתונים הניתנים לשחזור.',
            'sk.4.t': 'יסודות מתמטיים',
            'sk.4.p': 'סטטיסטיקה חישובית, תורת ההסתברות, תורת הקטגוריות היישומית, קריפטוגרפיה קלאסית וקוונטית ותורת המספרים.',
            'skills.languages': 'שפות',
            'lang.spanish': 'ספרדית',
            'lang.english': 'אנגלית',
            'lang.french': 'צרפתית',
            'lang.portuguese': 'פורטוגזית',
            'lang.native': 'שפת אם',
            'lang.fluent': 'שליטה מלאה',
            'lang.learning': 'בלמידה',
            'skills.awards': 'פרסים, מלגות והסמכות',
            'award.1': '<strong>סטטיסטיקאי חבר (A.Stat.‎)</strong>, האגודה הסטטיסטית של קנדה (2026) – הסמכה מקצועית בסטטיסטיקה.',
            'award.2': '<strong>מלגת Charles-Brindamour</strong> – ניתנה למחקר מונחה נתונים ובעל השפעה חברתית על ההשלכות הסטטיסטיות של שינוי האקלים על בריאות הציבור.',
            'award.3': '<strong>מלגת ERASMUS+</strong> – מלגה תחרותית לניידות אקדמית אירופית ולמענק מחקר משותף.',
            'award.4': '<strong>פרס הפוסטר לסטודנטים של AARMS–CMS</strong> – הוקרה על מחקר בנושא היסודות המתמטיים הפורמליים של פרסומים מדעיים.',
            'sec.games': 'משחקים',
            'games.lead': 'משחקים מתמטיים אינטראקטיביים הנשחקים כולם בדפדפן, עם תמיכה במקלדת ובמסך מגע, ועם יריב ממוחשב במקומות שבהם יש לכך היגיון.',
            'games.aria': 'משחקים זמינים',
            'games.sperner': 'משחק קומבינטורי לשני שחקנים של טריאנגולציות, צבעים ומשולשי קשת בלתי נמנעים, המבוסס על הלמה של שפרנר.',
            'sec.contact': 'יצירת קשר ואימות',
            'contact.intro': 'דוא״ל ציבורי לפניות אקדמיות ולשיתופי פעולה:',
            'contact.protocolAria': 'פרוטוקול אבטחה',
            'contact.protocolIntro': '<strong>פרוטוקול אבטחה:</strong> יש להתייחס לכל פנייה מחשבון שאינו רשום כאל פנייה <strong>שלא אומתה</strong>:',
            'contact.1': 'אין ללחוץ על קישורים ואין להוריד קבצים מצורפים מחשבונות שלא אומתו.',
            'contact.2': 'אין לשתף סיסמאות או מידע אישי לעולם.',
            'contact.3': 'יש לאמת את הזהות באמצעות החשבונות הרשמיים המפורטים לעיל.',
            'contact.4': 'אם יש חשד להתחזות, נא להודיע לי באמצעות הדוא״ל הציבורי באתר זה.',
            'footer.hosted': 'מאוחסן ב-',
            'footer.terms': 'תנאי שימוש',
            'footer.top': 'חזרה לראש העמוד ↑',
            'page.notice': 'ערך זה זמין רק באנגלית. הניווט של האתר והמידע הכללי תורגמו.',
            'page.breadcrumb': 'נתיב ניווט',
            'page.blogNav': 'ניווט בבלוג',
            'page.navBlog': 'בלוג',
            'page.navAbout': 'אודות',
            'page.navResearch': 'מחקר',
            'page.navPublications': 'פרסומים',
            'page.navContact': 'יצירת קשר',
            'page.navGame': 'קללת שפרנר',
            'page.studyNav': 'ניווט במקרה הבוחן',
            'page.gameNav': 'ניווט במשחק',
            'page.gameNotice': 'משחק זה והוראותיו זמינים רק באנגלית. הניווט של האתר והמידע הכללי תורגמו.',
            'nav.settings': 'הגדרות האתר',
        },
        'ar': {
            'blog.title1': 'برمجيات تصميم التجارب: مطابقة الأدوات لمشكلات التجريب',
            'blog.title2': 'تصاميم تجارب معيبة منشورة: دراسات حالة تعليمية',
            'blog.title3': 'تدقيقات منهجية على مستوى المجال ونقد فئات التصميم',
            'games.name': 'لعنة سبيرنر',
            'meta.title': 'José Manuel Rodríguez Caballero | الإحصاء · التحقق الصوري',
            'meta.description': 'مرشّح لدرجة الدكتوراه في جامعة بورتو وإحصائي مشارك (A.Stat.‎). بحث في الإحصاء الحسابي والتحقق الصوري.',
            'skip': 'الانتقال إلى المحتوى الرئيسي',
            'nav.primary': 'التنقل الرئيسي',
            'theme.label': 'المظهر',
            'theme.light': 'فاتح',
            'theme.dark': 'داكن',
            'theme.system': 'النظام',
            'lang.label': 'اللغة',
            'speed.paused': 'متوقف',
            'speed.slow': 'بطيء',
            'speed.medium': 'متوسط',
            'speed.fast': 'سريع',
            'speed.extreme': 'سريع جدًا',
            'speed.reduced': 'متوقف (حركة مخفّضة)',
            'anim.label': 'سرعة الرسوم المتحركة في الخلفية',
            'hero.portraitAlt': 'صورة لـ José Manuel Rodríguez Caballero',
            'hero.role': 'طالب دكتوراه في هندسة المعلوماتية (FEUP، جامعة بورتو) <span aria-hidden="true">·</span> إحصائي مشارك (A.Stat.‎)',
            'hero.affiliation': '<a href="https://sr-lab.github.io/author/Jose-Caballero/" rel="noreferrer">مختبر موثوقية البرمجيات</a>، DEI – كلية الهندسة، جامعة بورتو (FEUP)',
            'sec.research': 'الملف البحثي',
            'badges.aria': 'المؤهلات والشهادات',
            'badge.stats': 'ماجستير في الإحصاء',
            'badge.mathcs': 'ماجستير في الرياضيات (تخصص علوم الحاسوب)',
            'badge.math': 'ماجستير في الرياضيات',
            'research.lead': 'باحث دكتوراه في هندسة المعلوماتية بكلية الهندسة في جامعة بورتو (PRODEI–FEUP)، وإحصائي مشارك معتمد (<strong>A.Stat.‎</strong>، الجمعية الإحصائية الكندية، 2026)، وأحمل ثلاث شهادات ماجستير: في الإحصاء، وفي الرياضيات (تخصص علوم الحاسوب)، وفي الرياضيات.',
            'research.body1': 'يقع بحثي عند تقاطع <strong>الإحصاء الحسابي</strong> و<strong>تصميم التجارب الإحصائي</strong> و<strong>التحقق الصوري</strong> و<strong>تعلم الآلة</strong>. أدرس كيف يمكن للبنية الرياضية، مستندةً إلى نظرية الاحتمالات والاستدلال السببي والبرهنة التفاعلية ونظرية الفئات التطبيقية، أن تعزّز موثوقية التحليلات المدفوعة بالبيانات وشفافيتها وقابلية تكرارها، وكذلك موثوقية البرمجيات العلمية.',
            'research.body2': 'تشمل أعمالي المنشورة تحليلًا دالّيًا مصوغًا صوريًا لأجل التشفير الكمومي في Isabelle/HOL، ونظرية الأعداد التوافقية والتحليلية، والنمذجة التنبؤية، والاستشارات الإحصائية البينية. وفي العمل النظري والتطبيقي على حد سواء، أحرص على أدوات علمية مفتوحة المصدر، والدقة التجريبية، والبحث القائم على أسس رياضية ذي أثر دائم في موثوقية البرمجيات والصحة العامة والقدرة على الصمود أمام تغير المناخ.',
            'metrics.aria': 'ملخص البحث',
            'metric.papers': 'منشورات محكّمة',
            'metric.afpEntries': '3 مدخلات',
            'metric.masters': 'شهادات الماجستير',
            'metric.mastersValue': '3 ماجستير',
            'metric.accreditation': 'الاعتماد المهني',
            'sec.profiles': 'حسابات رسمية ومراجع إلكترونية',
            'cat.identifiers': 'معرّفات بحثية وفهارس',
            'cat.affiliations': 'انتماءات أكاديمية وأرشيفات رسمية',
            'cat.code': 'الشيفرة والتشفير',
            'cat.social': 'حسابات التواصل الاجتماعي',
            'link.sscDirectory': 'دليل SSC (A.Stat.‎)',
            'sec.publications': 'المنشورات المحكّمة',
            'pub.note': 'مرتبة ترتيبًا زمنيًا عكسيًا (باستثناء النسخ الأولية). تتوفر المقاييس الكاملة للاستشهادات في <a href="https://scholar.google.com/citations?hl=en&amp;user=D8zDZ7IAAAAJ&amp;view_op=list_works&amp;sortby=pubdate" rel="noreferrer">Google Scholar</a> و<a href="https://orcid.org/0000-0002-3100-1722" rel="noreferrer">ORCID</a>.',
            'pub.journalHeading': 'مقالات المجلات والمؤتمرات (12)',
            'pub.afpHeading': 'أرشيف البراهين الرسمية – صياغات صورية محكّمة (ثلاث)',
            'sec.blog': 'المدونة العلمية',
            'blog.summary1': 'دليل لمكتبات المصادر المفتوحة والحزم المستقلة والمجموعات التجارية في تصميم التجارب الإحصائي (DoE)، مقترنًا بمواقعها الرسمية.',
            'blog.summary2': 'دليل لدراسات منشورة فيها عيوب موثقة في تصميمها التجريبي الإحصائي، مقترنًا بروابط إلى كل مصدر أصلي وإلى نقد منهجي منشور أو تصحيح له.',
            'blog.summary3': 'دليل لتدقيقات على مستوى المجال توثّق مشكلات متكررة في التصميم التجريبي، ومنها التخطيطات المنهجية، والتكرار الزائف، والإرباك السريري في المراحل الأولية، والتداخل بين المعالجة والضابطة.',
            'blog.read': 'اقرأ المدخل ←',
            'sec.portfolio': 'محفظة تطوير البرمجيات',
            'portfolio.lead': 'برامج تعمل في متصفحك، مع شيفرتها المصدرية. وحيثما يمكن إثبات نتيجة، يمكنك التحقق من البرهان على حاسوبك.',
            'portfolio.rainproof': 'مخطّط للمال والقرارات. ترسم الخطة شجرةً، فتجد عملية قرار ماركوف أفضل الخيارات، ويبيّن المنطق اللاتيفي ما تضمنه الخطة. يُثبت Lean 4 الأجوبة على حاسوبك.',
            'portfolio.open': 'افتح المخطِّط ←',
            'portfolio.lean': 'تحقّق منه باستخدام Lean 4',
            'sec.experience': 'الخبرة البحثية والأكاديمية',
            'exp.1.role': 'باحث دكتوراه',
            'exp.1.org': 'مختبر موثوقية البرمجيات، FEUP – جامعة بورتو، البرتغال',
            'exp.1.date': 'من 2026 حتى الآن',
            'exp.3.org': 'جامعة تارتو، إستونيا',
            'exp.1.b1': 'تطوير الأسس الصورية والاحتمالية لموثوقية البرمجيات والتجريب الإحصائي وتحليل المخاطر الكمي.',
            'exp.1.b2': 'دمج البرهنة التفاعلية والمنهجية الإحصائية والنمذجة الاحتمالية والتحليل التجريبي في أنظمة البرمجيات العلمية.',
            'exp.2.role': 'مستشار إحصائي',
            'exp.2.b1': 'قدّمت المشورة لفرق بحثية بينية في النمذجة الإحصائية وتصميم التجارب وبنية البيانات المنظّمة.',
            'exp.2.b2': 'حوّلت مسائل رياضية وحاسوبية معقدة إلى خطوط بيانات قابلة للتكرار وتحليلات تنبؤية.',
            'exp.3.role': 'زميل بحث مبتدئ في التشفير الكمومي',
            'exp.3.b1': 'أجريت أبحاثًا ضمن المشروع الدولي <em>التحقق من التشفير الكمومي</em> (الممول من مكتب البحوث العلمية التابع للقوات الجوية الأمريكية ومن برنامج Horizon 2020 للاتحاد الأوروبي).',
            'exp.3.b2': 'استخدمت مُبرهِنات تفاعلية (Isabelle/HOL) في التحقق الصوري من بروتوكولات الاتصال الكمومي، رابطًا بين الفيزياء النظرية وهندسة البرمجيات.',
            'exp.4.role': 'محاضر ومساعد تدريس',
            'exp.4.b1': 'درّست وساعدت في مقررات في الرياضيات المتقدمة وتطبيقات علوم الحاسوب لطلاب الهندسة والرياضيات.',
            'sec.education': 'التعليم والتدريب المتخصص',
            'edu.phd.title': 'دكتوراه في هندسة المعلوماتية (PRODEI)',
            'edu.phd.date': 'من سبتمبر 2026 حتى الآن',
            'edu.phd.org': 'كلية الهندسة، جامعة بورتو (FEUP)، البرتغال',
            'edu.phd.desc': 'بحث في مختبر موثوقية البرمجيات حول موثوقية البرمجيات في ظل عدم اليقين، يجمع بين التجريب الإحصائي والنمذجة الاحتمالية والهندسة التجريبية للبرمجيات ونظرية الفئات التطبيقية وهندسة البراهين الصورية.',
            'edu.phd.meta': '<strong>المقررات الدراسية (2026/27):</strong> منهجيات البحث العلمي (PRODEI032)، والتخطيط البحثي (PRODEI036)، وأنظمة المحاكاة الاجتماعية وتحليل الأنظمة المعقدة (PRODEI041).',
            'edu.msc1.title': 'ماجستير في الإحصاء',
            'edu.msc1.desc': 'تخصص في النمذجة التنبؤية المتقدمة والتحليل الحسابي للبيانات والتصميم التجريبي والاستدلال الإحصائي.',
            'edu.msc2.title': 'ماجستير في الرياضيات (تخصص علوم الحاسوب)',
            'edu.msc3.title': 'ماجستير في الرياضيات',
            'edu.training': 'تدريب متخصص وزمالات (2018–21)',
            'edu.t1': '<strong>تخصص متقدم في علم البيانات</strong>، IBM (2021) – خطوط تعلم آلي للمؤسسات والبنية التحتية للبيانات الضخمة.',
            'edu.t2': '<strong>تدريب في المعلومات الكمومية (مدرسة شتوية)</strong>، الجامعة العبرية في القدس (2019) – الأسس الرياضية للحوسبة الكمومية.',
            'edu.t3': '<strong>زمالة بحثية في الرياضيات الحاسوبية</strong>، LaBRI، جامعة بوردو، فرنسا (2018) – الرياضيات الخوارزمية وتطبيقات الهندسة الحاسوبية.',
            'sec.skills': 'المهارات التقنية واللغات والتكريمات',
            'sk.1.t': 'الإحصاء والاستدلال السببي وتعلم الآلة',
            'sk.1.p': 'تصميم التجارب الإحصائي، والاستدلال السببي، والنمذجة التنبؤية، والبرمجة الاحتمالية، وتحليل المخاطر الكمي، ومعالجة البيانات واسعة النطاق.',
            'sk.2.t': 'الطرق الصورية والحوسبة الرمزية',
            'sk.2.p': 'البرهنة التفاعلية (Isabelle/HOL وCoq وLean)، وحل مسائل SMT (Z3)، والتحقق الصوري، والرياضيات الرمزية.',
            'sk.3.t': 'البرمجة وهندسة البرمجيات',
            'sk.3.p': 'Python وR وTypeScript وScala وHaskell وC++ وMathematica؛ وهندسة البرمجيات العلمية وخطوط البيانات القابلة للتكرار.',
            'sk.4.t': 'الأسس الرياضية',
            'sk.4.p': 'الإحصاء الحسابي، ونظرية الاحتمالات، ونظرية الفئات التطبيقية، والتشفير الكلاسيكي والكمومي، ونظرية الأعداد.',
            'skills.languages': 'اللغات',
            'lang.spanish': 'الإسبانية',
            'lang.english': 'الإنجليزية',
            'lang.french': 'الفرنسية',
            'lang.portuguese': 'البرتغالية',
            'lang.native': 'لغة أم',
            'lang.fluent': 'طلاقة',
            'lang.learning': 'قيد التعلم',
            'skills.awards': 'الجوائز والزمالات والاعتمادات',
            'award.1': '<strong>إحصائي مشارك (A.Stat.‎)</strong>، الجمعية الإحصائية الكندية (2026) – اعتماد مهني في الإحصاء.',
            'award.2': '<strong>منحة Charles-Brindamour</strong> – مُنحت لبحث قائم على البيانات وذي أثر اجتماعي حول الآثار الإحصائية لتغير المناخ على الصحة العامة.',
            'award.3': '<strong>زمالة ERASMUS+</strong> – منحة تنقّل أكاديمي أوروبي تنافسية ومنحة بحث تعاوني.',
            'award.4': '<strong>جائزة AARMS–CMS لأفضل ملصق طالب</strong> – تقدير لبحث في الأسس الرياضية الصورية للمنشورات العلمية.',
            'sec.games': 'الألعاب',
            'games.lead': 'ألعاب رياضية تفاعلية تُلعب كاملةً في المتصفح، مع دعم لوحة المفاتيح واللمس، وخصوم حاسوبيون حيثما يكون ذلك مناسبًا.',
            'games.aria': 'الألعاب المتاحة',
            'games.sperner': 'لعبة تركيبية لاعبَين عن التثليثات والألوان والمثلثات قوس القزح التي لا مفر منها، مبنية على مبرهنة سبيرنر.',
            'sec.contact': 'التواصل والتحقق',
            'contact.intro': 'البريد الإلكتروني العام للاستفسارات الأكاديمية والتعاون:',
            'contact.protocolAria': 'بروتوكول الأمان',
            'contact.protocolIntro': '<strong>بروتوكول الأمان:</strong> اعتبر أي تواصل من حسابات غير مدرجة <strong>غير موثّق</strong>:',
            'contact.1': 'لا تنقر على الروابط ولا تنزّل المرفقات من حسابات غير موثّقة.',
            'contact.2': 'لا تشارك كلمات المرور أو المعلومات الشخصية أبدًا.',
            'contact.3': 'تحقّق من الهوية باستخدام الحسابات الرسمية المدرجة أعلاه.',
            'contact.4': 'إذا اشتبهت في انتحال الهوية، فيرجى إخطاري عبر البريد الإلكتروني العام في هذا الموقع.',
            'footer.hosted': 'مستضاف على',
            'footer.terms': 'الشروط والأحكام',
            'footer.top': 'العودة إلى الأعلى ↑',
            'page.notice': 'هذا المدخل متاح باللغة الإنجليزية فقط. وقد تُرجم التنقل في الموقع والمعلومات العامة.',
            'page.breadcrumb': 'مسار التنقل',
            'page.blogNav': 'التنقل في المدونة',
            'page.navBlog': 'المدونة',
            'page.navAbout': 'نبذة',
            'page.navResearch': 'البحث',
            'page.navPublications': 'المنشورات',
            'page.navContact': 'التواصل',
            'page.navGame': 'لعنة سبيرنر',
            'page.studyNav': 'التنقل في الدراسة',
            'page.gameNav': 'التنقل في اللعبة',
            'page.gameNotice': 'هذه اللعبة وتعليماتها متاحة باللغة الإنجليزية فقط. وقد تُرجم التنقل في الموقع والمعلومات العامة.',
            'nav.settings': 'إعدادات الموقع',
        },
        'zh-CN': {
            'blog.title1': '试验设计软件：为实验问题选配工具',
            'blog.title2': '已发表的错误试验设计：具有启发性的案例研究',
            'blog.title3': '领域范围的方法学审查与设计类别批判',
            'games.name': '斯佩纳的诅咒',
            'meta.title': 'José Manuel Rodríguez Caballero | 统计 · 验证',
            'meta.description': '波尔图大学博士候选人，认证副统计师（A.Stat.）。研究方向为计算统计与形式化验证。',
            'skip': '跳至主要内容',
            'nav.primary': '主导航',
            'theme.label': '主题',
            'theme.light': '浅色',
            'theme.dark': '深色',
            'theme.system': '跟随系统',
            'lang.label': '语言',
            'speed.paused': '已暂停',
            'speed.slow': '慢',
            'speed.medium': '中',
            'speed.fast': '快',
            'speed.extreme': '极快',
            'speed.reduced': '已暂停（减少动态效果）',
            'anim.label': '背景动画速度',
            'hero.portraitAlt': 'José Manuel Rodríguez Caballero 的肖像',
            'hero.role': '波尔图大学工程学院（FEUP）信息工程博士候选人 <span aria-hidden="true">·</span> 认证副统计师（A.Stat.）',
            'hero.affiliation': '<a href="https://sr-lab.github.io/author/Jose-Caballero/" rel="noreferrer">软件可靠性实验室</a>，DEI – 波尔图大学工程学院（FEUP）',
            'sec.research': '研究概况',
            'badges.aria': '资历与学位',
            'badge.stats': '统计学硕士',
            'badge.mathcs': '数学硕士（计算机科学方向）',
            'badge.math': '数学硕士',
            'research.lead': '波尔图大学工程学院（PRODEI–FEUP）信息工程博士研究人员，并获得认证副统计师资格（<strong>A.Stat.</strong>，加拿大统计学会，2026年），持有统计学、数学（计算机科学方向）及数学三个硕士学位。',
            'research.body1': '我的研究位于<strong>计算统计</strong>、<strong>统计试验设计</strong>、<strong>形式化验证</strong>与<strong>机器学习</strong>的交叉领域。我研究数学结构如何借助概率论、因果推断、交互式定理证明和应用范畴论，增强数据驱动分析与科学软件的可靠性、透明度和可重复性。',
            'research.body2': '我已发表的工作涵盖：在 Isabelle/HOL 中对量子密码学的泛函分析进行形式化、组合与解析数论、预测建模以及跨学科统计咨询。无论是理论研究还是应用研究，我都致力于开源科学工具、实证严谨性，以及在软件可靠性、公共卫生和气候韧性方面具有持久影响的数学研究。',
            'metrics.aria': '研究概要',
            'metric.papers': '同行评审论文',
            'metric.afpEntries': '3 篇条目',
            'metric.masters': '硕士学位',
            'metric.mastersValue': '3 个硕士',
            'metric.accreditation': '资格认证',
            'sec.profiles': '官方账户与在线资料',
            'cat.identifiers': '研究标识符与索引',
            'cat.affiliations': '学术隶属与正式存档',
            'cat.code': '代码与密码学',
            'cat.social': '社交账户',
            'link.sscDirectory': 'SSC 名录（A.Stat.）',
            'sec.publications': '同行评审出版物',
            'pub.note': '按时间倒序排列（不含预印本）。完整的引用指标可在 <a href="https://scholar.google.com/citations?hl=en&amp;user=D8zDZ7IAAAAJ&amp;view_op=list_works&amp;sortby=pubdate" rel="noreferrer">Google Scholar</a> 与 <a href="https://orcid.org/0000-0002-3100-1722" rel="noreferrer">ORCID</a> 上查看。',
            'pub.journalHeading': '期刊与会议论文（12 篇）',
            'pub.afpHeading': '形式化证明档案（Archive of Formal Proofs）– 经同行评审的形式化成果（三篇）',
            'sec.blog': '科学博客',
            'blog.summary1': '一份试验设计（DoE）统计用开源库、独立软件包与商业套件的目录，并附其官方网站链接。',
            'blog.summary2': '一份已发表研究的目录，记录其统计试验设计中存在的已知缺陷，并附每项原始来源的链接以及已发表的方法学批判或更正。',
            'blog.summary3': '一份领域范围审查的目录，记录反复出现的试验设计问题，包括系统性布局、伪重复、临床前混杂以及处理组与对照组之间的干扰。',
            'blog.read': '阅读条目 →',
            'sec.portfolio': '软件开发作品集',
            'portfolio.lead': '可在浏览器中运行的程序，并附源代码。凡结果可以证明之处，您都可以在自己的电脑上检查证明。',
            'portfolio.rainproof': '一款资金与决策规划工具。您以树形图绘制计划，马尔可夫决策过程找出最佳选择，lative 逻辑说明该计划能保证什么。Lean 4 在您自己的电脑上验证结论。',
            'portfolio.open': '打开规划工具 →',
            'portfolio.lean': '用 Lean 4 检查',
            'sec.experience': '研究与学术经历',
            'exp.1.role': '博士研究人员',
            'exp.1.org': '软件可靠性实验室，波尔图大学工程学院（FEUP），葡萄牙',
            'exp.1.date': '2026年至今',
            'exp.3.org': '爱沙尼亚塔尔图大学',
            'exp.1.b1': '为软件可靠性、统计实验和定量风险分析建立形式化与概率论基础。',
            'exp.1.b2': '将交互式定理证明、统计方法、概率建模与实证分析整合进科学软件系统。',
            'exp.2.role': '统计顾问',
            'exp.2.b1': '为跨学科研究团队提供统计建模、试验设计和结构化数据架构方面的建议。',
            'exp.2.b2': '将复杂的数学与计算问题转化为可重复的数据流程和预测分析。',
            'exp.3.role': '量子密码学初级研究员',
            'exp.3.b1': '参与国际项目 <em>量子密码学验证</em> 的研究（该项目由美国空军科学研究办公室及欧盟“地平线2020”计划资助）。',
            'exp.3.b2': '使用交互式定理证明器（Isabelle/HOL）对量子通信协议进行形式化验证，连接理论物理与软件工程。',
            'exp.4.role': '讲师与助教',
            'exp.4.b1': '为工程与数学专业学生讲授并辅导高等数学及计算机科学应用课程。',
            'sec.education': '教育与专项培训',
            'edu.phd.title': '信息工程博士（PRODEI）',
            'edu.phd.date': '2026年9月至今',
            'edu.phd.org': '波尔图大学工程学院（FEUP），葡萄牙',
            'edu.phd.desc': '在软件可靠性实验室从事研究，主题为不确定性下的软件可靠性，结合统计实验、概率建模、实证软件工程、应用范畴论与形式化证明工程。',
            'edu.phd.meta': '<strong>课程（2026/27学年）：</strong>科学研究方法（PRODEI032）、研究规划（PRODEI036）、社会模拟与复杂分析系统（PRODEI041）。',
            'edu.msc1.title': '统计学硕士',
            'edu.msc1.desc': '专攻高级预测建模、计算数据分析、试验设计与统计推断。',
            'edu.msc2.title': '数学硕士（计算机科学方向）',
            'edu.msc3.title': '数学硕士',
            'edu.training': '专项培训与奖学金（2018–21）',
            'edu.t1': '<strong>高级数据科学专修</strong>，IBM（2021年）——企业级机器学习流程与大数据基础设施。',
            'edu.t2': '<strong>量子信息培训（冬季学校）</strong>，希伯来大学耶路撒冷分校（2019年）——量子计算的数学基础。',
            'edu.t3': '<strong>计算数学研究奖学金</strong>，法国波尔多大学 LaBRI（2018年）——算法数学与计算机工程应用。',
            'sec.skills': '技术技能、语言与荣誉',
            'sk.1.t': '统计学、因果推断与机器学习',
            'sk.1.p': '统计试验设计、因果推断、预测建模、概率编程、定量风险分析及大规模数据处理。',
            'sk.2.t': '形式化方法与符号计算',
            'sk.2.p': '交互式定理证明（Isabelle/HOL、Coq 与 Lean）、SMT 求解（Z3）、形式化验证与符号数学。',
            'sk.3.t': '编程与软件工程',
            'sk.3.p': 'Python、R、TypeScript、Scala、Haskell、C++ 与 Mathematica；科学软件工程与可重复数据流程。',
            'sk.4.t': '数学基础',
            'sk.4.p': '计算统计、概率论、应用范畴论、经典与量子密码学以及数论。',
            'skills.languages': '语言',
            'lang.spanish': '西班牙语',
            'lang.english': '英语',
            'lang.french': '法语',
            'lang.portuguese': '葡萄牙语',
            'lang.native': '母语',
            'lang.fluent': '流利',
            'lang.learning': '学习中',
            'skills.awards': '奖项、奖学金与资格认证',
            'award.1': '<strong>认证副统计师（A.Stat.）</strong>，加拿大统计学会（2026年）——统计学专业资格认证。',
            'award.2': '<strong>Charles-Brindamour 奖学金</strong>——授予关于气候变化对公共健康统计影响的、以数据为基础且具有社会影响力的研究。',
            'award.3': '<strong>ERASMUS+ 奖学金</strong>——具有竞争力的欧洲学术流动与合作研究资助。',
            'award.4': '<strong>AARMS–CMS 学生海报奖</strong>——表彰关于科学出版物形式化数学基础的研究。',
            'sec.games': '游戏',
            'games.lead': '完全在浏览器中运行的互动数学游戏，支持键盘与触屏操作，并在适当之处提供电脑对手。',
            'games.aria': '可玩游戏',
            'games.sperner': '一款双人组合游戏，涉及三角剖分、着色与不可避免的彩虹三角形，基于斯佩纳引理。',
            'sec.contact': '联系与验证',
            'contact.intro': '用于学术咨询与合作的公开电子邮件：',
            'contact.protocolAria': '安全协议',
            'contact.protocolIntro': '<strong>安全协议：</strong>凡来自未列出账户的联系，均应视为<strong>未经验证</strong>：',
            'contact.1': '请勿点击未经验证账户发来的链接，也不要下载其附件。',
            'contact.2': '切勿分享密码或个人信息。',
            'contact.3': '请通过上方列出的官方账户核实身份。',
            'contact.4': '如怀疑有人冒充，请通过本网站上的公开电子邮件告知我。',
            'footer.hosted': '托管于',
            'footer.terms': '条款与条件',
            'footer.top': '返回顶部 ↑',
            'page.notice': '本条目仅提供英文版。网站导航与一般信息已翻译。',
            'page.breadcrumb': '面包屑导航',
            'page.blogNav': '博客导航',
            'page.navBlog': '博客',
            'page.navAbout': '简介',
            'page.navResearch': '研究',
            'page.navPublications': '出版物',
            'page.navContact': '联系',
            'page.navGame': '斯佩纳的诅咒',
            'page.studyNav': '学习导航',
            'page.gameNav': '游戏导航',
            'page.gameNotice': '本游戏及其说明仅提供英文版。网站导航与一般信息已翻译。',
            'nav.settings': '网站设置',
        },
        'ja-JP': {
            'blog.title1': '実験計画法のためのソフトウェア：実験上の問題に適したツールの選び方',
            'blog.title2': '公表された誤った実験計画：示唆に富む事例研究',
            'blog.title3': '分野全体の監査と計画クラスへの批判',
            'games.name': 'スペルナーの呪い',
            'meta.title': 'José Manuel Rodríguez Caballero | 統計学 · 検証',
            'meta.description': 'ポルト大学博士課程在籍、準統計家（Associate Statistician, A.Stat.）。計算統計学と形式検証を研究。',
            'skip': '本文へ移動',
            'nav.primary': '主要ナビゲーション',
            'theme.label': 'テーマ',
            'theme.light': 'ライト',
            'theme.dark': 'ダーク',
            'theme.system': 'システム',
            'lang.label': '言語',
            'speed.paused': '一時停止',
            'speed.slow': '遅い',
            'speed.medium': '普通',
            'speed.fast': '速い',
            'speed.extreme': '非常に速い',
            'speed.reduced': '一時停止（視覚効果の軽減）',
            'anim.label': '背景アニメーションの速度',
            'hero.portraitAlt': 'José Manuel Rodríguez Caballero の肖像',
            'hero.role': 'ポルト大学工学部（FEUP）情報工学博士課程在籍 <span aria-hidden="true">·</span> 準統計家（A.Stat.）',
            'hero.affiliation': '<a href="https://sr-lab.github.io/author/Jose-Caballero/" rel="noreferrer">ソフトウェア信頼性研究室</a>、DEI – ポルト大学工学部（FEUP）',
            'sec.research': '研究プロフィール',
            'badges.aria': '資格と学位',
            'badge.stats': '統計学修士（MSc）',
            'badge.mathcs': '数学修士（MSc、計算機科学専攻）',
            'badge.math': '数学修士（MSc）',
            'research.lead': 'ポルト大学工学部（PRODEI–FEUP）の情報工学博士課程研究員であり、認定準統計家（<strong>A.Stat.</strong>、カナダ統計学会、2026年）です。統計学、数学（計算機科学専攻）、数学の三つの修士号を持っています。',
            'research.body1': '私の研究は、<strong>計算統計学</strong>、<strong>統計的実験計画法</strong>、<strong>形式検証</strong>、<strong>機械学習</strong>の交差点にあります。確率論、因果推論、対話型定理証明、応用圏論を基盤として、数学的構造がデータ駆動型の分析や科学ソフトウェアの信頼性、透明性、再現性をどのように高められるかを研究しています。',
            'research.body2': '私の発表済みの研究は、Isabelle/HOL による量子暗号のための関数解析の形式化、組合せ論的・解析的整数論、予測モデリング、学際的な統計コンサルティングにまたがります。理論研究と応用研究の双方において、オープンソースの科学ツール、経験的な厳密さ、そして数学的に裏付けられた研究に取り組み、ソフトウェア信頼性、公衆衛生、気候変動への強靭性において長期的な影響を与えることを目指しています。',
            'metrics.aria': '研究の概要',
            'metric.papers': '査読付き論文',
            'metric.afpEntries': '3 件の項目',
            'metric.masters': '修士号',
            'metric.mastersValue': '3 MSc',
            'metric.accreditation': '認定',
            'sec.profiles': '公式アカウントとオンライン上の参照先',
            'cat.identifiers': '研究者識別子と索引',
            'cat.affiliations': '所属機関と正式なアーカイブ',
            'cat.code': 'コードと暗号',
            'cat.social': 'SNS アカウント',
            'link.sscDirectory': 'SSC Directory（A.Stat.）',
            'sec.publications': '査読付き論文',
            'pub.note': '新しい順に並べています（プレプリントを除く）。被引用指標の詳細は <a href="https://scholar.google.com/citations?hl=en&amp;user=D8zDZ7IAAAAJ&amp;view_op=list_works&amp;sortby=pubdate" rel="noreferrer">Google Scholar</a> と <a href="https://orcid.org/0000-0002-3100-1722" rel="noreferrer">ORCID</a> でご覧いただけます。',
            'pub.journalHeading': '学術誌および会議の論文（12 件）',
            'pub.afpHeading': 'Archive of Formal Proofs – 査読付きの形式化（3 件）',
            'sec.blog': '学術ブログ',
            'blog.summary1': '統計的実験計画法（DoE）のためのオープンソースのライブラリ、単独のパッケージ、商用スイートのディレクトリです。それぞれ公式サイトへのリンクを付けています。',
            'blog.summary2': '統計的な実験計画に文書化された欠陥がある、公表済みの研究のディレクトリです。各原典へのリンクと、公表された方法論的批判または訂正へのリンクを付けています。',
            'blog.summary3': '繰り返し生じる実験計画上の問題を記録した、分野全体の監査のディレクトリです。系統的な配置、擬似反復、前臨床での交絡、処置群と対照群の干渉を含みます。',
            'blog.read': '項目を読む →',
            'sec.portfolio': 'ソフトウェア開発のポートフォリオ',
            'portfolio.lead': 'ブラウザ内で動作するプログラムと、そのソースコードです。結果を証明できる場合は、ご自身のコンピュータで証明を確認できます。',
            'portfolio.rainproof': 'お金と意思決定のためのプランナーです。計画を木構造として描くと、マルコフ決定過程が最善の選択を見つけ、lative 論理が計画の保証内容を示します。Lean 4 が答えの証明を、ご自身のコンピュータ上で行います。',
            'portfolio.open': 'プランナーを開く →',
            'portfolio.lean': 'Lean 4 で確認する',
            'sec.experience': '研究および学術の経歴',
            'exp.1.role': '博士課程研究員',
            'exp.1.org': 'ソフトウェア信頼性研究室、FEUP – ポルト大学、ポルトガル',
            'exp.1.date': '2026年 〜 現在',
            'exp.3.org': 'タルトゥ大学、エストニア',
            'exp.1.b1': 'ソフトウェア信頼性、統計的実験、定量的リスク分析のための形式的・確率的な基礎を開発しています。',
            'exp.1.b2': '対話型定理証明、統計的方法論、確率モデリング、経験的分析を、科学ソフトウェアのシステムに統合しています。',
            'exp.2.role': '統計コンサルタント',
            'exp.2.b1': '学際的な研究チームに対し、統計モデリング、実験計画、構造化データの設計について助言しました。',
            'exp.2.b2': '複雑な数学的・計算的問題を、再現可能なデータパイプラインと予測分析へと変換しました。',
            'exp.3.role': '量子暗号の若手研究員',
            'exp.3.b1': '国際プロジェクト <em>Verification of Quantum Cryptography</em>（米空軍科学研究局および EU の Horizon 2020 プログラムが出資）で研究を行いました。',
            'exp.3.b2': '量子通信プロトコルの形式検証に対話型定理証明支援系（Isabelle/HOL）を用い、理論物理学とソフトウェア工学をつなぎました。',
            'exp.4.role': '講師兼ティーチング・アシスタント',
            'exp.4.b1': '工学系および数学系の学生を対象に、高度な数学と計算機科学の応用に関する授業を担当し、支援しました。',
            'sec.education': '学歴と専門研修',
            'edu.phd.title': '情報工学博士（PRODEI）',
            'edu.phd.date': '2026年9月 〜 現在',
            'edu.phd.org': 'ポルト大学工学部（FEUP）、ポルトガル',
            'edu.phd.desc': 'ソフトウェア信頼性研究室で、不確実性の下でのソフトウェア信頼性を研究しています。統計的実験、確率モデリング、経験的ソフトウェア工学、応用圏論、形式的証明工学を組み合わせています。',
            'edu.phd.meta': '<strong>履修科目（2026/27）：</strong> 科学研究の方法論（PRODEI032）、研究計画（PRODEI036）、社会シミュレーションと複雑解析システム（PRODEI041）。',
            'edu.msc1.title': '統計学修士（MSc）',
            'edu.msc1.desc': '高度な予測モデリング、計算によるデータ分析、実験計画、統計的推測を専門としました。',
            'edu.msc2.title': '数学修士（MSc、計算機科学専攻）',
            'edu.msc3.title': '数学修士（MSc）',
            'edu.training': '専門研修とフェローシップ（2018–21）',
            'edu.t1': '<strong>Advanced Data Science Specialization</strong>、IBM（2021年）– 企業向け機械学習パイプラインとビッグデータ基盤。',
            'edu.t2': '<strong>Quantum Information Training (Winter School)</strong>、エルサレム・ヘブライ大学（2019年）– 量子計算の数学的基礎。',
            'edu.t3': '<strong>計算数学の研究フェローシップ</strong>、LaBRI、ボルドー大学（フランス、2018年）– アルゴリズム的数学と計算機工学への応用。',
            'sec.skills': '技術的スキル、言語、受賞歴',
            'sk.1.t': '統計学、因果推論、機械学習',
            'sk.1.p': '統計的実験計画、因果推論、予測モデリング、確率的プログラミング、定量的リスク分析、大規模データ処理。',
            'sk.2.t': '形式手法と記号計算',
            'sk.2.p': '対話型定理証明（Isabelle/HOL、Coq、Lean）、SMT ソルバ（Z3）、形式検証、記号数学。',
            'sk.3.t': 'プログラミングとソフトウェア工学',
            'sk.3.p': 'Python、R、TypeScript、Scala、Haskell、C++、Mathematica。科学ソフトウェア工学と再現可能なデータパイプライン。',
            'sk.4.t': '数学的基礎',
            'sk.4.p': '計算統計学、確率論、応用圏論、古典および量子暗号、整数論。',
            'skills.languages': '言語',
            'lang.spanish': 'スペイン語',
            'lang.english': '英語',
            'lang.french': 'フランス語',
            'lang.portuguese': 'ポルトガル語',
            'lang.native': '母語',
            'lang.fluent': '流暢',
            'lang.learning': '学習中',
            'skills.awards': '受賞、フェローシップ、認定',
            'award.1': '<strong>準統計家（Associate Statistician, A.Stat.）</strong>、カナダ統計学会（2026年）– 統計学の専門認定。',
            'award.2': '<strong>Charles-Brindamour 奨学金</strong> – 気候変動が公衆衛生に与える統計的影響に関する、データ駆動型で社会的インパクトの大きい研究に授与されました。',
            'award.3': '<strong>ERASMUS+ フェローシップ</strong> – 欧州の競争的な学術交流および共同研究の助成金。',
            'award.4': '<strong>AARMS–CMS 学生ポスター賞</strong> – 科学論文の形式的な数学的基礎に関する研究への評価。',
            'sec.games': 'ゲーム',
            'games.lead': 'ブラウザ内で遊べる対話型の数学ゲームです。キーボードとタッチ操作に対応し、適切な場合にはコンピュータの対戦相手もいます。',
            'games.aria': '利用可能なゲーム',
            'games.sperner': 'スペルナーの補題に基づく、三角分割、色、そして避けられない虹色の三角形をめぐる二人用の組合せゲーム。',
            'sec.contact': '連絡先と確認方法',
            'contact.intro': '学術的なお問い合わせや共同研究のための公開メールアドレス：',
            'contact.protocolAria': 'セキュリティ手順',
            'contact.protocolIntro': '<strong>セキュリティ手順：</strong> 掲載されていないアカウントからの連絡は、<strong>未確認</strong>のものとして扱ってください：',
            'contact.1': '未確認のアカウントからのリンクを開いたり、添付ファイルをダウンロードしたりしないでください。',
            'contact.2': 'パスワードや個人情報を決して共有しないでください。',
            'contact.3': '上に掲載した公式アカウントを使って、身元を確認してください。',
            'contact.4': 'なりすましが疑われる場合は、このサイトに掲載している公開メールアドレスで私にお知らせください。',
            'footer.hosted': 'ホスティング先：',
            'footer.terms': '利用規約',
            'footer.top': 'ページの先頭へ ↑',
            'page.notice': 'この項目は英語のみで提供しています。サイトのナビゲーションと一般的な情報は翻訳されています。',
            'page.breadcrumb': 'パンくずリスト',
            'page.blogNav': 'ブログのナビゲーション',
            'page.navBlog': 'ブログ',
            'page.navAbout': '概要',
            'page.navResearch': '研究',
            'page.navPublications': '論文',
            'page.navContact': '連絡先',
            'page.navGame': 'スペルナーの呪い',
            'page.studyNav': '研究ページのナビゲーション',
            'page.gameNav': 'ゲームのナビゲーション',
            'page.gameNotice': 'このゲームとその説明は英語のみで提供しています。サイトのナビゲーションと一般的な情報は翻訳されています。',
            'nav.settings': 'サイトの設定',
        },
    };

    const originals = new Map();

    function normalise(tag) {
        if (typeof tag !== 'string') {
            return null;
        }
        // Only the language counts, not the country: pt-BR gets pt-PT. "iw" is the old code of Hebrew.
        const wanted = tag.trim().toLowerCase().split(/[-_]/)[0].replace(/^iw$/, 'he');
        return LANGUAGES.find((language) => language.split('-')[0] === wanted) || null;
    }

    function readSaved() {
        try {
            return normalise(window.localStorage.getItem(STORAGE_KEY));
        } catch {
            return null;
        }
    }

    function saveChoice(language) {
        try {
            window.localStorage.setItem(STORAGE_KEY, language);
        } catch {
            // The choice still applies to the current page.
        }
    }

    function browserLanguage() {
        const candidates = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language];
        for (const candidate of candidates) {
            const match = normalise(candidate);
            if (match) {
                return match;
            }
        }
        return null;
    }

    let current = DEFAULT_LANGUAGE;

    function message(language, key) {
        const table = MESSAGES[language];
        return table && Object.prototype.hasOwnProperty.call(table, key) ? table[key] : undefined;
    }

    function rememberOriginal(element, attribute) {
        let record = originals.get(element);
        if (!record) {
            record = { text: null, html: null, attributes: {} };
            originals.set(element, record);
        }
        if (attribute) {
            if (!(attribute in record.attributes)) {
                record.attributes[attribute] = element.getAttribute(attribute) || '';
            }
            return record.attributes[attribute];
        }
        if (element.hasAttribute('data-i18n-html')) {
            if (record.html === null) {
                record.html = element.innerHTML;
            }
            return record.html;
        }
        if (record.text === null) {
            record.text = element.textContent;
        }
        return record.text;
    }

    function translateText(language) {
        for (const element of document.querySelectorAll('[data-i18n]')) {
            const key = element.getAttribute('data-i18n');
            const original = rememberOriginal(element);
            const translated = language === DEFAULT_LANGUAGE ? undefined : message(language, key);
            const value = translated === undefined ? original : translated;
            if (element.hasAttribute('data-i18n-html')) {
                element.innerHTML = value;
            } else {
                element.textContent = value;
            }
        }
    }

    function translateAttributes(language) {
        for (const element of document.querySelectorAll('[data-i18n-attr]')) {
            for (const pair of element.getAttribute('data-i18n-attr').split(';')) {
                const separator = pair.indexOf(':');
                if (separator < 1) {
                    continue;
                }
                const attribute = pair.slice(0, separator).trim();
                const key = pair.slice(separator + 1).trim();
                const original = rememberOriginal(element, attribute);
                const translated = language === DEFAULT_LANGUAGE ? undefined : message(language, key);
                element.setAttribute(attribute, translated === undefined ? original : translated);
            }
        }
    }

    function translateDocument(language) {
        document.documentElement.lang = language;
        document.documentElement.dir = RIGHT_TO_LEFT.includes(language) ? 'rtl' : 'ltr';
        const translatedTitle = language === DEFAULT_LANGUAGE ? undefined : message(language, 'meta.title');
        document.title = translatedTitle === undefined ? pageDefaults.title : translatedTitle;
        if (pageDefaults.description !== null) {
            const translatedDescription = language === DEFAULT_LANGUAGE ? undefined : message(language, 'meta.description');
            const description = document.querySelector('meta[name="description"]');
            if (description) {
                description.setAttribute('content', translatedDescription === undefined ? pageDefaults.description : translatedDescription);
            }
        }
        translateText(language);
        translateAttributes(language);
    }

    function apply(language) {
        current = language;
        translateDocument(language);
        const select = document.getElementById('language-select');
        if (select) {
            select.value = language;
        }
        document.dispatchEvent(new CustomEvent('sitelanguagechange', { detail: { language } }));
    }

    function linkedLanguage() {
        let linked = null;
        try {
            linked = normalise(new URLSearchParams(window.location.search).get('lang'));
        } catch {
            return null;
        }
        if (linked) {
            // Tidy the address. Some browsers refuse this on local files; the language still applies.
            try {
                const cleanUrl = new URL(window.location.href);
                cleanUrl.searchParams.delete('lang');
                window.history.replaceState(window.history.state, '', cleanUrl.href);
            } catch {
                // Leave the address as it is.
            }
        }
        return linked;
    }

    // Remember the English page title and description before any translation is applied.
    const metaDescription = document.querySelector('meta[name="description"]');
    const pageDefaults = {
        title: document.title,
        description: metaDescription ? metaDescription.getAttribute('content') : null,
    };

    // Pages that exist in several languages are separate static files. Each one declares
    // its versions with <link rel="alternate" hreflang="…">. On those pages the switcher
    // moves to the matching file instead of translating the text in place.
    const isStaticPage = document.querySelector('link[rel="alternate"][hreflang]') !== null;

    function alternateUrl(language) {
        const target = document.querySelector(`link[rel="alternate"][hreflang="${language}"]`);
        const self = document.querySelector(`link[rel="alternate"][hreflang="${document.documentElement.lang}"]`);
        if (!target) {
            return null;
        }
        // Work from the declared paths and resolve against this page, so the switch also
        // works when the files are opened from disk (where window.location.origin is "null").
        const targetPath = new URL(target.getAttribute('href')).pathname;
        const selfPath = self ? new URL(self.getAttribute('href')).pathname : window.location.pathname;
        const selfDirectory = selfPath.slice(0, selfPath.lastIndexOf('/') + 1);
        const relative = targetPath.startsWith(selfDirectory) ? targetPath.slice(selfDirectory.length) : null;
        if (relative === null) {
            return null;
        }
        // An empty path means the directory itself (e.g. /games/sperners-curse/), which must
        // not resolve to the current file. Local files have no directory index, so name it.
        const url = new URL(relative === '' ? (window.location.protocol === 'file:' ? 'index.html' : './') : relative, window.location.href);
        // Carry the language in the URL. The target page then honours it even when its own
        // storage disagrees (browsers that give each local file separate storage, or
        // blocked storage), which otherwise makes two language versions redirect to each
        // other endlessly. linkedLanguage() saves it and removes it from the address.
        url.searchParams.set('lang', language);
        url.hash = window.location.hash;
        return url.href;
    }

    const requested = linkedLanguage();
    const initial = requested || readSaved() || browserLanguage() || DEFAULT_LANGUAGE;
    if (requested) {
        saveChoice(requested);
    }

    if (isStaticPage) {
        current = normalise(document.documentElement.lang) || DEFAULT_LANGUAGE;
        const target = initial !== current ? alternateUrl(initial) : null;
        if (target) {
            // Move to the version in the visitor's language, without a history entry.
            window.location.replace(target);
            return;
        }
    } else {
        // Apply once now so the first paint is already in the chosen language.
        apply(initial);
    }

    document.addEventListener('DOMContentLoaded', () => {
        const picker = document.getElementById('language-picker');
        const select = document.getElementById('language-select');
        if (!picker || !select) {
            return;
        }
        select.value = current;
        picker.classList.remove('is-pending');
        select.addEventListener('change', () => {
            const language = select.value;
            if (!LANGUAGES.includes(language) || language === current) {
                return;
            }
            saveChoice(language);
            if (isStaticPage) {
                const target = alternateUrl(language);
                if (target) {
                    window.location.assign(target);
                }
                return;
            }
            apply(language);
        });
    }, { once: true });

    // Keep the chosen language when moving between pages of this site. Storage can be
    // unavailable or separate for each local file, so internal links also carry it as
    // ?lang=. The next page applies it, saves it and removes it from the address. Links are
    // updated just before they are used, so links created by translations are covered too.
    function carryLanguage(event) {
        const start = event.target instanceof Element ? event.target : null;
        const link = start ? start.closest('a[href]') : null;
        if (!link || link.hasAttribute('download')) {
            return;
        }
        let destination;
        try {
            destination = new URL(link.getAttribute('href'), window.location.href);
        } catch {
            return;
        }
        if (destination.protocol !== window.location.protocol || destination.host !== window.location.host) {
            return;
        }
        const leaf = destination.pathname.slice(destination.pathname.lastIndexOf('/') + 1);
        if (leaf !== '' && !/\.html?$/i.test(leaf)) {
            return;
        }
        const samePage = destination.pathname === window.location.pathname && destination.search === window.location.search;
        if (samePage && destination.hash !== '') {
            return;
        }
        if (destination.protocol === 'file:' && destination.pathname.endsWith('/')) {
            // Opened from disk, a folder URL shows a directory listing instead of its index page.
            destination.pathname += 'index.html';
        }
        destination.searchParams.set('lang', current);
        link.setAttribute('href', destination.href);
    }

    for (const type of ['mousedown', 'click', 'contextmenu', 'touchstart', 'focusin']) {
        document.addEventListener(type, carryLanguage, true);
    }

    window.siteI18n = Object.freeze({
        get language() {
            return current;
        },
        languages: LANGUAGES.slice(),
        t(key) {
            const translated = message(current, key);
            if (translated !== undefined) {
                return translated;
            }
            const fallback = message(DEFAULT_LANGUAGE, key);
            return fallback !== undefined ? fallback : key;
        },
    });
})();
