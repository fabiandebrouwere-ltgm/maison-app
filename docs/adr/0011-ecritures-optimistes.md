# ADR-011 — Écritures optimistes avec « Annuler »

- **Statut :** Acceptée — 2026-11-28
- **Contexte :** l'API GitHub met 0,5 à 2 s par écriture ; attendre rendrait l'app lente.
- **Décision :**
  - **Ordre :** mise à jour immédiate de l'état, puis enregistrement, puis toast avec « Annuler ».
  - **Repas :** enregistrés par lots après 1,2 s d'inactivité.
  - **Erreur :** retour à l'état précédent et message.
- **Conséquences :** **+** App réactive, erreurs réversibles. **−** Les tests de bout en bout attendent le toast avant
  de vérifier l'état enregistré.
