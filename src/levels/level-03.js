// Niveau 3 — la nuée : tout à la fois, vagues longues et serrées.
// Format : voir levelFormat.js

export default {
  version: 1,
  id: 'level-03',
  title: 'La nuée',
  startingGold: 400,
  story: {
    intro: 'Il y a des jours où tout s’abat d’un coup.\n\nLes petites choses, les lourdes, et celles qui tournent sans cesse.',
    chapters: {
      3: 'Tenir. Pas tout réparer : juste tenir ce qui compte.',
      5: 'C’est la dernière. On le sent.',
    },
    outro: 'Ce qui reste de ton visage est encore à toi.\n\nCe que tu as sauvé, tu l’as choisi.',
  },
  waves: [
    { spawner: [
      { maux: 'ANT', count: 8, delay: 0.5 },
      { maux: 'FLY', count: 4, delay: 0.5, wait: 1 },
    ] },
    { spawner: [
      { maux: 'BEETLE', count: 4, delay: 1.6 },
      { maux: 'FLY',    count: 6, delay: 0.5, wait: 1 },
    ] },
    { spawner: [
      { maux: 'ANT',    count: 12, delay: 0.35 },
      { maux: 'BEETLE', count: 3,  delay: 1.5, wait: 0.5 },
    ] },
    { spawner: [
      { maux: 'FLY',    count: 10, delay: 0.4 },
      { maux: 'ANT',    count: 10, delay: 0.4, wait: 1.5 },
      { maux: 'BEETLE', count: 2,  delay: 1.0, wait: 1 },
    ] },
    { spawner: [
      { maux: 'ANT',    count: 12, delay: 0.35 },
      { maux: 'BEETLE', count: 5,  delay: 1.2, wait: 0.5 },
      { maux: 'FLY',    count: 10, delay: 0.35, wait: 1 },
    ] },
  ],
};
