# ADR-016 — Température de l'eau estimée par un modèle recalé aux relevés

- **Statut :** Acceptée — 2026-11-28
- **Contexte :** piscine naturelle d'environ 15 m³, sans capteur. Un projet Arduino de capteurs est envisagé à part.
- **Décision :**
  - **Modèle du premier ordre :**
    `eau += k × (tMoy + solarGain × rayonnement + biais − eau)`, avec `k = 0,22` et `solarGain = 0,25`.
  - **Recalage :** un relevé au thermomètre (hebdomadaire) remplace l'estimation du jour, et `biais += 0,5 × écart`,
    borné à ±6 °C.
  - **Confiance affichée :**
    - *mesurée* : relevé de moins de 1 jour ;
    - *recalée* : relevé de moins de 21 jours ;
    - *approximative* : au-delà.
- **Conséquences :** **+** Utile dès le premier jour, s'améliore avec les relevés. **−** Approximatif sans relevé
  récent. Si des capteurs arrivent, ils écriront des `readings` et le modèle restera inchangé.
