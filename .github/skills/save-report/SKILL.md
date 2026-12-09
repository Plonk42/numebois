---
name: save-report
description: "Analyser une sauvegarde de l'enfant et en faire le bilan PDF présenté par Plume. Use when : sauvegarde de l'enfant, analyse la sauvegarde, bilan, rapport, rythme de progression, notions couvertes ou restantes, PDF pour le parent, refais le bilan."
---

# Bilan d'une sauvegarde

Décision du propriétaire (2026-12-09) : **l'analyse est refaite à chaque fois, par l'agent** ; le script `scripts/report.ts` ne fait que le rendu (données, graphiques, grilles, photo du tableau) et n'écrit aucun jugement. Les mots de Plume viennent tous de l'analyse.

## Procédure

1. **Ranger la sauvegarde** exportée (espace parent) dans `assets-private/saves/` : jamais à la racine, elle porte le prénom et casse `format:check`.
2. **Lire les données** : `npm run report -- <sauvegarde> --summary` (parties par jour, réponses du sentier, notions ouvertes avec niveau et réponses par jour, exemples de question par niveau, faits avec temps et niveau, défis, astuces vues, réglages).
   - Quand un chiffre surprend, lire le code avant de conclure : niveaux en tête des générateurs (`src/domains/<domaine>/generators.ts`), sentier (`src/core/trail.ts` : `MAX_LEARNING`, `LOW_RATE`), maîtrise (`src/core/mastery.ts` : montée sur 3 justes d'affilée, descente sur 3 erreurs d'affilée), astuces proposées (`src/core/lessons.ts`), faits (`src/core/facts.ts`).
   - Comparer au bilan précédent s'il existe (`assets-private/reports/bilan-*.md`) : ce qui a bougé depuis.
3. **Écrire l'analyse** `assets-private/reports/bilan-<date de la sauvegarde>.md` (format ci-dessous).
   - Chaque phrase s'appuie sur un chiffre de la sauvegarde ou sur le code ; une hypothèse est dite comme telle (« peut-être », « à vérifier »).
   - Pas de formule toute faite ni de compliment qui vaudrait pour n'importe quelle sauvegarde.
   - Plume parle au parent (« vous ») ; `{prénom}` pour l'enfant, sans genre supposé (« {prénom} recompte », pas « il »). Jamais le mot « leçon ».
   - **Conseils** : seulement des réglages de l'espace parent (focus, devoirs de la semaine, astuce ou défi à proposer, rafale recommandée), jamais un changement par code.
   - **Atelier** : ce que le jeu lui-même devrait changer (constante du moteur, astuce manquante, règle de niveau, saisie à vérifier) ; ce sont des propositions de tickets pour le propriétaire.
4. **Rendre** : `npm run report -- <sauvegarde>` écrit `bilan-<date>.pdf` à côté (il lance Vite pour photographier le vrai tableau s'il ne tourne pas).
5. **Relire chaque page en image** (`pdftoppm -r 70 -png <pdf> p`) : rien ne déborde du cadre, chaque bulle dit juste. Trop long : raccourcir l'analyse, pas la mise en page.
6. **Rendre compte** au propriétaire : les points saillants en quelques lignes, le chemin du PDF, les tickets de l'atelier proposés (créés seulement s'il les accepte, skill `github-issue`).

## Format de l'analyse

Sections `## ` dans cet ordre, toutes facultatives (une section absente, pas de bulle) : `Accueil` (couverture), `Rythme`, `Notions`, `Par cœur` (faits et défis), `Astuces`, `Conseils`, `Atelier`. Paragraphes séparés par une ligne vide, listes en `- `, `**gras**`, `` `code` ``.

Dans `Notions`, une ligne par notion à commenter, montrée sur sa rangée :

```md
- time.read-clock | bute | 5 | Réussit les quarts et « de 5 en 5 » ; « à la minute » : 3 faux sur 3.
- mental-math.add | avance bien | | 6 justes sur 6.
```

Champs : identifiant de la notion, état (`acquise`, `presque acquise`, `avance bien`, `bute`, `hésite`, `commence`, ou vide), niveau où ça résiste compté à partir de 1 (marqué en orange, avec un exemple de question de ce niveau ; vide sinon), texte. Une notion non citée montre seulement ses niveaux et ses dernières réponses.
