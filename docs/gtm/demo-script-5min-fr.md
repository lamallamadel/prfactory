# Demo script (5 minutes) — PR Factory Cloud

## Setup
- Avoir 1 zone policy (allowlists + budgets)
- Avoir 1 intent BackendApiIntent (ou SdkIntent / FrontendIntent)

## Script
1) **Zones**
   - UI `/zones`: créer une zone (policy JSON)
2) **Intents**
   - UI `/intents`: choisir preset “Backend API”, créer l’intent (repo/ref/zoneId)
3) **Run**
   - UI `/runs`: lancer le run (queued → completed)
4) **PR**
   - Ouvrir l’URL PR : branch `agent/*`
   - Montrer le commentaire “Evidence”
5) **KPIs**
   - UI `/kpis`: pass rate, median time-to-first-pass, executor minutes, denials
6) **POC report export**
   - UI `/report`: download Markdown + CSV

## Closing (20s)
- “On ne remplace pas votre CI — on produit des PR qui passent votre CI avec governance + audit.”
