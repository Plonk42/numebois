# Numebois

**Un jeu de maths où chaque exercice réussi fait grandir un paysage.**

Numebois est fait pour un enfant de CE2 (8 ans) qui a du mal à se concentrer. Il répond à de petites questions, courtes et variées, et gagne de quoi planter des arbres, accueillir des animaux, faire venir l'automne ou la nuit. Son paysage devient de plus en plus riche et joli : c'est lui qui donne envie de revenir, pas une récompense qu'on lui impose.

![Un paysage de la clairière, bien avancé : montagnes, chutes d'eau, arc-en-ciel, forêt, animaux](doc/readme/paysage-clairiere.jpg)

_Un paysage de la clairière, après une semaine ou deux de jeu. Les arbres, l'eau, les animaux et la lumière sont ceux que l'enfant a choisis un à un._

Le jeu se joue sur une tablette, en mode paysage, dans le navigateur. Il s'installe comme une application et marche ensuite sans connexion : [plonk42.github.io/numebois](https://plonk42.github.io/numebois/).

## Sommaire

- [Une séance, pas à pas](#une-séance-pas-à-pas)
- [Un paysage qui grandit](#un-paysage-qui-grandit)
- [Ce qui est couvert, et ce qui ne l'est pas](#ce-qui-est-couvert-et-ce-qui-ne-lest-pas)
- [Installer l'application sur la tablette](#installer-lapplication-sur-la-tablette)
- [L'espace parent](#lespace-parent)
- [Sauvegarde et vie privée](#sauvegarde-et-vie-privée)
- [Ce que le jeu ne fait jamais](#ce-que-le-jeu-ne-fait-jamais)
- [Pour les curieux](#pour-les-curieux)

## Une séance, pas à pas

![L'écran d'accueil : le paysage, la réserve en haut à gauche, le chemin du progrès en bas](doc/readme/accueil.jpg)

Le jeu s'ouvre sur le paysage, que l'enfant peut explorer du bout des doigts : pincer pour zoomer, glisser pour tourner, toucher un animal ou un arbre pour le voir réagir.

- **Le chemin du progrès** (en bas) lance un _sentier_ : une série de 6 ou 10 questions, matérialisée par des pierres sur un chemin. L'enfant voit toujours combien il en reste. Un sentier court dure environ 5 minutes.
- **Plume**, la chouette, accompagne chaque question : elle donne un indice après une erreur et montre la réponse après la deuxième. Elle verse ensuite dans la réserve les feuilles gagnées.
- **La réserve** (en haut à gauche) garde deux choses, qui ne se perdent jamais : des **feuilles** (une par bonne réponse) et des **graines dorées** (plus rares : une notion acquise, un fait su par cœur, un cran de difficulté franchi).
- **La boutique** s'ouvre à la fin du sentier. L'enfant dépense quand il veut, ou garde pour plus tard.

![La boutique : une pousse, l'automne, la nuit, un arc-en-ciel, un cerf](doc/readme/boutique.jpg)

Une pousse s'achète en feuilles et se plante à l'endroit que l'enfant choisit parmi quelques emplacements qui brillent. Les animaux, les saisons, la nuit et les éléments rares (arc-en-ciel, lucioles, castors, moulin, montgolfière, aigles, téléphérique) s'achètent en graines dorées.

### Les questions

Pendant une question, il n'y a qu'une seule chose à l'écran. Les exercices se manipulent au doigt autant que possible : poser une opération, régler les aiguilles, mesurer à la règle, colorier une fraction.

|                                                                          |                                                                             |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| ![Une multiplication à poser en colonnes](doc/readme/question-posee.jpg) | ![Lire l'heure sur une horloge](doc/readme/question-horloge.jpg)            |
| ![Une fraction à écrire](doc/readme/question-fraction.jpg)               | ![Mesurer un segment avec une règle graduée](doc/readme/question-regle.jpg) |

### Les astuces de Plume

Quand une notion s'ouvre, Plume « montre une astuce » : une petite démonstration pas à pas, que l'enfant suit puis refait. Les astuces déjà vues se retrouvent dans le Carnet (le mot « leçon » n'apparaît jamais dans le jeu).

![Plume montre comment poser une addition en colonnes](doc/readme/astuce-poser.jpg)

### Par cœur et défis

Deux entrées, discrètes, sont proposées entre deux sentiers.

- **La souche « Par cœur »** (en bas à droite) lance des rafales de questions pour automatiser ce qui se sait sans réfléchir : tables, additions simples, compléments, doubles et moitiés. Elle s'ouvre sur un arbre : une branche par groupe de faits, une touffe de feuilles qui pousse pour chaque fait su par cœur.
- **Le panneau « Défi »** (en bas à gauche) propose, avec l'écureuil, un panier de glands (30 secondes ou une minute : combien l'enfant en rattrape) ou une course de 10 questions (le plus vite possible, pour battre son propre record). C'est le seul endroit où il y a un chronomètre ; une erreur ne coûte pas de temps et l'enfant peut toujours refuser.

|                                                             |                                                                          |
| ----------------------------------------------------------- | ------------------------------------------------------------------------ |
| ![L'arbre de ce qu'on sait par cœur](doc/readme/rafale.jpg) | ![L'écureuil propose un défi : le panier de glands](doc/readme/defi.jpg) |

## Un paysage qui grandit

Chaque paysage (un _tableau_) comporte une vingtaine d'emplacements et passe par 12 paliers de richesse. Il se complète en une heure et demie à deux heures de jeu environ, étalées sur plusieurs jours. Les grands moments (le lac, la chaîne de montagnes) sont annoncés avant d'arriver, puis se révèlent.

<table>
  <tr>
    <td><img src="doc/readme/croissance-0.jpg" alt="Le paysage au départ : une clairière presque vide"></td>
    <td><img src="doc/readme/croissance-6.jpg" alt="Le paysage à mi-parcours : montagne, rivière, premiers arbres"></td>
    <td><img src="doc/readme/croissance-11.jpg" alt="Le paysage terminé : forêt dense, chutes d'eau, arc-en-ciel"></td>
  </tr>
  <tr>
    <td align="center">Au départ</td>
    <td align="center">À mi-parcours</td>
    <td align="center">Terminé</td>
  </tr>
</table>

Quand le paysage est complet, il y a un grand final, puis il est encadré dans **l'Album**, où l'enfant peut le revisiter à tout moment, animé et en vie. Il choisit alors le décor suivant. Il y en a quatre.

<table>
  <tr>
    <td><img src="doc/readme/decor-verger.jpg" alt="Le Verger des collines : collines en terrasses, cultures, moulin"></td>
    <td><img src="doc/readme/decor-ciel.jpg" alt="Les Îles du ciel : îles suspendues reliées par des ponts, montgolfière"></td>
    <td><img src="doc/readme/decor-montagne.jpg" alt="La montagne des torrents : pics escarpés, torrents, aigles"></td>
  </tr>
  <tr>
    <td align="center">Le Verger des collines</td>
    <td align="center">Les Îles du ciel</td>
    <td align="center">La montagne des torrents</td>
  </tr>
</table>

La clairière (la première) complète la liste. Les saisons et la nuit s'achètent en cours de route et se choisissent ensuite, pour ce paysage, avec la barre à côté du bouton du son.

<table>
  <tr>
    <td><img src="doc/readme/saison-automne.jpg" alt="La clairière en automne"></td>
    <td><img src="doc/readme/saison-hiver.jpg" alt="La clairière en hiver, sous la neige"></td>
    <td><img src="doc/readme/saison-nuit.jpg" alt="La clairière la nuit, avec la lune, les étoiles et les lucioles"></td>
  </tr>
  <tr>
    <td align="center">Automne</td>
    <td align="center">Hiver</td>
    <td align="center">Nuit</td>
  </tr>
</table>

Un bouton « appareil photo » permet de garder une photo du paysage.

## Ce qui est couvert, et ce qui ne l'est pas

Le contenu suit le programme officiel du cycle 2 (BO n° 41 du 31 octobre 2024) pour le CE2, avec les méthodes et les mots de la classe (par exemple la retenue « dans le sac à retenue », la soustraction par compensation, l'heure écrite « 14h10 »). Une notion est découverte, travaillée sur plusieurs niveaux de difficulté, puis revue à intervalles espacés (1, 3, 7, 21, 60 jours) pour qu'elle reste acquise.

| Domaine                      | Ce que l'enfant travaille                                                                                                                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Les nombres**              | Lire et écrire jusqu'à 10 000, comparer, ranger, décomposer (milliers, centaines, dizaines, unités), droite graduée, mots des opérations (somme, différence, produit, multiple, pair, impair)                 |
| **Le calcul mental**         | Additions simples et à trou, additions et soustractions de tête, compléments à 10 et à 100, ajouter ou enlever 9, 11, 19, 28…, doubles et moitiés, × 10 et × 100, × 4 et × 8, multiples de 25, 9 × 40, 23 × 7 |
| **Les tables**               | Tables de 2 à 10, produit à trou dans les deux sens (70 = 7 × …)                                                                                                                                              |
| **Les opérations posées**    | Addition, soustraction, multiplication par 1 puis 2 chiffres, prix en euros, avec un atelier où l'on pose les nombres, les retenues et la virgule                                                             |
| **La division**              | Partager, grouper, le signe ÷, la division comme contraire de la multiplication                                                                                                                               |
| **Les fractions**            | Lire, écrire et colorier des fractions (dénominateurs jusqu'à 12, toutes inférieures ou égales à 1), fractions égales, comparer, additionner, soustraire, règle graduée en fractions d'unité                  |
| **L'heure et les durées**    | Lire l'heure à la minute près, placer les aiguilles, heures, minutes et secondes, calculer une durée sur une frise, lire le calendrier                                                                        |
| **Les mesures**              | Mesurer et tracer à la règle (cm, mm), lire une balance et un verre doseur                                                                                                                                    |
| **Les unités et la monnaie** | Longueurs, masses, contenances : relations, conversions, comparaisons, ordres de grandeur ; compter l'argent                                                                                                  |
| **Les problèmes**            | Énoncés sur le thème de la forêt : ajouter et enlever, multiplier, fractions                                                                                                                                  |

Environ cinquante notions et une quinzaine d'astuces de Plume en tout.

### Ce qui n'est pas (encore) couvert

- **La géométrie** : figures planes, quadrillage, symétrie, solides.
- **Les tableaux et les diagrammes** : lecture, complétion, diagramme en barres.
- **Les problèmes plus longs** : schéma en barres, plusieurs étapes, produits cartésiens.
- **Le périmètre et la tonne.**

Ce sont les prochaines étapes prévues. Le jeu n'est pas non plus un manuel : il ne remplace ni la classe ni les fiches, il aide à **automatiser** (tables, calcul mental) et à **s'entraîner avec envie** sur ce que l'école a déjà montré. Il n'y a ni notes ni bulletin ; l'[espace parent](#lespace-parent) permet de choisir ce qui est travaillé.

## Installer l'application sur la tablette

Numebois est une _PWA_ : un site web qui s'installe comme une application, avec son icône, en plein écran et en paysage, et qui marche ensuite **sans connexion**.

1. Connecter la tablette à Internet (un Wi-Fi suffit, quelques Mo à charger).
2. Ouvrir **Chrome** et aller sur <https://plonk42.github.io/numebois/>.
3. Laisser le paysage s'afficher entièrement : c'est à ce moment que le jeu se met en cache.
4. Ouvrir le menu de Chrome (les trois points en haut à droite), puis **« Installer l'application »** (ou **« Ajouter à l'écran d'accueil »**) et confirmer.
5. Lancer désormais Numebois **depuis son icône** sur l'écran d'accueil, pas depuis Chrome.

Après cela, plus besoin d'Internet pour jouer. Les mises à jour se téléchargent toutes seules quand la tablette est connectée, sans jamais interrompre une séance : la nouvelle version prend la place de l'ancienne au lancement suivant. Sa date apparaît en bas de l'onglet « Réglages » de l'espace parent.

Le jeu est pensé pour une tablette en **paysage** (testé pour une Lenovo Tab M10 Gen 3). Il fonctionne aussi sur un ordinateur ou un téléphone récents, mais l'affichage y est moins soigné. Si le paysage saccade, l'espace parent permet de baisser la qualité du rendu (voir « Réglages »).

## L'espace parent

L'espace parent est caché pour que l'enfant n'y tombe pas par hasard. Pour l'ouvrir : **appuyer 10 fois, très vite, sur la réserve** (le compteur de feuilles et de graines dorées, en haut à gauche). Il faut moins d'une demi-seconde entre deux appuis ; le plus simple est de le faire entre deux sentiers. La boutique peut s'ouvrir brièvement pendant les premiers appuis ; elle est remplacée par l'espace parent au dixième.

Tous les réglages pédagogiques se font ici, sur la tablette : rien n'est à programmer ni à mettre à jour, et l'enfant n'en voit que l'effet (certaines notions reviennent plus souvent, une astuce lui est proposée…).

L'espace parent a quatre onglets.

### Suivi

![L'onglet Suivi : les dernières séances et les résultats par mode](doc/readme/parent-suivi.jpg)

- les **dernières séances** des 7 derniers jours de jeu : temps, nombre de questions, taux de réussite ;
- les résultats **par mode** (sentier, rafale, défi) : nombre de questions, temps moyen par question, réussite ;
- les notions **par domaine**, avec l'étape où se trouve chacune (à découvrir, en cours, acquise, à revoir, ancrée, automatisée), le niveau atteint et le taux de réussite récent ;
- les **faits fragiles** : les calculs que l'enfant rate encore ou met du temps à trouver.

### Notions

![L'onglet Notions : le réglage de chaque notion et les niveaux demandés](doc/readme/parent-notions.jpg)

Pour chaque notion, ou pour tout un domaine d'un coup (ligne « Tout le domaine ») :

| Réglage     | Effet                                                                                                                      |
| ----------- | -------------------------------------------------------------------------------------------------------------------------- |
| **Auto**    | Le jeu décide, selon ce que l'enfant sait déjà (c'est le réglage par défaut).                                              |
| **Fermée**  | La notion n'est jamais proposée. Utile pour ce que la classe n'a pas encore vu : on la rouvre plus tard.                   |
| **Ouverte** | La notion est disponible tout de suite, même si les notions qui la précèdent ne sont pas acquises.                         |
| **Focus**   | La notion est prioritaire : elle occupe au moins la moitié d'un sentier. Plusieurs notions en focus se partagent le temps. |

Les boutons « − » et « + » règlent aussi **le niveau le plus bas et le plus haut** demandés pour chaque notion, pour coller à ce qui est vu en classe. L'onglet propose également de recommander une **rafale** précise à l'enfant.

### Devoirs

![L'onglet Devoirs : les notions de la semaine, puis l'astuce et le défi du prochain sentier](doc/readme/parent-devoirs.jpg)

Les devoirs de la semaine se règlent ici, sans rien programmer. Pour l'enfant, ce sont des « quêtes » : il ne voit pas qu'il s'agit de devoirs.

- **Cette semaine** : « + Ajouter une notion » montre toutes les notions par domaine, avec où en est l'enfant (« En cours », « Acquis », « Pas encore ouverte »…). Une notion choisie prend au moins la moitié du sentier pendant une semaine, même si elle n'était pas encore ouverte, puis repasse toute seule en « Auto ». Sa carte règle son dernier jour, ses niveaux (pour la durée du devoir seulement : ensuite, la notion retrouve ceux d'avant) et l'astuce de Plume à proposer.
- **Au prochain sentier** : l'astuce que Plume montre au départ (une fois), et le défi que l'écureuil propose à la fin, sur une notion déjà maîtrisée. L'enfant peut toujours refuser.
- **Jusqu'à nouvel ordre** : la rafale recommandée (en premier sur la souche « Par cœur ») et les astuces du Carnet (« Une fois vue », « Toujours » ou « Jamais »).

### Réglages

![L'onglet Réglages : sentier, vitesse, défis, qualité, sauvegarde](doc/readme/parent-reglages.jpg)

- **Prénom de l'enfant** : Plume le demande au lancement tant qu'il manque ; il reste sur la tablette et se corrige ici.
- **Longueur du sentier** : court (6 questions, environ 5 minutes) ou normal (10 questions).
- **Fait su par cœur : vitesse demandée** : « Exigeant », « Normal » ou « Souple ». Un calcul est considéré comme su par cœur quand l'enfant le réussit assez vite, sur plusieurs jours différents ; ce réglage ajuste ce « assez vite ».
- **Défis longs** : proposer ou non les versions plus longues des défis (panier d'une minute et demie, course de 20 questions).
- **Qualité du rendu** : Auto, Haute, Moyenne ou Basse. À baisser si l'animation saccade.
- **Paysage pendant les questions** : animé, ou arrêté pour que rien ne distraie (et pour économiser la batterie).
- **Exporter la sauvegarde / Importer une sauvegarde** : voir ci-dessous.
- L'**écran vu par le jeu** et la **version** installée, utiles si quelque chose ne va pas.

### Essayer sans rien enregistrer

En bas de l'espace parent, **Essayer sans rien enregistrer** permet de jouer à la place de l'enfant, sur sa partie (son prochain sentier, sa boutique, ses rafales), et d'essayer les réglages (notions en focus, devoirs…) sans rien changer à sa sauvegarde ni à son Album. Un cadre orange entoure alors l'écran, avec « Essai : rien n'est enregistré » en haut. Pour finir, rouvrir l'espace parent (10 appuis sur la réserve, même pendant une question) : **Revenir à sa partie** la retrouve telle qu'elle était, et tout ce qui a été fait pendant l'essai disparaît. Relancer l'application revient aussi à sa partie.

## Sauvegarde et vie privée

- **Tout reste sur la tablette.** La progression, la réserve, le paysage, l'Album et les réglages sont gardés dans le navigateur de la tablette. Il n'y a ni compte, ni publicité, ni envoi de données : le jeu ne fait que télécharger ses propres fichiers (modèles 3D, sons) au premier lancement.
- **Une mise à jour du jeu ne casse pas la sauvegarde.** Les sauvegardes de l'enfant restent lisibles d'une version à l'autre, et l'ancienne est gardée à côté quand le format évolue.
- **Mais effacer les données du site ou de l'application, ou la désinstaller, efface tout.** Pour s'en protéger : de temps en temps, **Réglages → Exporter la sauvegarde**. Le fichier `numebois-AAAA-MM-JJ.json` (progression et Album compris) se range dans les téléchargements de la tablette ; à copier ailleurs si possible. **Importer une sauvegarde** le remet en place (et remplace ce qui était sur la tablette).
- Une sauvegarde correspond à un enfant et à une tablette ; il n'y a pas de profils multiples.

## Ce que le jeu ne fait jamais

C'est le parti pris du jeu, pour que l'enfant ait envie de revenir.

- **Aucune punition.** Rien ne se perd : ni feuille, ni graine, ni « série ». Pas de compte à rebours, pas de classement, pas de message d'échec. Une erreur déclenche un indice, jamais une sanction.
- **Pas de chronomètre imposé.** Il n'y en a que dans les défis, que l'enfant peut refuser.
- **Pas de ferme.** Rater exprès ou répéter toujours le plus facile ne rapporte pas plus que travailler à son niveau : les gains suivent la difficulté et la nouveauté.
- **Pas de distraction.** Pendant une question, une seule chose à l'écran. Les animaux et les arbres ne réagissent au toucher qu'entre deux sentiers.
- **Pas de piège.** Pas de tirage au sort, pas de notification, pas d'achat avec de l'argent réel.

## Pour les curieux

Le jeu est écrit en TypeScript (Vite, Preact, Three.js). Les modèles 3D sont libres de droits (KayKit et Quaternius, CC0) ou générés ; leurs licences et celles des sons sont dans [LICENSES.md](LICENSES.md).

- [doc/PLAN_ACTION.md](doc/PLAN_ACTION.md) : la vision, les décisions, la couverture du programme et la façon d'ajouter une notion.
- [doc/GITHUB_WORKFLOW.md](doc/GITHUB_WORKFLOW.md) : le workflow de développement.

```sh
npm install
npm run dev     # serveur de développement
npm run check   # format, lint, types, tests et build
```
