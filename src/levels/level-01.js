// Niveau 1 — découverte : des fourmis seulement, un scarabée à la fin.
// Format : voir levelFormat.js

export default {
  version: 1,
  id: 'level-01',
  title: 'Les premières fourmis',
  startingGold: 350,
  story: {
    intro: 'Ça a commencé par un fourmillement.\n\nRien de grave. Un picotement sur la joue, qu’on chasse d’un revers de main.',
    chapters: {
      2: 'Elles sont revenues. Plus nombreuses, comme si elles avaient trouvé un chemin.',
      3: 'Quelque chose de plus lourd marche avec elles.',
    },
    outro: 'Le fourmillement s’est tu.\n\nPour l’instant, ce visage est à toi.',
  },
  waves: [
    { spawner: [
      { maux: 'ANT', count: 4, delay: 1.4 },
    ] },
    { spawner: [
      { maux: 'ANT', count: 6, delay: 1.0 },
    ] },
    { spawner: [
      { maux: 'ANT',    count: 6, delay: 0.9 },
      { maux: 'BEETLE', count: 1, delay: 0, wait: 2 },
    ] },
  ],
};
