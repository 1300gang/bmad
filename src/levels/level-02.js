// Niveau 2 — les mouches arrivent : il faut aussi viser ce qui vole.
// Format : voir levelFormat.js

export default {
  version: 1,
  id: 'level-02',
  title: 'Ce qui bourdonne',
  startingGold: 400,
  story: {
    intro: 'Les nuits sont devenues bruyantes.\n\nUn bourdonnement tourne autour de la tête, et ne se pose jamais là où on l’attend.',
    chapters: {
      2: 'On ne chasse pas ce qui vole comme on chasse ce qui rampe.',
      4: 'Tout arrive en même temps. Respire.',
    },
    outro: 'Silence.\n\nOn entend de nouveau ses propres pensées.',
  },
  waves: [
    { spawner: [
      { maux: 'ANT', count: 5, delay: 1.0 },
      { maux: 'FLY', count: 2, delay: 1.5, wait: 2 },
    ] },
    { spawner: [
      { maux: 'FLY', count: 4, delay: 1.2 },
      { maux: 'ANT', count: 4, delay: 0.8 },
    ] },
    { spawner: [
      { maux: 'BEETLE', count: 2, delay: 3.0 },
      { maux: 'ANT',    count: 6, delay: 0.7, wait: 1 },
    ] },
    { spawner: [
      { maux: 'ANT',    count: 6, delay: 0.6 },
      { maux: 'FLY',    count: 4, delay: 0.8, wait: 2 },
      { maux: 'BEETLE', count: 2, delay: 2.5, wait: 2 },
    ] },
  ],
};
