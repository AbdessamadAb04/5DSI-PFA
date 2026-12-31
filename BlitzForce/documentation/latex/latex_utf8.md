% =====================================================================
% Rapport PFA Nextlytics — code LaTeX
% Compilation recommandée : pdflatex (2 passes) ou latexmk -pdf
% =====================================================================
\documentclass[12pt,a4paper,oneside]{report}

\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[french]{babel}
\usepackage{lmodern}
\usepackage{microtype}
\usepackage[a4paper,margin=2.5cm,headheight=16pt]{geometry}
\usepackage{graphicx}
\usepackage{xcolor}
\usepackage{amsmath,amssymb}
\usepackage{booktabs}
\usepackage{longtable}
\usepackage{tabularx}
\usepackage{array}
\usepackage{makecell}
\usepackage{enumitem}
\usepackage{setspace}
\usepackage{fancyhdr}
\usepackage{titlesec}
\usepackage{caption}
\usepackage{subcaption}
% \usepackage{float} % removed for portability (using htbp)
\usepackage{tikz}
\usetikzlibrary{arrows.meta,positioning,calc,shapes.geometric,shapes.multipart,fit,backgrounds}
\usepackage{url}
\makeatletter
\@ifundefined{href}{%
  \IfFileExists{kvsetkeys.sty}{%
    \usepackage{hyperref}%
  }{%
    \newcommand{\href}[2]{##2\ (\url{##1})}%
    \providecommand{\texorpdfstring}[2]{##1}%
    \providecommand{\hypersetup}[1]{}%
    \providecommand{\phantomsection}{}%
    \providecommand{\pdfbookmark}[3]{}%
  }%
}{}
\makeatother

% ---------------------------------------------------------------------
% Couleurs de marque
% ---------------------------------------------------------------------
\definecolor{nextprimary}{HTML}{7956D8}
\definecolor{nexttwin}{HTML}{302448}
\definecolor{nextsecondary}{HTML}{1B7D78}
\definecolor{nextbg}{HTML}{F4F6FA}
\definecolor{nextmuted}{HTML}{6B7280}

\hypersetup{
  colorlinks=true,
  linkcolor=nextprimary,
  urlcolor=nextsecondary,
  citecolor=nextprimary,
  pdftitle={Rapport PFA - Nextlytics},
  pdfauthor={Abounouh Abdessamad et Bakhou Omar},
  pdfsubject={Plateforme intelligente d'analyse de données CRM}
}

\graphicspath{{../../../}{../../}{./}}

% ---------------------------------------------------------------------
% Commandes utilitaires
% ---------------------------------------------------------------------
\newcommand{\projectname}{Nextlytics}
\newcommand{\reportsubtitle}{Plateforme intelligente d'analyse de données CRM}
\newcommand{\schoolname}{EMSI - Ecole Marocaine des Sciences de l'Ingénieure}
\newcommand{\projectauthors}{Abounouh Abdessamad et Bakhou Omar}
\newcommand{\supervisorname}{Hassan Boulchahoub}
\newcommand{\academicyear}{2026--2027}
\newcommand{\placeholder}[1]{\textcolor{gray}{\textit{#1}}}
\newcommand{\logoNextlytics}{%
  \IfFileExists{../../../frontend/public/Nextlytics_logo_text_nobg.png}{%
    \includegraphics[width=0.55\textwidth]{../../../frontend/public/Nextlytics_logo_text_nobg.png}%
  }{%
    \IfFileExists{../../../Nextlytics_logo_text_nobg.png}{%
      \includegraphics[width=0.55\textwidth]{../../../Nextlytics_logo_text_nobg.png}%
    }{%
      \fbox{\parbox[c][2.6cm][c]{0.55\textwidth}{%
        \centering\placeholder{Logo Nextlytics}\\[0.2cm]
        \placeholder{../../../frontend/public/Nextlytics\_logo\_text\_nobg.png}%
      }}%
    }%
  }%
}
\newcolumntype{L}[1]{>{\raggedright\arraybackslash}p{#1}}
\newcommand{\ganttbar}[5]{%
  \node[anchor=east,font=\small,text width=6.8cm,align=right,inner sep=2pt] at (-0.15,#2) {#1};%
  \fill[#5,rounded corners=2pt] (#3,#2-0.32) rectangle (#4,#2+0.32);%
}
\renewcommand{\arraystretch}{1.15}
\setlength{\LTcapwidth}{\textwidth}
\setlength{\parindent}{0pt}
\setlength{\parskip}{0.35em}
\onehalfspacing
\setlist[itemize]{leftmargin=1.5em}
\setlist[enumerate]{leftmargin=1.7em}

\captionsetup{font=small,labelfont=bf}
\titleformat{\chapter}[display]
  {\normalfont\huge\bfseries\color{nexttwin}}
  {\chaptertitlename~\thechapter}{0.5em}{\Huge}
\titlespacing*{\chapter}{0pt}{0pt}{2cm}
\titleformat{\section}
  {\normalfont\Large\bfseries\color{nextprimary}}{\thesection}{0.75em}{}
\titleformat{\subsection}
  {\normalfont\large\bfseries\color{nexttwin}}{\thesubsection}{0.75em}{}

\pagestyle{fancy}
\fancyhf{}
\renewcommand{\headrulewidth}{0pt}
\renewcommand{\footrulewidth}{0pt}
\fancyfoot[C]{\thepage}
\fancypagestyle{plain}{%
  \fancyhf{}%
  \fancyfoot[C]{\thepage}%
  \renewcommand{\headrulewidth}{0pt}%
  \renewcommand{\footrulewidth}{0pt}%
}

% Styles TikZ réutilisables
\tikzset{
  actor/.style={
    draw=nextprimary,
    fill=nextprimary!8,
    rounded corners=3pt,
    minimum width=2.7cm,
    minimum height=0.8cm,
    align=center,
    font=\small
  },
  msg/.style={-{Latex[length=2mm]}, thick, draw=nexttwin},
  ret/.style={-{Latex[length=2mm]}, thick, dashed, draw=nextsecondary},
  cls/.style={
    draw=nextprimary,
    fill=nextprimary!5,
    rounded corners=3pt,
    minimum width=3.3cm,
    minimum height=1.15cm,
    align=center,
    font=\small
  },
  umlclass/.style={
    rectangle split,
    rectangle split parts=2,
    rectangle split part align={center,left},
    draw=nextprimary,
    fill=nextbg,
    text width=3.1cm,
    align=left,
    font=\scriptsize,
    inner sep=4pt
  },
  umlrel/.style={draw=nexttwin,thick},
  umlcard/.style={font=\tiny,text=nexttwin,fill=white,inner sep=1pt},
  rel/.style={-{Latex[length=2mm]}, thick, draw=nexttwin},
  stage/.style={
    draw=nextprimary,
    fill=nextprimary!6,
    rounded corners=3pt,
    text width=2.5cm,
    minimum height=1.15cm,
    align=center,
    font=\scriptsize
  },
  usecase/.style={
    draw=nextsecondary,
    fill=nextsecondary!7,
    ellipse,
    text width=2.6cm,
    minimum height=0.9cm,
    align=center,
    font=\scriptsize
  }
}

% ---------------------------------------------------------------------
% Numérotation (chapitres romains, sections arabes)
% ---------------------------------------------------------------------
\renewcommand{\thechapter}{\Roman{chapter}}
\renewcommand{\thesection}{\arabic{section}}
\renewcommand{\thesubsection}{\thesection.\arabic{subsection}}
\renewcommand{\thesubsubsection}{\thesubsection.\arabic{subsubsection}}

\begin{document}

% =====================================================================
% Page de garde
% =====================================================================
\pagenumbering{roman}
\begin{titlepage}
  \centering
  \thispagestyle{empty}

  {\large \schoolname}\\[0.25cm]
  {\large Département / Filière : \placeholder{À confirmer}}\\[1.2cm]

  \logoNextlytics\\[0.8cm]

  {\Large\bfseries Analyse de l'existant et analyse des besoins}\\[0.35cm]
  {\Huge\bfseries \projectname}\\[0.35cm]
  {\Large \reportsubtitle}\\[1.2cm]

  \rule{0.8\textwidth}{0.5pt}\\[0.6cm]
  {\large Projet de Fin d'Année (PFA)}\\[0.6cm]
  \rule{0.8\textwidth}{0.5pt}\\[1.2cm]

  \begin{tabular}{rl}
    \textbf{Réalisé par :} & \projectauthors \\[0.2cm]
    \textbf{Encadré par :} & \supervisorname \\[0.2cm]
    \textbf{Année universitaire :} & \academicyear \\[0.2cm]
    \textbf{Version :} & \today \\
  \end{tabular}

  \vfill
  {\small Rapport de Projet de Fin d'Année -- Année universitaire \academicyear}
\end{titlepage}
\clearpage

% =====================================================================
% Pages liminaires
% =====================================================================
\chapter*{Dédicace}
\addcontentsline{toc}{chapter}{Dédicace}
% TODO: compléter la dédicace.

\clearpage
\chapter*{Remerciements}
\addcontentsline{toc}{chapter}{Remerciements}
% TODO: compléter les remerciements.

\clearpage
\chapter*{Résumé}
\addcontentsline{toc}{chapter}{Résumé}
Nextlytics est une plateforme d'intelligence client destinée à transformer des données commerciales hétérogènes en indicateurs, segments, scores de churn et recommandations actionnables. Ce rapport présente le contexte du projet, l'analyse des besoins, la modélisation UML et la réalisation d'un prototype full-stack basé sur FastAPI, PostgreSQL et React/TypeScript.
% TODO: compléter le résumé (problématique, méthode, résultats, mots-clés).

\clearpage
\chapter*{Abstract}
\addcontentsline{toc}{chapter}{Abstract}
Nextlytics is a customer intelligence platform designed to turn heterogeneous business data into indicators, segments, churn scores, and actionable recommendations. This report presents the project context, requirements analysis, UML modeling, and the implementation of a full-stack prototype based on FastAPI, PostgreSQL, and React/TypeScript.
% TODO: complete the abstract (problem, method, results, keywords).

\clearpage
\tableofcontents
\clearpage
\listoffigures
\addcontentsline{toc}{chapter}{Liste des figures}
\clearpage
\listoftables
\addcontentsline{toc}{chapter}{Liste des tables}
\clearpage

\chapter*{Liste des abréviations}
\addcontentsline{toc}{chapter}{Liste des abréviations}
\begin{tabularx}{\textwidth}{@{}L{3cm}X@{}}
\toprule
\textbf{Abréviation} & \textbf{Signification} \\
\midrule
API & Application Programming Interface \\
BI & Business Intelligence \\
CRM & Customer Relationship Management \\
CSV & Comma-Separated Values \\
ETL & Extract, Transform, Load \\
JWT & JSON Web Token \\
KPI & Key Performance Indicator \\
ML & Machine Learning \\
PFA & Projet de Fin d'Année \\
RBAC & Role-Based Access Control \\
RFM & Recency, Frequency, Monetary \\
SHAP & SHapley Additive exPlanations \\
SPA & Single Page Application \\
SQL & Structured Query Language \\
UML & Unified Modeling Language \\
XLSX & Excel Open XML Spreadsheet \\
\bottomrule
\end{tabularx}

\clearpage
\chapter*{Introduction générale}
\addcontentsline{toc}{chapter}{Introduction générale}
Les organisations disposent de volumes croissants de données clients, mais ces données restent souvent dispersées, hétérogènes et difficiles à exploiter pour la décision. Le projet \projectname{} répond à ce besoin en proposant une plateforme d'intelligence client capable d'ingérer des fichiers CSV/Excel, de les normaliser dans un modèle canonique, d'évaluer leur qualité, puis de produire des analyses de segmentation, de churn et des recommandations.

Ce rapport présente le contexte général du projet, l'analyse des besoins et la modélisation UML, puis la réalisation technique de la solution. Il met en évidence les choix d'architecture, les traitements de données mis en place et les limites actuelles du prototype.
% TODO: compléter l'introduction générale (annonce du plan si nécessaire).

\clearpage
% =====================================================================
% Corps du rapport
% =====================================================================
\pagenumbering{arabic}

\chapter{Contexte Général du Projet}
% =====================================================================

\section{Introduction}

Ce chapitre présente le contexte du projet \projectname{}, la problématique métier adressée, les objectifs visés, l'étude de l'existant ainsi que la méthodologie et la planification retenues.

\section{Présentation et description du projet}

\subsection{Présentation du projet}

\projectname{} est une plateforme intelligente d'analyse de données CRM. Elle vise à transformer des données brutes et hétérogènes en informations exploitables pour faciliter la prise de décision. Contrairement à un CRM transactionnel classique, son objectif principal est analytique : comprendre les comportements d'achat, identifier les segments, anticiper le départ des clients et prioriser les actions commerciales.

La plateforme doit réduire le travail manuel de préparation des données, fournir une structure canonique même pour des fichiers source hétérogènes, mesurer la qualité des données avant toute analyse et produire des résultats explicables.

\subsection{Problématique}

\subsubsection{Un contexte de données fragmentées}

Les données clients proviennent de plusieurs services et outils : ventes, marketing, support, e-commerce ou gestion de la relation client. Chaque source possède ses propres conventions de nommage, ses formats de dates, ses identifiants et ses règles de gestion. Il devient alors difficile de reconstituer un historique client unique et cohérent.

Cette dispersion entraîne une duplication des efforts, des contradictions entre rapports et une perte de confiance dans les indicateurs produits. Les équipes passent davantage de temps à réconcilier les fichiers qu'à analyser réellement les comportements clients.

\subsubsection{Une qualité de données insuffisante}

Les fichiers utilisés contiennent fréquemment des doublons, des valeurs manquantes, des formats incohérents ou des identifiants invalides. Ces anomalies peuvent fausser les analyses, biaiser les segments et rendre les prédictions peu fiables.

La qualité des données doit donc être mesurée avant toute exploitation analytique. Une démarche sérieuse repose sur des contrôles de complétude, d'unicité, de validité et de cohérence, ainsi que sur une restitution claire des anomalies détectées.

\subsubsection{Une analyse limitée et peu accessible}

De nombreuses organisations ne disposent pas des compétences techniques nécessaires pour exploiter finement leurs données. Les analyses restent souvent limitées à des tableaux de bord statiques ou à des extractions manuelles. Les équipes métier manquent d'outils pour comprendre les segments clients, comparer les comportements d'achat ou identifier les leviers d'action.

\subsubsection{Un manque d'anticipation du départ des clients}

La plupart des indicateurs CRM décrivent le passé : chiffre d'affaires réalisé, nombre de commandes, panier moyen ou taux d'ouverture. Ils permettent rarement d'anticiper les clients susceptibles de se désengager. Or, identifier tôt les signaux de churn permet de déclencher des actions de rétention ciblées et de limiter la perte de valeur.

\section{Analyse de l'existant}

\subsection{Introduction}

Cette section examine les solutions CRM et analytiques existantes afin de positionner \projectname{} et d'identifier les limites auxquelles il répond.

\subsection{Étude des solutions CRM existantes}

Le benchmark est qualitatif et compare les fonctions décrites dans les pages officielles des éditeurs avec le besoin ciblé par le PFA : importer des fichiers hétérogènes, contrôler leur qualité, les normaliser, puis produire des analyses clients. Il ne constitue ni un classement universel ni une comparaison de prix; les offres et fonctions varient selon les éditions.

\begin{table}[htbp]
  \centering
  \caption{Benchmark qualitatif des solutions CRM et enseignements pour Nextlytics}
  \label{tab:benchmark-crm}
  \small
  \begin{tabularx}{\textwidth}{@{}L{2.6cm}X X X@{}}
    \toprule
    \textbf{Solution} & \textbf{Forces mises en avant} & \textbf{Limite au regard du besoin PFA} & \textbf{Amélioration / enseignement} \\
    \midrule
    Salesforce Sales Cloud\textsuperscript{1} & Plateforme commerciale étendue, contexte client unifié, automatisation et fonctions de prévision. & Solution généraliste et configurable; le besoin étudié porte spécifiquement sur la préparation de fichiers CRM et la traçabilité de leur qualité. & Compléter le CRM existant par un pipeline spécialisé d'import, de validation et de normalisation. \\
    HubSpot CRM\textsuperscript{2} & Gestion des contacts et activités, import CRM, données client unifiées et reporting; fonctions avancées accessibles selon l'offre. & La couverture analytique et les capacités disponibles dépendent du périmètre et de l'offre sélectionnée. & Rendre explicites le mapping, les contrôles de qualité et les critères autorisant la persistance. \\
    Zoho CRM\textsuperscript{3} & Automatisation des ventes, collaboration, prévision et fonctions de BI présentées dans l'offre. & L'étendue fonctionnelle implique de configurer la solution selon le processus de chaque organisation; elle ne remplace pas l'analyse dédiée du fichier avant import. & Concevoir une chaîne d'ingestion lisible et réutilisable, indépendante du format source. \\
    Odoo CRM\textsuperscript{4} & Pipeline commercial visuel, activités de suivi, intégration avec d'autres applications et indicateurs de vente. & Le CRM est centré sur le suivi commercial; les besoins de profilage statistique et de préparation de données du PFA restent spécifiques. & Séparer le traitement analytique du suivi opérationnel des opportunités. \\
    \projectname{} (prototype) & Import CSV/XLSX, profilage, mapping confirmé, validation, qualité, persistance canonique et traitements RFM/ML expérimentaux. & Traitement synchrone; plusieurs écrans analytiques restent à développer; les résultats ML ne sont pas validés. & Prioriser la fiabilité et la traçabilité des données avant d'étendre les prédictions et le dashboard. \\
    \bottomrule
  \end{tabularx}
\end{table}

\begin{samepage}
\noindent\textbf{Sources officielles consultées le 4 décembre 2026 :}
\begin{itemize}[nosep]
  \item [1] Salesforce, Sales Cloud : \href{https://www.salesforce.com/products/sales-cloud/overview/}{page produit}
  \item [2] HubSpot, CRM : \href{https://www.hubspot.com/products/crm}{page produit}
  \item [3] Zoho, CRM : \href{https://www.zoho.com/crm/}{page produit}
  \item [4] Odoo, CRM : \href{https://www.odoo.com/app/crm}{page produit}
\end{itemize}
\end{samepage}

\subsection{Étude des solutions d'analyse / BI client}

Les outils de BI et d'analytique client permettent de visualiser des indicateurs et de construire des rapports, mais ils supposent généralement des données déjà préparées et un modèle de données stable. Dans le contexte de \projectname{}, la valeur recherchée est de relier la préparation des données hétérogènes (ingestion, mapping, qualité, normalisation) aux analyses client (RFM, segmentation, churn) dans un même parcours traçable. Cette approche complète les CRM transactionnels en apportant une couche d'intelligence client explicable.

\subsection{Tableau comparatif des solutions existantes}

Le tableau~\ref{tab:benchmark} ci-dessus synthétise le positionnement comparatif des solutions CRM étudiées face aux besoins couverts par \projectname{}.

\subsection{Limites générales de l'existant et justification du projet}

\begin{table}[htbp]
  \centering
  \caption{Du problème observé à l'amélioration proposée}
  \label{tab:problemes-crm}
  \begin{tabularx}{\textwidth}{@{}L{3cm}X X@{}}
    \toprule
    \textbf{Défaut CRM} & \textbf{Conséquence} & \textbf{Réponse améliorée dans Nextlytics} \\
    \midrule
    Sources et formats fragmentés & Vue client partielle et rapprochements manuels & Import CSV/XLSX guidé et modèle canonique commun \\
    Données incomplètes ou incohérentes & Indicateurs et analyses peu fiables & Profilage, validation, règles de qualité et rapports avant persistance \\
    Analyse surtout descriptive & Difficulté à comparer les comportements clients & Features RFM et segmentation, avec résultats expérimentaux clairement signalés \\
    Risque de churn détecté tardivement & Actions de rétention tardives ou mal ciblées & Score de risque et recommandations à valider avant usage opérationnel \\
    CRM orienté suivi des interactions & Préparation analytique souvent spécifique au cas d'usage & Pipeline traçable, contrôles explicites et données préparées pour l'analyse \\
    \bottomrule
  \end{tabularx}
\end{table}

% (Contenu "Vision et positionnement" conservé et déplacé en section 2.1)

\subsection{Objectifs du projet}

\begin{itemize}
  \item \textbf{Authentification et espaces de travail :} inscription, connexion sécurisée par jeton JWT, gestion des membres et rôles, et isolation des données par workspace.
  \item \textbf{Importation de données :} prise en charge de fichiers CSV et Excel, conservation du fichier original et création d'une opération d'import traçable.
  \item \textbf{Nettoyage et normalisation :} contrôle des formats, unification des champs et préparation des données pour l'analyse.
  \item \textbf{Modèle canonique :} centralisation des informations dans les entités \texttt{Customer}, \texttt{Order}, \texttt{OrderItem} et \texttt{Product}.
  \item \textbf{Segmentation automatique :} regroupement des clients par comportement, valeur et cycle de vie, notamment à l'aide de K-Means.
  \item \textbf{Prédiction du churn :} estimation du risque de désabonnement à partir de variables comportementales et transactionnelles.
  \item \textbf{Visualisation et recommandations :} restitution des résultats sous forme de KPI, segments, scores et actions concrètes.
\end{itemize}

\subsubsection{Modèle canonique de données}

Le modèle canonique permet de rendre les données indépendantes du format source. Les principales entités métier sont présentées dans le tableau suivant.

\begin{table}[htbp]
  \centering
  \caption{Entités principales du modèle canonique}
  \label{tab:modele-canonique}
  \begin{tabularx}{\textwidth}{@{}L{3cm}X@{}}
    \toprule
    \textbf{Entité} & \textbf{Rôle métier} \\
    \midrule
    \texttt{Customer} & Client normalisé, avec ses informations d'identification et ses attributs métier. \\
    \texttt{Order} & Commande rattachée à un client, avec sa date, son montant et son statut. \\
    \texttt{OrderItem} & Ligne de commande reliant une commande à un produit et à une quantité. \\
    \texttt{Product} & Produit normalisé, avec sa catégorie et ses attributs commerciaux. \\
    \bottomrule
  \end{tabularx}
\end{table}

\subsubsection{Architecture fonctionnelle et état d'avancement}

La chaîne fonctionnelle de \projectname{} comporte l'ingestion des fichiers, leur profilage et leur mapping, la validation et la préparation, la persistance dans le modèle canonique, puis l'analyse et la restitution. Le diagramme d'architecture ci-dessous décrit l'implémentation actuelle et non une architecture microservices cible.

\begin{figure}[htbp]
  \centering
  \resizebox{\textwidth}{!}{%
    \begin{tikzpicture}[x=1cm,y=1cm]
      \node[stage,text width=3.1cm] (ui) at (0,0) {\textbf{Interface}\\React 19, TypeScript, Vite};
      \node[stage,text width=3.1cm] (api) at (4.1,0) {\textbf{API}\\FastAPI, JWT, contrôle workspace};
      \node[stage,text width=3.3cm] (etl) at (8.4,0) {\textbf{Traitements}\\ETL synchrone, profilage, mapping};
      \node[stage,text width=3.1cm] (db) at (13,0.9) {\textbf{Base relationnelle}\\PostgreSQL, SQLAlchemy};
      \node[stage,text width=3.1cm] (files) at (13,-1.0) {\textbf{Stockage local}\\Fichiers bruts, Parquet, modèles};
      \node[stage,text width=3.3cm] (analytics) at (8.4,-2.2) {\textbf{Analytique}\\RFM, K-Means, churn expérimental};
      \draw[msg] (ui.east) -- node[above,font=\scriptsize]{REST} (api.west);
      \draw[msg] (api.east) -- node[above,font=\scriptsize]{orchestration} (etl.west);
      \draw[msg] (etl.east) -- node[above,font=\scriptsize]{transactions} (db.west);
      \draw[msg] (etl.south east) -- node[right,font=\scriptsize]{artefacts} (files.north west);
      \draw[msg] (db.south west) -- node[right,font=\scriptsize]{données canoniques} (analytics.north east);
      \draw[msg] (analytics.west) -- node[below,font=\scriptsize]{résultats} (api.south);
    \end{tikzpicture}%
  }
  \caption{Architecture technique actuelle de Nextlytics}
  \label{fig:architecture-technique}
\end{figure}

Le backend est un monolithe modulaire. Le pipeline d'import s'exécute dans le processus FastAPI et stocke les fichiers et artefacts sur le système de fichiers configuré. PostgreSQL conserve les imports, les exécutions, les entités canoniques et les résultats analytiques. Redis, Celery et le stockage objet restent des évolutions planifiées.

\begin{table}[htbp]
  \centering
  \caption{État des principaux modules au moment de la rédaction}
  \label{tab:etat-modules}
  \begin{tabularx}{\textwidth}{@{}L{3.1cm}L{3.1cm}X@{}}
    \toprule
    \textbf{Domaine} & \textbf{État} & \textbf{Constat} \\
    \midrule
    Authentification et workspaces & Implémenté & API JWT, rôles et isolation des données par workspace. \\
    Ingestion et préparation & Implémenté & Upload CSV/XLSX, extraction, profilage, mapping humain, validation, qualité et préparation. Exécution synchrone. \\
    Persistance canonique & Implémenté & Écriture des clients, commandes, produits et lignes de commande dans PostgreSQL. \\
    Analytique et recommandations & Prototype expérimental & RFM, K-Means, Random Forest, explications SHAP et règles métier existent côté backend; résultats non validés. \\
    Interface analytique & Partiel & Le parcours d'import est câblé; plusieurs pages de segmentation, churn et analytics sont encore des espaces réservés. \\
    Workers et stockage objet & Planifié & Celery, Redis et stockage objet ne sont pas actifs dans la version actuelle. \\
    \bottomrule
  \end{tabularx}
\end{table}

\subsubsection{Limites techniques identifiées}

\begin{itemize}
  \item Le traitement d'import est synchrone et la taille d'upload est limitée à 25 Mo par défaut. Les tâches longues et leur exécution par workers restent à mettre en place si les volumes augmentent.
  \item La documentation frontend annonce la prise en charge de CSV en ISO-8859-1, alors que le contrôle d'upload et la lecture actuels reposent sur UTF-8. Cette différence doit être corrigée dans le code ou dans l'information présentée à l'utilisateur.
  \item Les packages \texttt{data\_engineering} sont encore des espaces réservés; le nettoyage, la préparation et la qualité sont actuellement centralisés dans \texttt{app/etl}.
  \item Le chargement canonique associe des identifiants retournés par PostgreSQL aux clés source par position. L'ordre des lignes de \texttt{RETURNING} n'étant pas garanti, il faut faire cette association par clé externe et tester explicitement les relations avant de considérer ce chargement fiable pour des lots multiples.
\end{itemize}

\begin{figure}[htbp]
  \centering
  \resizebox{\textwidth}{!}{%
    \begin{tikzpicture}[x=1cm,y=1cm]
      \node[stage] (upload) at (0,0) {\textbf{1. Réception}\\CSV/XLSX, contrôle taille et contenu};
      \node[stage] (raw) at (3.4,0) {\textbf{2. Import}\\ImportBatch, SourceFile, fichier brut};
      \node[stage] (extract) at (6.8,0) {\textbf{3. Extraction}\\Polars/OpenPyXL, Parquet par feuille};
      \node[stage] (profile) at (10.2,0) {\textbf{4. Profilage}\\Types, statistiques, suggestions};
      \node[stage] (mapping) at (13.6,0) {\textbf{5. Mapping humain}\\Confirmation et empreinte};
      \node[stage] (validate) at (17,0) {\textbf{6. Validation}\\Champs requis, formats, relations};
      \node[stage] (quality) at (17,-2.0) {\textbf{7. Qualité}\\Complétude, unicité, validité, cohérence};
      \node[stage] (prepare) at (12.8,-2.0) {\textbf{8. Préparation}\\Nettoyage, dédoublonnage, Parquet};
      \node[stage] (persist) at (8.6,-2.0) {\textbf{9. Persistance}\\Upsert canonique transactionnel};
      \node[stage] (canonical) at (4.4,-2.0) {\textbf{Résultat}\\Customer, Order, OrderItem, Product};
      \draw[msg] (upload.east) -- (raw.west);
      \draw[msg] (raw.east) -- (extract.west);
      \draw[msg] (extract.east) -- (profile.west);
      \draw[msg] (profile.east) -- (mapping.west);
      \draw[msg] (mapping.east) -- (validate.west);
      \draw[msg] (validate.south) -- (quality.north);
      \draw[msg] (quality.west) -- (prepare.east);
      \draw[msg] (prepare.west) -- (persist.east);
      \draw[msg] (persist.west) -- (canonical.east);
    \end{tikzpicture}%
  }
  \caption{Pipeline d'ingestion effectivement implémenté}
  \label{fig:pipeline-donnees}
\end{figure}

L'API `/imports/{id}/run` exécute les étapes de manière synchrone. Le traitement peut être repris et la persistance est refusée si la validation est absente ou si elle ne correspond plus au mapping actif.

\begin{figure}[htbp]
  \centering
  \resizebox{\textwidth}{!}{%
    \begin{tikzpicture}[x=1cm,y=1cm]
      \node[stage] (canonicalData) at (0,0) {\textbf{Données canoniques}\\Clients et commandes};
      \node[stage] (rfm) at (3.7,0) {\textbf{Features RFM}\\Récence, fréquence, montant};
      \node[stage] (cluster) at (7.4,0.9) {\textbf{Segmentation}\\K-Means};
      \node[stage] (churn) at (7.4,-0.9) {\textbf{Churn expérimental}\\Random Forest};
      \node[stage] (explain) at (11.1,-0.9) {\textbf{Explication à la demande}\\SHAP};
      \node[stage] (recommend) at (14.8,0) {\textbf{Recommandations}\\Règles métier déterministes};
      \draw[msg] (canonicalData.east) -- (rfm.west);
      \draw[msg] (rfm.east) -- (cluster.west);
      \draw[msg] (rfm.east) -- (churn.west);
      \draw[msg] (churn.east) -- (explain.west);
      \draw[msg] (cluster.east) -- (recommend.north west);
      \draw[msg] (explain.east) -- (recommend.south west);
    \end{tikzpicture}%
  }
  \caption{Chaîne analytique actuelle, avec résultats expérimentaux}
  \label{fig:pipeline-ml}
\end{figure}

\subsection{Valeur ajoutée de Nextlytics}

\begin{itemize}
  \item \textbf{Gain de temps :} réduction des manipulations manuelles de fichiers et des retraitements répétitifs.
  \item \textbf{Fiabilité :} contrôle de la qualité avant analyse et conservation de l'historique des imports.
  \item \textbf{Lisibilité :} indicateurs, segments et scores compréhensibles par les équipes métier.
  \item \textbf{Anticipation :} identification des clients à risque et priorisation des actions de rétention.
  \item \textbf{Traçabilité :} conservation des versions d'imports, d'analyses et de modèles.
\end{itemize}

\subsection{Périmètre fonctionnel}

\begin{table}[htbp]
  \centering
  \caption{Périmètre initial du projet}
  \label{tab:perimetre}
  \begin{tabularx}{\textwidth}{@{}L{6.2cm}X@{}}
    \toprule
    \textbf{Dans le périmètre initial} & \textbf{Hors périmètre initial} \\
    \midrule
    Authentification JWT et workspaces & Architecture microservices \\
    Import CSV/Excel et profils de colonnes & Intégrations CRM externes systématiques \\
    Mapping sémantique assisté & Décisions autonomes fondées sur des modèles génératifs \\
    Nettoyage, validation et persistance transactionnelle & Entrepôt de données distribué \\
    RFM, K-Means, churn et SHAP & Fonctionnalités CRM sans lien avec l'intelligence client \\
    KPI agrégés et moteur de recommandations déterministe & Personnalisation avancée des modèles par client \\
    \bottomrule
  \end{tabularx}
\end{table}

% =====================================================================
\section{Méthodologie de gestion du projet}

\subsection{Introduction}

Le choix d'une méthodologie de gestion adaptée est essentiel pour structurer le développement de \projectname{}, tenir compte des incertitudes liées aux données réelles et livrer des incréments vérifiables.

\subsection{Présentation des méthodologies}
% =====================================================================

\subsection{Comparaison des méthodologies}

\begin{table}[htbp]
  \centering
  \caption{Comparaison des méthodologies pour le contexte du PFA}
  \label{tab:methodologies}
  \begin{tabularx}{\textwidth}{@{}L{2.6cm}X X@{}}
    \toprule
    \textbf{Approche} & \textbf{Avantage pour le projet} & \textbf{Limite dans ce contexte} \\
    \midrule
    Cycle en V & Jalons et phases faciles à planifier lorsque les besoins sont stables. & Les retours tardifs rendent coûteuses les corrections liées aux données réelles et aux modèles expérimentaux. \\
    Kanban & Visualise le flux de tâches et facilite la gestion continue des blocages. & Structure moins naturellement un PFA court autour d'objectifs et d'incréments datés. \\
    Scrum & Sprints, objectifs et revues favorisent une livraison progressive et des retours fréquents. & Demande une discipline de priorisation et un ajustement des cérémonies à la taille de l'équipe. \\
    \bottomrule
  \end{tabularx}
\end{table}

\subsection{Choix et justification de la méthodologie}

Scrum est retenu comme cadre principal, car le projet peut être découpé en incréments vérifiables : import et profilage, mapping et qualité, persistance canonique, puis analyses. Les données réelles et les résultats de machine learning comportent des incertitudes; des cycles courts permettent de tester tôt les hypothèses, de recueillir les retours de l'encadrant et de réviser le backlog avant d'étendre le périmètre.

Un tableau Kanban peut compléter Scrum pour visualiser le travail en cours et les blocages, sans remplacer les objectifs hebdomadaires. Pour une équipe de deux étudiants, les cérémonies sont adaptées à leur charge : planification du Sprint, synchronisation régulière, revue d'incrément et rétrospective. Le rapport décrit l'organisation proposée; les dates et cérémonies réellement tenues doivent être confirmées à partir du suivi de l'équipe.

% =====================================================================
\section{Planification du projet}
% =====================================================================

\subsection{Présentation de la planification}

Le planning de référence est fixé à \textbf{7 semaines}, au milieu de l'intervalle de 6 à 8 semaines demandé. Un Sprint d'une semaine convient à la taille de l'équipe et permet une revue fréquente. L'ordre des travaux suit les dépendances : définir les besoins et l'architecture, fiabiliser l'ingestion, construire le modèle canonique, puis développer et vérifier les analyses. La dernière semaine réserve du temps à l'intégration et aux corrections.

{\small
\begin{longtable}{@{}L{2.5cm}L{9.4cm}L{3cm}@{}}
  \caption{Planning prévisionnel sur sept semaines}
  \label{tab:sprints}\\
  \toprule
  \textbf{Sprint} & \textbf{Objectif, activités et livrable} & \textbf{Prévisionnel} \\
  \midrule
  \endfirsthead
  \toprule
  \textbf{Sprint} & \textbf{Objectif, activités et livrable} & \textbf{Prévisionnel} \\
  \midrule
  \endhead
  \bottomrule
  \endfoot
  Sprint 1 & Analyse de l'existant, benchmark, besoins prioritaires et backlog initial. & 1 semaine \\
  Sprint 2 & Architecture, authentification, workspaces et première version de l'import. & 1 semaine \\
  Sprint 3 & Extraction, profilage, mapping et validation des fichiers CSV/XLSX. & 1 semaine \\
  Sprint 4 & Préparation, contrôles qualité, modèle canonique et persistance. & 1 semaine \\
  Sprint 5 & Calcul RFM, segmentation K-Means et premiers résultats consultables. & 1 semaine \\
  Sprint 6 & Churn expérimental, explications, recommandations et intégration UI/API. & 1 semaine \\
  Sprint 7 & Tests de bout en bout, corrections, stabilisation et finalisation du rapport. & 1 semaine \\
  \midrule
  \textbf{Total} & \textbf{Sept Sprints d'une semaine} & \textbf{7 semaines} \\
\end{longtable}
}

\subsection{Décomposition en Sprints}

Le projet est découpé en Sprints hebdomadaires couvrant les incréments suivants : conception et architecture, importation/profilage, mapping/qualité, modélisation canonique et persistance, segmentation/RFM, prédiction de churn, puis intégration et finalisation du rapport. Ce découpage correspond au flux de dépendances représenté dans le diagramme de Gantt.

\subsection{Diagramme de Gantt}

La figure~\ref{fig:gantt} représente le planning prévisionnel sur les sept semaines de Sprints. L'axe horizontal est gradué en semaines de Sprint, conformément au découpage retenu; aucune date calendaire n'est fixée à ce stade. Les tâches détaillées sont issues de la feuille de route d'implémentation et de la répartition par Sprint décrite ci-dessus; les chevauchements indiquent des travaux menés en parallèle au sein d'un même Sprint.

\begin{figure}[htbp]
  \centering
  \resizebox{\textwidth}{!}{%
    \begin{tikzpicture}[x=3.0cm,y=0.9cm]
      % Bandes alternées par Sprint
      \foreach \w in {1,3,5,7} {
        \fill[nextbg!60] (\w-1,0.4) rectangle (\w,-26.0);
      }
      % Axe des semaines (Sprints)
      \foreach \w in {1,...,7} {
        \draw[gray!40] (\w-1,0.4) -- (\w-1,-25.4);
        \node[font=\scriptsize,color=nextmuted,below] at (\w-0.5,-25.7) {S\w};
      }
      \draw[gray!60,thick] (0,0.4) -- (7,0.4);
      \draw[gray!60,thick] (0,-25.4) -- (7,-25.4);
      \node[font=\scriptsize\bfseries,color=nexttwin,anchor=east] at (-0.15,0.4) {Semaines};

      % ---- Sprint 1 : cadrage ----
      \ganttbar{S1 · Benchmark des CRM}{0}{0}{1}{nexttwin!45}
      \ganttbar{S1 · Analyse de l'existant}{-1.0}{0}{1}{nexttwin!45}
      \ganttbar{S1 · Besoins UML et backlog}{-2.0}{0}{1}{nexttwin!45}
      % ---- Sprint 2 : fondations et auth ----
      \ganttbar{S2 · Architecture et données}{-3.0}{1}{2}{nextprimary!30}
      \ganttbar{S2 · Fondations API FastAPI}{-4.0}{1}{2}{nextprimary!30}
      \ganttbar{S2 · PostgreSQL et migrations}{-5.0}{1}{2}{nextprimary!30}
      \ganttbar{S2 · Authentification JWT}{-6.0}{1}{3}{nextprimary!30}
      \ganttbar{S2 · Workspaces et isolation}{-7.0}{1}{2}{nextprimary!30}
      \ganttbar{S2 · Dépôt et lot d'import}{-8.0}{1}{2}{nextprimary!30}
      % ---- Sprint 3 : ingestion ----
      \ganttbar{S3 · Extraction CSV/Excel}{-9.0}{2}{3}{nextprimary!55}
      \ganttbar{S3 · Profil Parquet et structure}{-10.0}{2}{3}{nextprimary!55}
      \ganttbar{S3 · Mapping et validation}{-11.0}{2}{4}{nextprimary!55}
      % ---- Sprint 4 : ingénierie des données ----
      \ganttbar{S4 · Nettoyage et normalisation}{-12.0}{3}{4}{nextsecondary!35}
      \ganttbar{S4 · Déduplication et qualité}{-13.0}{3}{4}{nextsecondary!35}
      \ganttbar{S4 · Persistance canonique}{-14.0}{3}{5}{nextsecondary!35}
      % ---- Sprint 5 : analytique ----
      \ganttbar{S5 · Variables RFM}{-15.0}{4}{5}{nextsecondary!60}
      \ganttbar{S5 · Segmentation K-Means}{-16.0}{4}{6}{nextsecondary!60}
      \ganttbar{S5 · Résultats consultables}{-17.0}{5}{6}{nextsecondary!60}
      % ---- Sprint 6 : analytique avancée ----
      \ganttbar{S6 · Churn Random Forest}{-18.0}{5}{6}{nextsecondary!85}
      \ganttbar{S6 · Explications SHAP}{-19.0}{5}{7}{nextsecondary!85}
      \ganttbar{S6 · Recommandations}{-20.0}{6}{7}{nextsecondary!85}
      \ganttbar{S6 · Dashboards analytiques}{-21.0}{6}{7}{nextsecondary!85}
      % ---- Sprint 7 : finalisation ----
      \ganttbar{S7 · Tests et corrections}{-22.0}{6}{7}{nexttwin!45}
      \ganttbar{S7 · Conteneurisation Docker}{-23.0}{6}{7}{nexttwin!45}
      \ganttbar{S7 · Stabilisation du workflow}{-24.0}{6}{7}{nexttwin!45}
      \ganttbar{S7 · Finalisation du rapport}{-25.0}{6}{7}{nexttwin!45}

      % Jalon de revue de Sprint
      \foreach \w in {1,...,7} {
        \node[diamond,fill=nexttwin,inner sep=1.6pt] at (\w,-26.4) {};
      }
      \node[font=\tiny,color=nextmuted,anchor=west] at (7.15,-26.4) {revue de Sprint};

      % Légende
      \node[anchor=west,font=\scriptsize] at (0,-28.6) {\textcolor{nexttwin!45}{\rule{0.5cm}{0.28cm}} Cadrage et finalisation\quad
        \textcolor{nextprimary!45}{\rule{0.5cm}{0.28cm}} Fondations et ingestion\quad
        \textcolor{nextsecondary!60}{\rule{0.5cm}{0.28cm}} Ingénierie et analytique des données};
    \end{tikzpicture}%
  }
  \caption{Diagramme de Gantt prévisionnel détaillé du projet sur sept semaines de Sprints}
  \label{fig:gantt}
\end{figure}

Ce diagramme est un planning prévisionnel : il matérialise l'enchaînement des tâches et leurs dépendances (l'ingestion précède la persistance canonique, qui précède l'analytique), sans préjuger des dates calendaires ni des durées réelles.

\subsection{Jalons de validation}

Les jalons de validation prévus sont : validation du cadrage et du modèle canonique, validation du pipeline d'import/mapping/qualité, validation de la persistance canonique, validation des analyses expérimentales, puis validation de l'intégration finale et du rapport.
% TODO: confirmer les dates et jalons réellement tenus.

\subsection{Répartition des tâches entre les membres de l'équipe}

Le projet est réalisé par \projectauthors{}. La répartition détaillée des tâches par Sprint est à consolider à partir du suivi de l'équipe.
% TODO: ajouter la répartition précise (frontend/backend/ML/documentation/tests) par membre.

\subsection{Vue d'ensemble du backlog}

Le backlog initial couvre les epics suivants : authentification et workspaces, import/profilage, mapping/validation/qualité, nettoyage et persistance canonique, segmentation RFM, prédiction du churn, recommandations, tableau de bord et documentation.
% TODO: ajouter le tableau de backlog détaillé (ID, user story, priorité, Sprint).

\subsection{Gestion des risques et suivi de l'avancement}

Les principaux risques identifiés concernent l'hétérogénéité des fichiers sources, la qualité insuffisante des données, les temps de traitement synchrones et le caractère expérimental des modèles ML. Le suivi repose sur des revues de Sprint, la validation des incréments et l'ajustement du backlog ; les difficultés effectivement rencontrées sont détaillées au chapitre Réalisation.

\section{Conclusion}

Ce chapitre a posé le contexte, la problématique, les objectifs, l'analyse de l'existant, la méthodologie et la planification du projet \projectname{}. Le chapitre suivant formalise les besoins et la modélisation UML de la solution.

% =====================================================================

\chapter{Analyse des Besoins et Modélisation UML}
% =====================================================================

\section{Introduction}

Cette analyse formalise les acteurs, les interactions et les entités métier de la solution. Les diagrammes distinguent le parcours d'import réellement disponible des traitements analytiques encore expérimentaux.

\section{Identification des acteurs}

Les profils ci-dessous sont des rôles métier. Dans l'API actuellement implémentée, les mutations d'import et la création d'analyses sont réservées aux rôles \texttt{OWNER} ou \texttt{ADMIN}; le rôle \texttt{MEMBER} dispose d'un accès en lecture.

\begin{table}[htbp]
  \centering
  \caption{Acteurs et responsabilités}
  \label{tab:acteurs}
  \begin{tabularx}{\textwidth}{@{}L{3.3cm}X@{}}
    \toprule
    \textbf{Acteur} & \textbf{Responsabilités principales} \\
    \midrule
    Utilisateur & S'inscrire, se connecter et accéder à un workspace. \\
    Owner / administrateur & Configurer le workspace et autoriser les opérations de modification. \\
    Analyste métier & Importer, mapper et valider les données avec le rôle API approprié. \\
    Équipe commerciale / membre & Consulter les données et résultats disponibles en lecture. \\
    \bottomrule
  \end{tabularx}
\end{table}

\section{Besoins fonctionnels}

\subsection{Définition}

Les besoins fonctionnels décrivent les services attendus de \projectname{} du point de vue des utilisateurs et des processus métier. Ils couvrent la gestion des accès, l'import et la préparation des données, l'analyse client et la restitution des résultats.

\subsection{Gestion des accès et des espaces de travail}

L'utilisateur doit pouvoir s'inscrire, s'authentifier, gérer son profil et accéder à un espace de travail. Les opérations sensibles d'import et d'analyse sont réservées aux rôles \texttt{OWNER} ou \texttt{ADMIN} ; le rôle \texttt{MEMBER} dispose d'un accès en lecture.

\subsection{Ingestion, mapping et validation des données}

La plateforme doit permettre de déposer un fichier CSV/XLSX, de profiler les colonnes, de proposer/confirmer un mapping vers le schéma canonique et de valider la structure avant traitement.

\subsection{Qualité, nettoyage et intégration canonique}

Le système doit mesurer la qualité des données, appliquer les règles de nettoyage/normalisation/déduplication, puis persister les enregistrements valides dans le modèle canonique de manière traçable.

\subsection{Analyse client, segmentation et prédiction du churn}

Le système doit calculer les variables RFM, segmenter les clients (K-Means) et estimer un score de churn (Random Forest) à titre expérimental, avec explicabilité disponible.

\subsection{Recommandations et tableau de bord}

La plateforme doit présenter des indicateurs, des segments, des scores de risque et des recommandations déterministes pour appuyer la décision commerciale.

\subsection{Administration et supervision}

L'administration couvre la gestion des membres/rôles du workspace, le suivi des imports/exécutions et la supervision des analyses. % TODO: préciser les écrans d'administration effectivement livrés.

Les tableaux suivants détaillent les user stories et cas d'utilisation associés.

\subsection*{User Stories détaillées}

Les user stories formalisent les besoins fonctionnels sous une forme agile, du point de vue des acteurs identifiés. Elles couvrent l'authentification, la gestion des workspaces et les trois phases du processus de traitement des données. Chaque story est assortie de critères d'acceptation vérifiables dans l'implémentation.

\begin{longtable}{@{}L{0.9cm}L{4.6cm}L{9.8cm}@{}}
  \caption{User stories et critères d'acceptation}
  \label{tab:user-stories}\\
  \toprule
  \textbf{ID} & \textbf{User story} & \textbf{Critères d'acceptation} \\
  \midrule
  \endfirsthead
  \toprule
  \textbf{ID} & \textbf{User story} & \textbf{Critères d'acceptation} \\
  \midrule
  \endhead
  \bottomrule
  \endfoot
  US-01 & En tant qu'utilisateur, je veux créer un compte et me connecter afin d'accéder à mon espace de travail. & L'inscription et la connexion retournent un jeton JWT valide; les identifiants incorrects sont rejetés; le mot de passe n'est jamais stocké en clair (hachage PBKDF2-SHA256). \\
  US-02 & En tant qu'utilisateur, je veux consulter et modifier mon profil afin de maintenir mes informations à jour. & Le profil affiche les informations du compte; la modification est persistée via \texttt{PATCH /auth/me}; la déconnexion invalide la session côté client. \\
  US-03 & En tant qu'administrateur, je veux créer et gérer des workspaces afin d'organiser les données par organisation. & La création et la liste des workspaces sont réservées aux utilisateurs authentifiés; chaque workspace porte ses membres et ses rôles. \\
  US-04 & En tant qu'analyste, je veux importer un fichier CSV ou Excel afin de lancer son traitement. & Le fichier est contrôlé (type, taille $\leq$ 25~Mo), conservé tel quel et rattaché à un lot d'import traçable dans le workspace. \\
  US-05 & En tant qu'analyste, je veux obtenir un profil automatique des colonnes afin de comprendre le dataset. & Le profilage produit types, statistiques, valeurs manquantes et suggestions de colonnes pour chaque feuille, sans action manuelle. \\
  US-06 & En tant qu'analyste, je veux confirmer le mapping des colonnes afin de garantir la correspondance avec le modèle canonique. & Le mapping proposé est modifiable avant confirmation; la confirmation est enregistrée avec une empreinte et conditionne les étapes suivantes. \\
  US-07 & En tant qu'analyste, je veux valider les données avant persistance afin d'éviter les erreurs. & Les champs requis, formats et unicité des mappings sont contrôlés; une validation invalide ou absente bloque le chargement canonique. \\
  US-08 & En tant qu'analyste, je veux un rapport de qualité des données afin d'identifier les anomalies. & Le rapport mesure complétude, unicité, validité et cohérence, avant et après préparation, avec les anomalies localisées. \\
  US-09 & En tant qu'analyste, je veux que les données soient nettoyées, normalisées et dédoublonnées afin d'obtenir un dataset fiable. & Le pipeline applique nettoyage, normalisation et dédoublonnage par feuille; chaque étape produit un rapport de comptage; les clients partageant un email sont signalés, jamais fusionnés. \\
  US-10 & En tant qu'analyste, je veux que les données préparées soient chargées dans le modèle canonique afin d'unifier les formats sources. & L'écriture dans \texttt{Customer}, \texttt{Order}, \texttt{OrderItem} et \texttt{Product} est transactionnelle et évite les doublons par identifiants externes. \\
  US-11 & En tant qu'analyste, je veux lancer une segmentation des clients afin d'identifier des groupes exploitables. & Un run d'analyse calcule les variables RFM et produit les segments K-Means; les résultats sont marqués comme expérimentaux. \\
  US-12 & En tant qu'utilisateur métier, je veux consulter le risque de churn et son explication afin de prioriser les actions. & Les scores de risque sont calculés par Random Forest; l'explication SHAP est disponible à la demande pour chaque prédiction; les résultats sont signalés comme non validés. \\
  US-13 & En tant qu'utilisateur métier, je veux recevoir des recommandations priorisées afin de guider mes actions. & Les recommandations issues des règles métier affichent type et priorité; elles peuvent être acceptées, ignorées ou clôturées via l'API. \\
  US-14 & En tant qu'utilisateur, je veux suivre l'avancement du workflow et reprendre un traitement interrompu afin de ne perdre aucun travail. & L'interface affiche l'état de chaque étape; une exécution interrompue peut être reprise ou relancée via l'endpoint de redémarrage dédié. \\
\end{longtable}

Ces stories recoupent le catalogue des cas d'utilisation de la section suivante : US-01 à US-03 correspondent à UC-01, UC-02, UC-11 et UC-12; US-04 à US-10 couvrent UC-03 à UC-05 et la phase d'ingénierie; US-11 à US-14 couvrent UC-06 à UC-10 et le suivi du workflow.

\section{Besoins non fonctionnels}

\subsection{Définition}

Les besoins non fonctionnels précisent les qualités attendues du système, indépendamment des fonctionnalités métier.

\subsection{Performance}

Les traitements d'import et d'analyse doivent s'exécuter de manière maîtrisée sur des fichiers hétérogènes ; le pipeline ETL est instrumenté (états, heartbeat, artefacts) pour suivre l'avancement et éviter les exécutions concurrentes.

\subsection{Disponibilité et résilience}

Les exécutions d'import disposent d'un mécanisme de verrou/heartbeat et de reprise/redémarrage afin de limiter les blocages en cas d'interruption de traitement.

\subsection{Sécurité}

L'accès à l'API est protégé par authentification JWT et contrôle d'accès par workspace/rôle (RBAC) ; les opérations sensibles sont réservées aux rôles autorisés.

\subsection{Traçabilité et observabilité des traitements}

Les imports, mappings, exécutions ETL, rapports de qualité et résultats d'analyse sont conservés avec leurs métadonnées afin d'assurer l'auditabilité du parcours de traitement.

\subsection{Maintenabilité et évolutivité}

L'architecture est organisée en modules métier (ingestion, data engineering, canonical data, intelligence client, BI) et en couches frontend/backend séparées, facilitant l'évolution du système.

\subsection{Fiabilité et explicabilité des modèles IA}

Les résultats ML sont marqués comme expérimentaux ; la segmentation/churn est accompagnée de métriques (silhouette, évaluation) et d'une explicabilité SHAP pour les prédictions.

\subsection{Synthèse}

Les exigences non fonctionnelles prioritaires de \projectname{} portent sur la sécurité d'accès, la traçabilité des traitements, la qualité des données avant persistance, la maintenabilité modulaire et la transparence des résultats analytiques.

\section{Modélisation UML}

\subsection{Présentation}

Cette section regroupe les diagrammes UML utilisés pour représenter les cas d'utilisation, les interactions et la structure des données de \projectname{}.

\subsection{Diagramme de cas d'utilisation}

\begin{figure}[htbp]
  \centering
  \resizebox{\textwidth}{!}{%
    \begin{tikzpicture}[x=1cm,y=1cm]
      \node[actor] (guest) at (0,5.4) {Visiteur};
      \node[actor] (member) at (0,2.4) {Membre du workspace};
      \node[actor] (admin) at (0,-3.4) {Owner / Admin};

      % Cas d'utilisation liés à l'authentification et à la session
      \node[usecase] (register) at (8.5,5.4) {S'inscrire};
      \node[usecase] (login) at (8.5,4.3) {Se connecter};
      \node[usecase] (read) at (8.5,2.4) {Consulter les imports et résultats};
      \node[usecase] (profileuc) at (8.5,1.3) {Consulter et modifier son profil};
      \node[usecase] (logout) at (8.5,0.2) {Se déconnecter};

      % Cas d'utilisation métier réservés aux rôles élevés
      \node[usecase] (upload) at (8.5,-1.1) {Importer CSV ou XLSX};
      \node[usecase] (profile) at (8.5,-2.2) {Profiler et consulter le mapping};
      \node[usecase] (confirm) at (8.5,-3.3) {Confirmer le mapping};
      \node[usecase] (validate) at (8.5,-4.4) {Valider et mesurer la qualité};
      \node[usecase] (persist) at (8.5,-5.5) {Persister les données canoniques};
      \node[usecase] (analyze) at (8.5,-6.6) {Lancer une analyse expérimentale};

      % Cas d'utilisation central d'authentification
      \node[usecase] (authuc) at (14.2,-0.7) {S'authentifier\\(jeton JWT)};

      \draw[rel] (guest.east) -- (register.west);
      \draw[rel] (guest.east) -- (login.west);
      \draw[rel] (member.east) -- (read.west);
      \draw[rel] (member.east) -- (profileuc.west);
      \draw[rel] (member.east) -- (logout.west);
      \draw[rel] (admin.east) -- (read.west);
      \draw[rel] (admin.east) -- (profileuc.west);
      \draw[rel] (admin.east) -- (logout.west);
      \draw[rel] (admin.east) -- (upload.west);
      \draw[rel] (admin.east) -- (profile.west);
      \draw[rel] (admin.east) -- (confirm.west);
      \draw[rel] (admin.east) -- (validate.west);
      \draw[rel] (admin.east) -- (persist.west);
      \draw[rel] (admin.east) -- (analyze.west);

      % Relation «include» : chaque action métier inclut l'authentification
      \draw[dashed,draw=nexttwin] (read.east) -- node[font=\tiny,sloped,above]{«include»} (authuc.west);
      \draw[dashed,draw=nexttwin] (profileuc.east) -- node[font=\tiny,sloped,above]{«include»} (authuc.west);
      \draw[dashed,draw=nexttwin] (logout.east) -- node[font=\tiny,sloped,above]{«include»} (authuc.west);
      \draw[dashed,draw=nexttwin] (upload.east) -- node[font=\tiny,sloped,above]{«include»} (authuc.west);
      \draw[dashed,draw=nexttwin] (profile.east) -- node[font=\tiny,sloped,above]{«include»} (authuc.west);
      \draw[dashed,draw=nexttwin] (confirm.east) -- node[font=\tiny,sloped,above]{«include»} (authuc.west);
      \draw[dashed,draw=nexttwin] (validate.east) -- node[font=\tiny,sloped,above]{«include»} (authuc.west);
      \draw[dashed,draw=nexttwin] (persist.east) -- node[font=\tiny,sloped,above]{«include»} (authuc.west);
      \draw[dashed,draw=nexttwin] (analyze.east) -- node[font=\tiny,sloped,above]{«include»} (authuc.west);
    \end{tikzpicture}%
  }
  \caption{Diagramme de cas d'utilisation global : chaque action métier inclut l'authentification}
  \label{fig:use-cases}
\end{figure}

Dans ce diagramme, l'authentification est modélisée par le cas d'utilisation central \og S'authentifier \fg, relié par une relation \og include \fg à chacun des cas métier : toute action autre que l'inscription et la consultation publique suppose une session authentifiée par jeton JWT. Les opérations de modification (import, mapping, validation, persistance et analyse) sont en outre réservées aux rôles \texttt{OWNER} et \texttt{ADMIN}, tandis que le rôle \texttt{MEMBER} se limite à la consultation et à la gestion de son profil.

\subsection{Catalogue des cas d'utilisation}

Ce catalogue décrit le périmètre métier visé, et non l'état de chaque écran. Le parcours d'import est câblé de bout en bout; les routes analytiques existent côté backend mais leurs résultats sont expérimentaux, et plusieurs pages frontend restent des espaces réservés. Les cas UC-01, UC-11 et UC-12 relèvent de la session et de l'authentification; tous les autres cas d'utilisation exigent une session authentifiée, et les opérations de modification sont en outre réservées aux rôles \texttt{OWNER} et \texttt{ADMIN}.

\begin{longtable}{@{}L{1.5cm}L{4.8cm}L{3.2cm}L{5.2cm}@{}}
  \caption{Catalogue des cas d'utilisation}
  \label{tab:catalogue-uc}\\
  \toprule
  \textbf{ID} & \textbf{Cas d'utilisation} & \textbf{Acteur principal} & \textbf{Objectif} \\
  \midrule
  \endfirsthead
  \toprule
  \textbf{ID} & \textbf{Cas d'utilisation} & \textbf{Acteur principal} & \textbf{Objectif} \\
  \midrule
  \endhead
  \bottomrule
  \endfoot
  UC-01 & S'inscrire et se connecter & Utilisateur & Accéder à son espace de travail de manière sécurisée. \\
  UC-02 & Créer et gérer un workspace & Owner / Admin & Organiser les données et les utilisateurs par espace. \\
  UC-03 & Importer un dataset & Analyste métier & Ajouter un fichier CSV ou Excel à traiter. \\
  UC-04 & Mapper et valider les colonnes & Analyste métier & Associer les colonnes source aux champs canoniques. \\
  UC-05 & Consulter la qualité des données & Analyste métier & Identifier les anomalies avant analyse. \\
  UC-06 & Explorer les clients et les analyses & Équipe commerciale & Comprendre les comportements et les indicateurs. \\
  UC-07 & Lancer une segmentation & Analyste métier & Regrouper les clients en segments exploitables. \\
  UC-08 & Consulter les prédictions de churn & Équipe commerciale & Identifier les clients à risque de départ. \\
  UC-09 & Consulter les recommandations & Équipe commerciale & Prioriser les actions commerciales. \\
  UC-10 & Piloter une recommandation & Équipe commerciale & Accepter, ignorer ou terminer une action proposée. \\
  UC-11 & Consulter et modifier son profil & Utilisateur & Accéder à ses informations personnelles et les mettre à jour. \\
  UC-12 & Se déconnecter & Utilisateur & Mettre fin à la session de manière sécurisée. \\
\end{longtable}

\subsection{Scénarios détaillés}

\begin{longtable}{@{}L{1.4cm}L{3.8cm}L{4.8cm}L{4.6cm}@{}}
  \caption{Scénarios nominaux des cas d'utilisation principaux}
  \label{tab:scenarios-uc}\\
  \toprule
  \textbf{ID} & \textbf{Préconditions} & \textbf{Scénario nominal} & \textbf{Postconditions} \\
  \midrule
  \endfirsthead
  \toprule
  \textbf{ID} & \textbf{Préconditions} & \textbf{Scénario nominal} & \textbf{Postconditions} \\
  \midrule
  \endhead
  \bottomrule
  \endfoot
  UC-01 & L'utilisateur possède un compte ou doit s'inscrire. & L'utilisateur saisit ses identifiants, le système vérifie les informations et ouvre la session. & L'utilisateur est authentifié et accède à son workspace. \\
  UC-03 & L'utilisateur est authentifié et possède les droits d'import. & Il sélectionne un fichier CSV ou Excel, le système vérifie l'extension, la taille et la lisibilité, puis crée un batch d'import. & Le fichier est conservé et un import traçable est créé. \\
  UC-04 & Un import est en cours et le profilage est disponible. & Le système propose un mapping, l'utilisateur confirme ou corrige les correspondances, puis lance la validation. & Le mapping est enregistré et les données sont validées. \\
  UC-05 & Le mapping est confirmé. & Le système calcule les indicateurs de complétude, unicité, validité et cohérence, puis affiche les anomalies. & Un rapport de qualité est disponible pour l'import. \\
  UC-07 & Les données normalisées sont disponibles. & L'utilisateur lance une analyse, le système calcule les variables RFM et exécute K-Means. & Les segments et profils sont enregistrés et consultables. \\
  UC-08 & Un modèle de churn est disponible. & Le système calcule les probabilités de churn et les explique avec SHAP. & Les clients à risque sont identifiés et visualisables. \\
  UC-09 & Les analyses et prédictions sont disponibles. & Le système applique les règles métier et affiche les recommandations avec leur priorité. & L'équipe commerciale dispose d'actions priorisées. \\
  UC-11 & L'utilisateur est authentifié. & Il ouvre son profil, consulte ses informations et soumet les modifications éventuelles. & Les informations personnelles sont mises à jour et confirmées. \\
  UC-12 & L'utilisateur dispose d'une session active. & Il déclenche la déconnexion, le client supprime le jeton et les données de session locales. & La session est terminée et l'accès aux pages protégées est bloqué. \\
\end{longtable}

% =====================================================================
\subsection{Diagrammes de séquence}
% =====================================================================

\subsubsection{Rôle des diagrammes de séquence}

Les diagrammes de séquence représentent l'ordre chronologique des interactions entre les acteurs et les composants du système. Ils permettent de vérifier que les responsabilités sont correctement réparties entre l'interface, l'API, les services métier et les traitements de données.

\subsubsection{Interactions couvertes}

\begin{table}[htbp]
  \centering
  \caption{Principaux diagrammes de séquence du projet}
  \label{tab:liste-sequences}
  \begin{tabularx}{\textwidth}{@{}L{4.5cm}X@{}}
    \toprule
    \textbf{Diagramme} & \textbf{Objectif} \\
    \midrule
    Importation, validation et persistance & Décrire le fichier depuis le téléversement jusqu'au chargement canonique. \\
    Exécution d'une analyse & Montrer le calcul RFM, la segmentation et le churn expérimental. \\
    Consultation des résultats & Décrire la lecture des KPI et des résultats exposés par l'API. \\
    \bottomrule
  \end{tabularx}
\end{table}

\subsubsection{Import, validation et persistance}

\begin{figure}[htbp]
  \centering
  \resizebox{\textwidth}{!}{%
    \begin{tikzpicture}[x=1cm,y=1cm]
      \node[actor] (u) at (0,0) {Utilisateur};
      \node[actor] (ui) at (3,0) {Interface React};
      \node[actor] (api) at (6,0) {API FastAPI};
      \node[actor] (svc) at (9,0) {Services import et ETL};
      \node[actor] (fs) at (12,0) {Stockage local};
      \node[actor] (db) at (15,0) {PostgreSQL};

      \foreach \x in {0,3,6,9,12,15} {
        \draw[dashed, gray!55] (\x,-0.55) -- (\x,-15.0);
      }

      \draw[msg] (0,-1.0) -- node[above,font=\tiny]{Choisir CSV/XLSX} (3,-1.0);
      \draw[msg] (3,-1.9) -- node[above,font=\tiny]{POST /imports} (6,-1.9);
      \draw[msg] (6,-2.8) -- node[above,font=\tiny,text width=2.7cm,align=center]{Vérifier workspace et rôle} (9,-2.8);
      \draw[msg] (9,-3.7) -- node[above,font=\tiny,text width=2.7cm,align=center]{Contrôler et stocker l'original} (12,-3.7);
      \draw[msg] (9,-4.6) -- node[above,font=\tiny,text width=2.7cm,align=center]{Créer batch, source et exécution} (15,-4.6);
      \draw[ret] (6,-5.5) -- node[below,font=\tiny]{201, état PENDING} (3,-5.5);
      \draw[msg] (3,-6.4) -- node[above,font=\tiny]{POST /run} (6,-6.4);
      \draw[msg] (6,-7.3) -- node[above,font=\tiny]{Exécuter les étapes synchrones} (9,-7.3);
      \draw[msg] (9,-8.2) -- node[above,font=\tiny]{Extraire CSV/XLSX} (12,-8.2);
      \draw[msg] (9,-9.1) -- node[above,font=\tiny]{Enregistrer Parquet par feuille} (12,-9.1);
      \draw[ret] (6,-10.0) -- node[below,font=\tiny]{Profil et état AWAITING\_MAPPING} (3,-10.0);
      \draw[msg] (3,-10.9) -- node[above,font=\tiny]{PUT /mapping puis POST /validate} (6,-10.9);
      \draw[msg] (6,-11.8) -- node[above,font=\tiny]{Confirmer mapping et contrôler les données} (9,-11.8);
      \draw[msg] (3,-12.7) -- node[above,font=\tiny]{POST /clean après validation réussie} (6,-12.7);
      \draw[msg] (9,-13.6) -- node[above,font=\tiny]{Préparer puis charger le modèle canonique} (15,-13.6);
      \draw[ret] (6,-14.5) -- node[below,font=\tiny]{Rapports et état COMPLETED} (3,-14.5);
    \end{tikzpicture}%
  }
  \caption{Séquence réelle d'import, validation et persistance synchrone}
  \label{fig:sequence-import}
\end{figure}

\subsubsection{Exécution d'une analyse expérimentale}

\begin{figure}[htbp]
  \centering
  \resizebox{\textwidth}{!}{%
    \begin{tikzpicture}[x=1cm,y=1cm]
      \node[actor] (u) at (0,0) {Administrateur};
      \node[actor] (api) at (3.5,0) {API analytics};
      \node[actor] (service) at (7,0) {Service analytique};
      \node[actor] (db) at (10.5,0) {PostgreSQL};
      \node[actor] (ml) at (14,0) {Scikit-learn};
      \foreach \x in {0,3.5,7,10.5,14} {
        \draw[dashed, gray!55] (\x,-0.55) -- (\x,-7.0);
      }
      \draw[msg] (0,-1.0) -- node[above,font=\tiny]{POST /analytics/runs} (3.5,-1.0);
      \draw[msg] (3.5,-1.9) -- node[above,font=\tiny]{Créer AnalysisRun} (7,-1.9);
      \draw[msg] (7,-2.8) -- node[above,font=\tiny]{Lire clients et commandes} (10.5,-2.8);
      \draw[msg] (7,-3.7) -- node[above,font=\tiny]{Calculer RFM et snapshots} (10.5,-3.7);
      \draw[msg] (7,-4.6) -- node[above,font=\tiny]{Segmenter et entraîner le churn} (14,-4.6);
      \draw[msg] (7,-5.5) -- node[above,font=\tiny]{Enregistrer résultats et recommandations} (10.5,-5.5);
      \draw[ret] (3.5,-6.4) -- node[below,font=\tiny]{Résultat marqué expérimental} (0,-6.4);
    \end{tikzpicture}%
  }
  \caption{Séquence synchrone d'une analyse analytique expérimentale}
  \label{fig:sequence-ml}
\end{figure}

L'explication SHAP est calculée à la demande à partir du modèle sauvegardé. Les sorties analytiques sont explicitement marquées comme expérimentales et non validées; elles ne doivent pas être présentées comme des performances prédictives garanties.

\begin{figure}[htbp]
  \centering
  \resizebox{\textwidth}{!}{%
    \begin{tikzpicture}[x=1cm,y=1cm]
      \node[actor] (u) at (0,0) {Utilisateur};
      \node[actor] (ui) at (4,0) {Interface};
      \node[actor] (api) at (8,0) {API REST};
      \node[actor] (db) at (12,0) {PostgreSQL};
      \foreach \x in {0,4,8,12} {
        \draw[dashed, gray!55] (\x,-0.55) -- (\x,-4.5);
      }
      \draw[msg] (0,-1.0) -- node[above,font=\tiny]{Demander les résultats} (4,-1.0);
      \draw[msg] (4,-2.0) -- node[above,font=\tiny]{GET /analytics/dashboard, /segments ou /churn} (8,-2.0);
      \draw[msg] (8,-3.0) -- node[above,font=\tiny]{Lire les résultats du workspace} (12,-3.0);
      \draw[ret] (8,-4.0) -- node[below,font=\tiny]{KPI et résultats disponibles} (4,-4.0);
    \end{tikzpicture}%
  }
  \caption{Consultation des résultats analytiques exposés par l'API}
  \label{fig:sequence-recommandations}
\end{figure}

% =====================================================================
\subsection{Diagramme de classes}
% =====================================================================

\subsubsection{Rôle du diagramme de classes}

Le diagramme présente les entités persistées réellement définies dans le backend. Chaque classe est dessinée en deux compartiments : le nom, puis une sélection de ses attributs. Les marqueurs \textbf{PK} et \textbf{FK} indiquent les clés primaires et étrangères; les multiplicités inscrites aux extrémités des associations donnent les cardinalités. Les méthodes ne sont pas détaillées, car ces classes représentent le modèle de données.

\subsubsection{Schéma UML du périmètre, des imports et de leur exécution}

\begin{figure}[htbp]
  \centering
  \resizebox{\textwidth}{!}{%
  \begin{tikzpicture}[x=1cm,y=1cm]
    \node[umlclass] (user) at (0,0) {\textbf{User}\nodepart{second}
      PK id: UUID\\email: string\\password\_hash: string\\name: string?};
    \node[umlclass] (member) at (4.6,0) {\textbf{WorkspaceMember}\nodepart{second}
      PK id: UUID\\FK user\_id\\FK workspace\_id\\role: string};
    \node[umlclass] (workspace) at (9.2,0) {\textbf{Workspace}\nodepart{second}
      PK id: UUID\\name: string\\created\_at\\updated\_at};

    \node[umlclass] (batch) at (9.2,-4) {\textbf{ImportBatch}\nodepart{second}
      PK id: UUID\\FK workspace\_id\\name: string\\status: string};
    \node[umlclass] (source) at (2.3,-8.2) {\textbf{SourceFile}\nodepart{second}
      PK id: UUID\\FK import\_batch\_id\\original\_name\\size\_bytes: integer};
    \node[umlclass] (mapping) at (6.9,-8.2) {\textbf{MappingConfig}\nodepart{second}
      PK id: UUID\\FK import\_batch\_id\\mapping: JSON\\confirmed: boolean};
    \node[umlclass] (execution) at (11.5,-8.2) {\textbf{ETLExecution}\nodepart{second}
      PK id: UUID\\FK import\_batch\_id\\FK workspace\_id\\state: string\\reports: JSON};

    \draw[umlrel] (user.east) -- node[umlcard,pos=0.15,above]{1} node[umlcard,pos=0.85,above]{0..*} (member.west);
    \draw[umlrel] (workspace.west) -- node[umlcard,pos=0.15,above]{1} node[umlcard,pos=0.85,above]{0..*} (member.east);
    \draw[umlrel] (workspace.south) -- node[umlcard,pos=0.18,right]{1} node[umlcard,pos=0.82,right]{0..*} (batch.north);
    \draw[umlrel] (batch.south west) -- node[umlcard,pos=0.12,above]{1} node[umlcard,pos=0.86,above]{0..*} (source.north east);
    \draw[umlrel] (batch.south) -- node[umlcard,pos=0.15,left]{1} node[umlcard,pos=0.85,left]{0..*} (mapping.north);
    \draw[umlrel] (batch.south east) -- node[umlcard,pos=0.12,above]{1} node[umlcard,pos=0.86,above]{0..*} (execution.north west);
  \end{tikzpicture}%
  }
  \caption{Entités de la plateforme et du cycle de vie des imports}
  \label{fig:classes-import}
\end{figure}

\subsubsection{Schéma UML du modèle CRM canonique}

\begin{figure}[htbp]
  \centering
  \resizebox{\textwidth}{!}{%
  \begin{tikzpicture}[x=1cm,y=1cm]
    \node[umlclass] (customer) at (0,0) {\textbf{Customer}\nodepart{second}
      PK id: UUID\\FK workspace\_id\\external\_id\\name, email, phone};
    \node[umlclass] (order) at (4.5,0) {\textbf{Order}\nodepart{second}
      PK id: UUID\\FK workspace\_id\\FK customer\_id\\order\_date\\total\_amount};
    \node[umlclass] (item) at (9,0) {\textbf{OrderItem}\nodepart{second}
      PK id: UUID\\FK order\_id\\FK product\_id?\\quantity\\unit\_price, line\_total};
    \node[umlclass] (product) at (13.5,0) {\textbf{Product}\nodepart{second}
      PK id: UUID\\FK workspace\_id\\external\_id\\sku, name, category\\unit\_price};

    \draw[umlrel] (customer.east) -- node[umlcard,pos=0.15,above]{1} node[umlcard,pos=0.85,above]{0..*} (order.west);
    \draw[umlrel] (order.east) -- node[umlcard,pos=0.15,above]{1} node[umlcard,pos=0.85,above]{0..*} (item.west);
    \draw[umlrel] (item.east) -- node[umlcard,pos=0.15,above]{0..*} node[umlcard,pos=0.85,above]{0..1} (product.west);
  \end{tikzpicture}%
  }
  \caption{Entités du modèle CRM canonique}
  \label{fig:classes-canonical}
\end{figure}

\subsubsection{Schéma UML des analyses et des recommandations}

\begin{figure}[htbp]
  \centering
  \resizebox{\textwidth}{!}{%
  \begin{tikzpicture}[x=1cm,y=1cm]
    \node[umlclass] (customer) at (0,0) {\textbf{Customer}\nodepart{second}
      PK id: UUID\\FK workspace\_id\\external\_id\\name, email};
    \node[umlclass] (analysis) at (12,0) {\textbf{AnalysisRun}\nodepart{second}
      PK id: UUID\\FK workspace\_id\\status, configuration\\experimental: boolean\\evaluation\_status};

    \node[umlclass] (features) at (0,-4) {\textbf{CustomerFeatureSnapshot}\nodepart{second}
      PK id: UUID\\FK analysis\_run\_id\\FK customer\_id\\recency, frequency\\monetary};
    \node[umlclass] (segment) at (4,-4) {\textbf{CustomerSegment}\nodepart{second}
      PK id: UUID\\FK analysis\_run\_id\\FK customer\_id\\cluster, label};
    \node[umlclass] (prediction) at (8,-4) {\textbf{CustomerPrediction}\nodepart{second}
      PK id: UUID\\FK analysis\_run\_id\\FK customer\_id\\probability\\risk\_level};
    \node[umlclass] (recommendation) at (12,-4) {\textbf{Recommendation}\nodepart{second}
      PK id: UUID\\FK customer\_id\\FK analysis\_run\_id?\\type, priority\\status};

    \node[umlclass] (explanation) at (8,-8) {\textbf{PredictionExplanation}\nodepart{second}
      PK id: UUID\\FK prediction\_id (unique)\\contributions: JSON};

    \draw[umlrel] (customer.south) -- node[umlcard,pos=0.18,left]{1} node[umlcard,pos=0.82,left]{0..*} (features.north);
    \draw[umlrel] (customer.south east) -- node[umlcard,pos=0.12,above]{1} node[umlcard,pos=0.9,above]{0..*} (segment.north west);
    \draw[umlrel] (customer.south east) -- node[umlcard,pos=0.12,above]{1} node[umlcard,pos=0.9,above]{0..*} (prediction.north west);
    \draw[umlrel] (customer.south east) -- node[umlcard,pos=0.12,above]{1} node[umlcard,pos=0.9,above]{0..*} (recommendation.north west);

    \draw[umlrel] (analysis.south west) -- node[umlcard,pos=0.1,above]{1} node[umlcard,pos=0.86,above]{0..*} (features.north east);
    \draw[umlrel] (analysis.south west) -- node[umlcard,pos=0.12,above]{1} node[umlcard,pos=0.9,above]{0..*} (segment.north east);
    \draw[umlrel] (analysis.south) -- node[umlcard,pos=0.18,right]{1} node[umlcard,pos=0.82,right]{0..*} (prediction.north);
    \draw[umlrel] (analysis.south) -- node[umlcard,pos=0.16,right]{0..1} node[umlcard,pos=0.84,right]{0..*} (recommendation.north);
    \draw[umlrel] (prediction.south) -- node[umlcard,pos=0.18,left]{1} node[umlcard,pos=0.82,left]{0..1} (explanation.north);
  \end{tikzpicture}%
  }
  \caption{Entités d'analyse client, de prédiction et de recommandation}
  \label{fig:classes-analytics}
\end{figure}

% =====================================================================

\section{Synthèse de la modélisation}

La modélisation UML confirme la séparation entre gestion des accès, pipeline d'import, modèle canonique CRM et modules d'analyse. Elle sert de référence pour l'implémentation présentée au chapitre suivant.

\section{Conclusion}

Ce chapitre a identifié les acteurs, les besoins fonctionnels/non fonctionnels et les vues UML principales de \projectname{}. Ces éléments cadrent les choix de réalisation décrits dans le chapitre suivant.


\chapter{Réalisation}
% =====================================================================

\section{Introduction}

Ce chapitre présente la réalisation concrète de \projectname{}. Il décrit l'environnement de développement et les outils effectivement utilisés, l'architecture technique et applicative mise en place, puis le fonctionnement du processus de traitement des données tel qu'implémenté dans le code. Les interfaces obtenues sont illustrées par des captures d'écran, et les principales difficultés rencontrées ainsi que les solutions retenues sont exposées.

La présentation distingue systématiquement les fonctionnalités implémentées et testables des traitements analytiques encore expérimentaux, conformément à l'état réel du projet.

% =====================================================================
\section{Architecture du projet}

Cette section présente l'organisation globale de la solution, puis détaille les choix applicatifs et techniques.

\subsection{Vue d'ensemble applicative}

\projectname{} est une application web full-stack organisée autour d'un espace de travail (workspace) par organisation cliente. L'interface React communique avec l'API FastAPI, qui orchestre à la fois le pipeline de traitement des fichiers et les traitements analytiques. Les données métier sont persistées dans PostgreSQL tandis que les fichiers sources, les données intermédiaires et les artefacts de calcul sont conservés sur le système de fichiers de l'application.

La figure~\ref{fig:architecture-globale} présente les principaux composants et leurs échanges.

\begin{figure}[htbp]
  \centering
  \resizebox{\textwidth}{!}{%
    \begin{tikzpicture}[x=1cm,y=1cm]
      \node[actor,text width=3cm] (user) at (0,0) {Utilisateur\\(analyste, commercial,\\administrateur)};
      \node[stage,text width=3.4cm] (ui) at (4.6,0) {\textbf{Interface web}\\SPA React 19 + TypeScript\\Vite, React Router};
      \node[stage,text width=3.4cm] (api) at (9.6,0) {\textbf{API FastAPI}\\JWT, workspaces,\\orchestration ETL et analytique};
      \node[stage,text width=3.4cm] (pipeline) at (14.6,1.3) {\textbf{Pipeline de traitement}\\extraction, profilage, mapping,\\validation, qualité, préparation};
      \node[stage,text width=3.4cm] (ml) at (14.6,-1.3) {\textbf{Modules analytiques}\\RFM, K-Means, churn,\\SHAP, recommandations};
      \node[stage,text width=3.2cm] (pg) at (19.2,1.3) {\textbf{PostgreSQL}\\imports, exécutions,\\modèle canonique, analyses};
      \node[stage,text width=3.2cm] (fs) at (19.2,-1.3) {\textbf{Stockage fichiers}\\originaux, Parquet,\\modèles joblib};

      \draw[msg] (user.east) -- node[above,font=\scriptsize]{HTTPS} (ui.west);
      \draw[msg] (ui.east) -- node[above,font=\scriptsize]{REST / JSON} (api.west);
      \draw[msg] (api.north east) -- node[above,font=\scriptsize,sloped]{étapes} (pipeline.west);
      \draw[msg] (api.south east) -- node[below,font=\scriptsize,sloped]{analyses} (ml.west);
      \draw[msg] (pipeline.east) -- node[above,font=\scriptsize]{transactions} (pg.west);
      \draw[msg] (pipeline.south east) -- node[right,font=\scriptsize]{artefacts} (fs.north west);
      \draw[msg] (ml.east) -- node[below,font=\scriptsize]{résultats} (pg.south west);
      \draw[msg] (ml.south east) -- node[right,font=\scriptsize]{modèles} (fs.north);
    \end{tikzpicture}%
  }
  \caption{Architecture globale de \projectname{}}
  \label{fig:architecture-globale}
\end{figure}

L'utilisateur interagit avec une interface web unique qui couvre l'authentification, la gestion des workspaces et le parcours complet d'import. L'API FastAPI constitue le point d'entrée unique : elle authentifie chaque requête, vérifie les droits dans le workspace concerné, puis délègue le traitement au pipeline ou aux modules analytiques. Les résultats sont ensuite relus par l'interface sous forme d'états d'étapes, de rapports et d'indicateurs.

% =====================================================================

\subsection{Architecture applicative et technique}

\subsubsection{Architecture frontend}

L'interface est une application monopage (SPA) développée avec React 19 et TypeScript, bundlée par Vite et routée par React Router. Le code est organisé par modules fonctionnels : authentification et profil, tableau de bord workspace, import de données, et emplacements réservés pour les futurs modules analytiques.

Le parcours d'import est porté par la page \texttt{ImportWorkspace}, qui structure le traitement en trois phases et treize étapes guidées :

\begin{itemize}
  \item \textbf{Data Ingestion :} File Import \& Extraction, Data Profiling, Schema \& Column Mapping, Data Validation ;
  \item \textbf{Data Engineering :} Data Quality Assessment, Data Cleaning, Data Normalization \& Deduplication, Canonical Data Integration ;
  \item \textbf{Data Intelligence :} Customer Segmentation, Churn Prediction, Explainable AI, AI Recommendations, Customer Intelligence Dashboard.
\end{itemize}

Chaque étape affiche son état (en attente, en cours, terminée, en erreur ou action requise), les résultats intermédiaires lorsqu'ils existent, et une barre de navigation persistante récapitulant l'avancement. Un mécanisme de lecture guidée (playback) rejoue les étapes déjà réalisées afin de présenter la progression de façon séquentielle. Les appels API sont regroupés dans une couche de service par domaine (import, intelligence, session), ce qui isole les composants de la logique réseau. Les états de chargement, de succès et d'erreur sont gérés explicitement, avec des messages dédiés et des actions de reprise (par exemple le redémarrage du workflow).

\subsubsection{Architecture backend}

Le backend FastAPI est un monolithe modulaire. Les routes sont regroupées par domaine dans \texttt{app/api/v1} : \texttt{auth} (inscription, connexion, profil), \texttt{workspaces} (création et paramètres de préparation), \texttt{imports} (cycle de vie complet des imports) et \texttt{analytics} / \texttt{recommendations} (analyses et actions recommandées).

La logique métier est organisée en modules métier sous \texttt{app/modules} :

\begin{itemize}
  \item \texttt{platform} : identité, utilisateurs, workspaces et appartenances ;
  \item \texttt{data\_ingestion} : dépôt de fichiers, extraction, profilage, détection de schéma, mapping de colonnes et validation d'import ;
  \item \texttt{data\_engineering} : nettoyage, normalisation, dédoublonnage, préparation et qualité ;
  \item \texttt{canonical\_data} : modèle métier canonique et persistance transactionnelle ;
  \item \texttt{customer\_intelligence} : agrégation, variables RFM et services analytiques ;
  \item \texttt{machine\_learning} : segmentation, prédiction de churn, évaluation, registre de modèles et explicabilité SHAP ;
  \item \texttt{business\_intelligence} : KPI, tableaux de bord et recommandations.
\end{itemize}

Le pipeline d'exécution des imports est implémenté de façon synchrone dans \texttt{app/etl/pipeline.py}. Chaque exécution est marquée par un jeton de traitement et un battement de c\oe ur (heartbeat) horodaté : une exécution n'est considérée comme active que si son heartbeat est récent, ce qui permet de reprendre ou de relancer un traitement interrompu sans conflit. Les validations d'entrée reposent sur Pydantic, et les erreurs sont traduites en codes HTTP explicites.

\subsubsection{Architecture des données et persistance}

Les données traversent plusieurs supports successifs, du fichier brut aux indicateurs analytiques. Le tableau~\ref{tab:supports-stockage} récapitule ces supports et leur rôle.

\begin{table}[htbp]
  \centering
  \caption{Supports de stockage et rôle dans le traitement}
  \label{tab:supports-stockage}
  \begin{tabularx}{\textwidth}{@{}L{3.6cm}X@{}}
    \toprule
    \textbf{Support} & \textbf{Rôle} \\
    \midrule
    Fichier source & Conservation du CSV ou classeur Excel original, inchangé, rattaché à l'import. \\
    Parquet intermédiaire & Données extraites par feuille, conservées pour le profilage et les étapes suivantes sans relire le fichier source. \\
    Artefacts locaux & Rapports de profilage, de validation, de qualité, datasets préparés et modèles sérialisés (joblib). \\
    PostgreSQL & État des imports et exécutions, configuration de mapping, entités canoniques et résultats analytiques. \\
    \bottomrule
  \end{tabularx}
\end{table}

Côté base de données, le modèle comprend les entités de périmètre et d'exécution (\texttt{User}, \texttt{Workspace}, \texttt{WorkspaceMember}, \texttt{ImportBatch}, \texttt{SourceFile}, \texttt{MappingConfig}, \texttt{ETLExecution}), les entités canoniques (\texttt{Customer}, \texttt{Product}, \texttt{Order}, \texttt{OrderItem}) et les entités analytiques (\texttt{AnalysisRun}, \texttt{CustomerFeatureSnapshot}, \texttt{CustomerSegment}, \texttt{CustomerPrediction}, \texttt{PredictionExplanation}, \texttt{Recommendation}). Toutes portent un rattachement au workspace, ce qui garantit l'isolation des données entre organisations.

Le pipeline de traitement enchaîne les étapes suivantes, telles qu'implémentées : réception et contrôle du fichier, extraction vers Parquet, profilage, attente de confirmation humaine du mapping, validation, contrôle qualité, transformation et préparation, puis chargement transactionnel dans le modèle canonique. La persistance n'est autorisée que si la validation est présente et correspond au mapping actif.

\subsubsection{Authentification et gestion des espaces de travail}

L'authentification repose sur un mécanisme JWT sans état. L'inscription et la connexion sont exposées par \texttt{POST /auth/register} et \texttt{POST /auth/login}. Les mots de passe sont hachés en PBKDF2-SHA256 avec sel et itérations élevées ; seuls les hachés sont stockés. La connexion retourne un jeton d'accès signé, à durée de vie limitée, que le client transmet dans l'en-tête \texttt{Authorization: Bearer}.

Côté API, chaque requête authentifiée est résolue en utilisateur courant, puis en membre du workspace ciblé. L'appartenance est vérifiée pour chaque accès aux ressources d'un workspace : un utilisateur non membre reçoit une erreur de non-divulgation (404), tandis qu'une action réservée aux rôles \texttt{ADMIN} ou \texttt{OWNER} est rejetée en 403 pour un simple \texttt{MEMBER}. Les mutations d'import et la création d'analyses sont ainsi réservées aux rôles élevés. Les comptes techniques suffixés \texttt{@nextlytics.local} sont explicitement rejetés à l'authentification.

Côté frontend, le jeton est conservé dans le stockage local du navigateur et joint automatiquement aux requêtes. Un garde de route redirige vers la page de connexion tout utilisateur non authentifié et mémorise la page demandée pour y revenir après connexion.

La figure~\ref{fig:sequence-auth} illustre le parcours réel de connexion et de contrôle d'accès.

\begin{figure}[htbp]
  \centering
  \resizebox{\textwidth}{!}{%
    \begin{tikzpicture}[x=1cm,y=1cm]
      \node[actor] (u) at (0,0) {Utilisateur};
      \node[actor] (ui) at (3.6,0) {Interface React};
      \node[actor] (api) at (7.2,0) {API FastAPI};
      \node[actor] (db) at (10.8,0) {PostgreSQL};
      \foreach \x in {0,3.6,7.2,10.8} {
        \draw[dashed, gray!55] (\x,-0.55) -- (\x,-9.0);
      }
      \draw[msg] (0,-1.0) -- node[above,font=\tiny]{Saisir identifiants} (3.6,-1.0);
      \draw[msg] (3.6,-1.9) -- node[above,font=\tiny]{POST /auth/login} (7.2,-1.9);
      \draw[msg] (7.2,-2.8) -- node[above,font=\tiny,text width=2.8cm,align=center]{Vérifier email et hachage PBKDF2} (10.8,-2.8);
      \draw[ret] (7.2,-3.7) -- node[below,font=\tiny]{access\_token JWT signé} (3.6,-3.7);
      \draw[msg] (0,-4.6) -- node[above,font=\tiny]{Requête métier + Bearer token} (3.6,-4.6);
      \draw[msg] (3.6,-5.5) -- node[above,font=\tiny]{GET /workspaces/\{id\}/imports} (7.2,-5.5);
      \draw[msg] (7.2,-6.4) -- node[above,font=\tiny,text width=2.8cm,align=center]{Décoder JWT, charger utilisateur} (10.8,-6.4);
      \draw[msg] (7.2,-7.3) -- node[above,font=\tiny,text width=2.8cm,align=center]{Vérifier l'appartenance WorkspaceMember} (10.8,-7.3);
      \draw[ret] (7.2,-8.2) -- node[below,font=\tiny]{Données du workspace ou 403/404} (3.6,-8.2);
    \end{tikzpicture}%
  }
  \caption{Séquence réelle d'authentification et de contrôle d'accès par workspace}
  \label{fig:sequence-auth}
\end{figure}

% =====================================================================

\section{Technologies utilisées}

Le tableau~\ref{tab:pile-technologique} synthétise les technologies retenues et leur rôle dans \projectname{}.

\begin{table}[htbp]
  \centering
  \caption{Technologies utilisées et rôle dans le projet}
  \label{tab:pile-technologique}
  \begin{tabularx}{\textwidth}{@{}L{3.4cm}L{3.6cm}X@{}}
    \toprule
    \textbf{Technologie} & \textbf{Couche} & \textbf{Utilisation dans Nextlytics} \\
    \midrule
    React 19, TypeScript, Vite & Frontend & Interface web du workspace : parcours d'import guidé, mapping, validation, indicateurs et états de chargement. \\
    React Router 7 & Frontend & Routage des pages (authentification, workspace, imports) et redirections des routes héritées. \\
    Python 3.13, FastAPI, Uvicorn & Backend & API REST asynchrone exposant les opérations d'authentification, d'import, de workflow et d'analytique. \\
    SQLAlchemy 2, Alembic & Backend & ORM pour le modèle relationnel et migrations versionnées du schéma PostgreSQL. \\
    PostgreSQL 16 & Données & Persistance des utilisateurs, workspaces, imports, exécutions ETL, entités canoniques et résultats analytiques. \\
    Polars, pandas, DuckDB, PyArrow & Traitement & Extraction et profilage des fichiers, génération des Parquet intermédiaires, calculs tabulaires. \\
    OpenPyXL & Traitement & Lecture des classeurs Excel (.xlsx) multi-feuilles. \\
    scikit-learn, SHAP, joblib & Analytique & Segmentation K-Means, prédiction de churn par Random Forest, explications SHAP et persistance des modèles. \\
    python-jose, PBKDF2-SHA256 & Sécurité & Émission et vérification des jetons JWT, hachage des mots de passe. \\
    Docker, Docker Compose & Infrastructure & Conteneurisation du backend et de la base de données pour un environnement reproductible. \\
    \bottomrule
  \end{tabularx}
\end{table}

Le frontend est volontairement léger : il repose sur React et TypeScript sans bibliothèque de graphiques dédiée, les indicateurs étant restitués sous forme de tableaux et de cartes. Le backend est organisé en modules métier (ingestion, ingénierie des données, données canoniques, intelligence client, analytique) ce qui favorise la maintenabilité sans introduire la complexité d'une architecture microservices, explicitement placée hors périmètre.

% =====================================================================

\section{Environnement de travail}

La réalisation de \projectname{} s'appuie sur un ensemble d'outils choisis pour leur adéquation avec les besoins du projet : une interface web réactive, une API capable d'orchestrer des traitements de données hétérogènes, et une couche analytique dédiée à l'intelligence client.

\subsection{Outils de développement}

Le développement a été mené dans un environnement local composé des éléments suivants.

\begin{itemize}
  \item \textbf{Visual Studio Code} comme éditeur de code principal, pour le frontend comme pour le backend.
  \item \textbf{Git et GitHub} pour le gestionnaire de versions et la collaboration, avec des branches de travail et des revues de code.
  \item \textbf{Docker et Docker Compose} pour conteneuriser le backend et la base de données PostgreSQL, assurant ainsi la reproductibilité de l'environnement.
  \item \textbf{Postman} pour explorer et tester les endpoints de l'API pendant le développement.
  \item \textbf{pytest} (backend) et \textbf{Vitest} avec Testing Library (frontend) pour les tests automatisés.
\end{itemize}

\section{Réalisation du processus de traitement des données}

Le processus de traitement est organisé en trois phases métier qui structurent l'interface et le pipeline backend. Le tableau~\ref{tab:etapes-workflow} liste les étapes effectivement implémentées et leur rattachement.

\begin{table}[htbp]
  \centering
  \caption{Étapes du workflow d'import implémentées}
  \label{tab:etapes-workflow}
  \begin{tabularx}{\textwidth}{@{}L{3.4cm}X L{3.4cm}@{}}
    \toprule
    \textbf{Phase} & \textbf{Étape} & \textbf{Résultat produit} \\
    \midrule
    Data Ingestion & File Import \& Extraction & Fichier conservé, données extraites en Parquet par feuille. \\
     & Data Profiling & Types, statistiques, valeurs manquantes et suggestions de colonnes. \\
     & Schema \& Column Mapping & Correspondance confirmée entre colonnes source et modèle canonique. \\
     & Data Validation & Contrôle des champs requis, formats et cohérence des correspondances. \\
    \midrule
    Data Engineering & Data Quality Assessment & Rapport de complétude, unicité, validité et cohérence. \\
     & Data Cleaning & Corrections et normalisation des valeurs. \\
     & Data Normalization \& Deduplication & Dataset préparé, dédoublonné, au format Parquet. \\
     & Canonical Data Integration & Écriture transactionnelle dans le modèle canonique. \\
    \midrule
    Data Intelligence & Customer Segmentation & Segments K-Means et profils clients (expérimental). \\
     & Churn Prediction & Scores de risque Random Forest (expérimental). \\
     & Explainable AI & Explications SHAP à la demande (expérimental). \\
     & AI Recommendations & Recommandations issues de règles métier. \\
     & Customer Intelligence Dashboard & Synthèse des indicateurs disponibles. \\
    \bottomrule
  \end{tabularx}
\end{table}

\subsection{Data Ingestion}

La phase d'ingestion couvre l'arrivée du fichier jusqu'à la validation des correspondances. L'utilisateur dépose un fichier CSV ou un classeur Excel depuis l'interface ; l'API vérifie le type et la taille (25~Mo par défaut) puis crée un lot d'import rattaché au workspace. Le pipeline extrait ensuite les données avec Polars pour le CSV et OpenPyXL pour Excel, en produisant un Parquet par feuille pour les classeurs multi-onglets.

Le profilage calcule automatiquement types, distributions, valeurs manquantes et statistiques par colonne, et propose une correspondance initiale vers le schéma canonique. L'utilisateur confirme ou corrige ce mapping dans un éditeur dédié ; la confirmation est assortie d'une empreinte qui garantit que les étapes suivantes correspondent bien au mapping validé. La validation vérifie ensuite les champs requis, les formats et l'absence de doublons de mapping. Tant que le mapping n'est pas confirmé, l'exécution s'arrête en état \texttt{awaiting\_mapping} et reprend à la demande.

% TODO: Ajouter une capture réelle de l'étape File Import \& Extraction
\begin{figure}[htbp]
  \centering
  \fbox{\parbox[c][4cm][c]{0.82\textwidth}{\centering\placeholder{Capture d'écran --- Import et extraction du fichier}}}
  \caption{Étape File Import \& Extraction : dépôt du fichier et extraction initiale}
  \label{fig:ui-import}
\end{figure}

% TODO: Ajouter une capture réelle de l'étape Schema \& Column Mapping
\begin{figure}[htbp]
  \centering
  \fbox{\parbox[c][4cm][c]{0.82\textwidth}{\centering\placeholder{Capture d'écran --- Éditeur de mapping des colonnes}}}
  \caption{Étape Schema \& Column Mapping : confirmation des correspondances de colonnes}
  \label{fig:ui-mapping}
\end{figure}

\subsection{Data Engineering}

La phase d'ingénierie des données enchaîne le contrôle qualité, le nettoyage, la normalisation et le chargement canonique. L'évaluation qualité produit un rapport de complétude, d'unicité, de validité et de cohérence, avec les anomalies localisées. Le nettoyage et la normalisation corrigent les formats et les valeurs, tandis que le dédoublonnage élimine les enregistrements redondants. Le dataset préparé est à nouveau conservé en Parquet.

L'intégration canonique charge ensuite les données dans les tables \texttt{customers}, \texttt{orders}, \texttt{order\_items} et \texttt{products} par une opération transactionnelle, en évitant les doublons par identifiants externes. Cette étape matérialise le modèle canonique qui rend les analyses indépendantes du format du fichier source : deux fichiers hétérogènes produisent les mêmes structures métier.

% TODO: Ajouter une capture réelle des étapes Data Quality Assessment / Canonical Data Integration
\begin{figure}[htbp]
  \centering
  \fbox{\parbox[c][4cm][c]{0.82\textwidth}{\centering\placeholder{Capture d'écran --- Rapport qualité et intégration canonique}}}
  \caption{Phase Data Engineering : rapport de qualité et écriture dans le modèle canonique}
  \label{fig:ui-engineering}
\end{figure}

\subsection{Data Intelligence}

La phase d'intelligence exploite les données canoniques pour produire des analyses clients. Un run d'analyse est créé via \texttt{POST /analytics/runs} : le système calcule les variables RFM (récence, fréquence, montant), les instantanés de fonctionnalités, puis exécute la segmentation K-Means et l'entraînement d'un modèle de churn Random Forest. Les prédictions sont accompagnées d'explications SHAP calculées à la demande, et les recommandations sont produites par des règles métier déterministes.

Ces résultats sont explicitement marqués comme expérimentaux dans le modèle de données et dans l'interface : ils ne constituent pas des performances prédictives garanties et doivent être validés sur des données représentatives avant tout usage opérationnel. Les pages analytiques dédiées du frontend (segmentation, churn, tableaux de bord) restent des espaces réservés ; les résultats sont actuellement consultables dans le parcours d'import.

% TODO: Ajouter une capture réelle du panneau Data Intelligence (segments, churn, recommandations)
\begin{figure}[htbp]
  \centering
  \fbox{\parbox[c][4cm][c]{0.82\textwidth}{\centering\placeholder{Capture d'écran --- Segmentation, churn et recommandations}}}
  \caption{Phase Data Intelligence : résultats analytiques marqués expérimentaux}
  \label{fig:ui-intelligence}
\end{figure}

% =====================================================================

\section{Présentation des interfaces réalisées}

Les interfaces réalisées couvrent l'authentification, le tableau de bord du workspace, la liste des imports et le parcours guidé de traitement. Les captures ci-dessous sont à produire depuis l'application réelle ; les emplacements sont réservés avec des légendes provisoires.

% TODO: capture page de connexion / inscription
\begin{figure}[htbp]
  \centering
  \fbox{\parbox[c][4cm][c]{0.82\textwidth}{\centering\placeholder{Capture d'écran --- Page de connexion}}}
  \caption{Page de connexion : authentification par identifiants}
  \label{fig:ui-login}
\end{figure}

% TODO: capture vue d'ensemble du workspace
\begin{figure}[htbp]
  \centering
  \fbox{\parbox[c][4cm][c]{0.82\textwidth}{\centering\placeholder{Capture d'écran --- Vue d'ensemble du workspace}}}
  \caption{Vue d'ensemble du workspace : santé des données et schéma}
  \label{fig:ui-workspace}
\end{figure}

% TODO: capture liste des imports
\begin{figure}[htbp]
  \centering
  \fbox{\parbox[c][4cm][c]{0.82\textwidth}{\centering\placeholder{Capture d'écran --- Liste des imports du workspace}}}
  \caption{Liste des imports : reprise et suivi des traitements}
  \label{fig:ui-imports-list}
\end{figure}

% TODO: capture validation des données
\begin{figure}[htbp]
  \centering
  \fbox{\parbox[c][4cm][c]{0.82\textwidth}{\centering\placeholder{Capture d'écran --- Étape Data Validation}}}
  \caption{Étape Data Validation : contrôle des correspondances et des champs requis}
  \label{fig:ui-validation}
\end{figure}

% TODO: capture Customer Intelligence Dashboard si disponible dans l'interface
\begin{figure}[htbp]
  \centering
  \fbox{\parbox[c][4cm][c]{0.82\textwidth}{\centering\placeholder{Capture d'écran --- Tableau de bord d'intelligence client}}}
  \caption{Customer Intelligence Dashboard : synthèse des indicateurs clients}
  \label{fig:ui-dashboard}
\end{figure}

% =====================================================================

\section{Difficultés rencontrées et solutions apportées}

\subsection{Exécution synchrone des traitements longs}

Les étapes d'extraction et de chargement sur des fichiers volumineux mobilisent le processus API pendant plusieurs secondes, ce qui expose l'exécution à des interruptions et à des relances concurrentes. La solution retenue est un mécanisme de verrou par jeton avec battement de c\oe ur : chaque exécution porte un \texttt{run\_token} et un horodatage de heartbeat, et une exécution n'est considérée active que si son heartbeat est récent. Une exécution dont le heartbeat est expiré peut être reprise, tandis qu'une tentative concurrente est rejetée proprement. Un endpoint de redémarrage dédié réinitialise l'exécution et purge les artefacts dérivés avant de relancer le pipeline.

\subsection{Hétérogénéité des fichiers clients}

Les fichiers sources varient en format (CSV, classeurs multi-feuilles), en encodage et en conventions de nommage. La solution combine un extracteur par feuille produisant des Parquet normalisés, un moteur de profilage automatique qui propose le mapping vers le schéma canonique, et une étape de confirmation humaine obligatoire avant toute persistance. Les anomalies de mapping sont signalées une à une afin de guider la correction sans submerger l'utilisateur.

\subsection{Association des identifiants lors du chargement}

Le chargement canonique associe les identifiants retournés par PostgreSQL aux clés source. La solution actuelle associe par position de retour, ce qui suppose un ordre stable des lignes insérées ; cette fragilité est documentée dans le code et constitue un point de vigilance identifié pour la suite, l'association par clé externe étant la correction prévue.

\subsection{Écart documentaire sur l'encodage}

La documentation frontend mentionne la prise en charge de l'ISO-8859-1 alors que le contrôle d'upload et la lectureeffectués reposent sur UTF-8. Cet écart a été identifié et doit être résolu soit en alignant la documentation, soit en ajoutant explicitement la prise en charge de l'encodage annoncé.

% =====================================================================

\section{Conclusion}

La réalisation de \projectname{} a abouti à une plateforme full-stack fonctionnelle couvrant l'ensemble du parcours d'import : dépôt de fichiers CSV et Excel, extraction en Parquet, profilage automatique, mapping confirmé, validation, contrôle qualité, préparation et persistance transactionnelle dans un modèle canonique isolé par workspace. L'architecture FastAPI/PostgreSQL et l'interface React/TypeScript sont organisées en modules métier cohérents avec les besoins exprimés au chapitre précédent.

Les traitements analytiques (segmentation K-Means, churn Random Forest, explications SHAP et recommandations) sont implémentés côté API et consultables dans le parcours d'import, mais demeurent expérimentaux et clairement signalés comme tels. Les interfaces analytiques dédiées constituent la principale évolution frontend restante, avec la fiabilisation du chargement canonique et la migration planifiée vers des workers asynchrones.

% =====================================================================

% =====================================================================
\chapter{Conclusion Générale et Perspectives}
% =====================================================================

\section{Conclusion}

La réalisation de \projectname{} a abouti à une plateforme full-stack fonctionnelle couvrant l'ensemble du parcours d'import : dépôt de fichiers CSV et Excel, extraction en Parquet, profilage automatique, mapping confirmé, validation, contrôle qualité, préparation et persistance transactionnelle dans un modèle canonique isolé par workspace. L'architecture FastAPI/PostgreSQL et l'interface React/TypeScript sont organisées en modules métier cohérents avec les besoins exprimés.

Les traitements analytiques (segmentation K-Means, churn Random Forest, explications SHAP et recommandations) sont implémentés côté API et consultables dans le parcours d'import, mais demeurent expérimentaux et clairement signalés comme tels. Le projet répond ainsi à la problématique de transformation de données CRM hétérogènes en informations exploitables, tout en posant une base technique extensible.

\section{Perspectives}

Plusieurs évolutions peuvent prolonger ce travail :
\begin{itemize}
  \item \textbf{Traitements asynchrones :} migration du pipeline ETL vers des workers asynchrones (file de tâches) pour améliorer la montée en charge et l'expérience utilisateur.
  \item \textbf{Fiabilisation ML :} validation plus robuste des modèles, comparaison de variantes (dont XGBoost) et suivi des métriques sur des jeux de données réels.
  \item \textbf{Fiabilisation du chargement canonique :} association des identifiants par clé externe plutôt que par position lors de la persistance.
  \item \textbf{Interfaces analytiques dédiées :} enrichissement des écrans dashboard/segmentation/churn pour l'exploitation métier complète.
  \item \textbf{Conformité documentaire/technique :} alignement de la gestion d'encodage annoncée et implémentée.
\end{itemize}

% =====================================================================
\chapter*{Références}
\addcontentsline{toc}{chapter}{Références}
% =====================================================================

\section*{Bibliographie}
\addcontentsline{toc}{section}{Bibliographie}
% TODO: ajouter les références bibliographiques (articles, ouvrages) si nécessaire.

\section*{Webographie}
\addcontentsline{toc}{section}{Webographie}
\begin{itemize}
  \item [1] Salesforce, CRM : \href{https://www.salesforce.com/crm/}{https://www.salesforce.com/crm/}
  \item [2] HubSpot, CRM : \href{https://www.hubspot.com/products/crm}{https://www.hubspot.com/products/crm}
  \item [3] Zoho, CRM : \href{https://www.zoho.com/crm/}{https://www.zoho.com/crm/}
  \item [4] Odoo, CRM : \href{https://www.odoo.com/app/crm}{https://www.odoo.com/app/crm}
  \item [5] FastAPI, documentation : \href{https://fastapi.tiangolo.com/}{https://fastapi.tiangolo.com/}
  \item [6] React, documentation : \href{https://react.dev/}{https://react.dev/}
  \item [7] PostgreSQL, documentation : \href{https://www.postgresql.org/docs/}{https://www.postgresql.org/docs/}
  \item [8] Scikit-learn, documentation : \href{https://scikit-learn.org/}{https://scikit-learn.org/}
\end{itemize}

\end{document}
