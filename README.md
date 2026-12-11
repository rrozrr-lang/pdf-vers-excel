# PDF vers Excel — Demandes d'autorisation de transport exceptionnel

Micro-logiciel Windows **sans installation** : un seul fichier `.exe` à double-cliquer.
Glissez le PDF d'une demande d'autorisation individuelle (cerfa n° 15625*05) dans la
fenêtre qui s'ouvre, puis téléchargez le fichier Excel généré. Le traitement est 100 %
local (aucune donnée envoyée sur Internet).

## Utilisation

1. Double-cliquez sur `dist/PDF-vers-Excel.exe`.
2. Une page locale s'ouvre dans votre navigateur (http://127.0.0.1:port).
3. Glissez-déposez un ou plusieurs PDF **n'importe où dans la page** : la conversion
   se fait dans la page elle-même et le fichier Excel `.xlsx` est téléchargé
   automatiquement (un bouton « Télécharger l'Excel » reste disponible).

La conversion est réalisée par le moteur pdf.js embarqué, directement dans la
fenêtre du navigateur : le serveur local ne fait qu'afficher la page, aucune
donnée ne transite par le réseau (écoute sur 127.0.0.1 uniquement).

Le programme fonctionne aussi en ligne de commande :

```
PDF-vers-Excel.exe demande.pdf
```

## Données extraites

Feuille **Données** (une ligne par champ, colonnes `Champ` / `Valeur` — ordre fixe,
exploitable par macro depuis un second classeur) :

- N° demande d'autorisation (sans le préfixe « DA »)
- Transporteur et Mandataire (raison sociale) + modalité « Agissant »
- Catégorie de convoi et type de transport
- Caractéristiques maximales du convoi en charge : masse totale roulante (kg),
  longueur, largeur, hauteur (mm)
- Caractéristiques maximales du convoi à vide : poids à vide (kg), longueur,
  largeur, hauteur (mm)
- Charge maximale à l'essieu (kg) et Distance inter-essieux minimale (mm)
  (vides si non renseignées dans le PDF)
- 3. Nature et durée de l'autorisation demandée : type, date de début,
  durée (mois), nombre de voyages
- Trajets : pour chacun des cinq types (Approche à vide, Trajet en charge,
  Retour à vide, Aller et retour identiques à vide / en charge) : coché (Oui/Non)
  et valeurs « De » / « À »

Feuille **Itinéraire 73** : uniquement les tronçons du département 73 du tableau
« 4. DESCRIPTION DU TRAJET ET DE L'ITINERAIRE », avec les colonnes
`À vide` / `En charge` (Oui/Non), `N° département` et `Itinéraire`.

Un exemple de sortie est fourni dans [`exemples/`](exemples/).

## Limites

- Conçu pour les PDF au format cerfa 15625*05 (« Demande d'autorisation individuelle
  de transport exceptionnel »), y compris dans une lettre de consultation.
- Les PDF scannés (images, sans texte) ne sont pas exploitables.

## Développement

Prérequis : [Bun](https://bun.sh).

```bash
bun install
bun run dev                 # interface locale (génère d'abord src/app.bundle.js)
bun run dev demande.pdf     # mode ligne de commande
bun run build:exe           # génère dist/PDF-vers-Excel.exe (Windows x64)
bun run build:linux         # génère le binaire de test Linux
```

Sources : `src/main.ts` (serveur local), `src/page.ts` (interface de conversion dans le navigateur), `src/extract.ts` (extraction
positionnelle du PDF), `src/build.ts` (génération du classeur Excel).
