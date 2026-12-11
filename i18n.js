/*
 * Site language switcher (English UK, Português de Portugal, Français).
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
    const LANGUAGES = ['en-GB', 'pt-PT', 'fr-FR'];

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
    };

    const originals = new Map();

    function normalise(tag) {
        if (typeof tag !== 'string') {
            return null;
        }
        const value = tag.trim().toLowerCase();
        if (value.startsWith('pt')) {
            return 'pt-PT';
        }
        if (value.startsWith('fr')) {
            return 'fr-FR';
        }
        if (value.startsWith('en')) {
            return 'en-GB';
        }
        return null;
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
