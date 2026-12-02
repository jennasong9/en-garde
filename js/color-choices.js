// The colors people can give to session types and goal tags. Pure logic: no DOM, no storage. A
// "scheme" is one such set: the colors on offer and each key's default. A choice is saved as
// { key: colorId }, and within a scheme no two keys ever share a color. The colors themselves
// (light and dark versions) are variables in css/style.css.

// Session types (`--swatch-<id>`).
export const SESSION_COLOR_SCHEME = {
  names: {
    steel: 'Steel blue',
    olive: 'Olive',
    brick: 'Brick',
    teal: 'Teal',
    gold: 'Gold',
    stone: 'Stone',
    lavender: 'Lavender',
    pink: 'Pink',
    orange: 'Orange',
    indigo: 'Indigo',
    brown: 'Brown',
    forest: 'Forest',
  },
  defaults: {
    footwork: 'steel',
    blade: 'olive',
    bout: 'brick',
    strength: 'gold',
    rest: 'stone',
    tournament: 'teal',
    other: 'lavender',
  },
};

// Goal tags: pastels for the sticky notes (`--note-<id>-pin` and `--note-<id>-paper`).
export const GOAL_COLOR_SCHEME = {
  names: {
    lavender: 'Lavender',
    peach: 'Peach',
    sky: 'Sky blue',
    butter: 'Butter',
    mint: 'Mint',
    rose: 'Rose',
    aqua: 'Aqua',
    sage: 'Sage',
    lilac: 'Lilac',
    sand: 'Sand',
  },
  defaults: {
    technique: 'lavender',
    competition: 'peach',
    tactics: 'sky',
    fitness: 'butter',
  },
};

// A full, duplicate-free color for every key from whatever was saved. A missing, unknown or
// repeated saved color gives that key its default, or the first free color if the default is taken.
export function normalizeColors(scheme, saved) {
  const colors = {};
  const taken = new Set();
  const give = (key, color) => {
    colors[key] = color;
    taken.add(color);
  };
  const keys = Object.keys(scheme.defaults);
  for (const key of keys) {
    const color = saved?.[key];
    if (Object.hasOwn(scheme.names, color) && !taken.has(color)) give(key, color);
  }
  for (const key of keys) {
    if (colors[key]) continue;
    const fallback = scheme.defaults[key];
    give(key, taken.has(fallback) ? Object.keys(scheme.names).find((color) => !taken.has(color)) : fallback);
  }
  return colors;
}

// The key that is using `color`, other than `key` itself, or null when it is free for `key`.
export function keyUsingColor(colors, key, color) {
  return Object.keys(colors).find((other) => other !== key && colors[other] === color) ?? null;
}

// The colors after giving `key` the color. If another key is using it, the two swap, so no two ever
// match. A color the scheme does not offer changes nothing.
export function giveColor(scheme, colors, key, color) {
  if (!Object.hasOwn(scheme.names, color)) return colors;
  const other = keyUsingColor(colors, key, color);
  return { ...colors, ...(other ? { [other]: colors[key] } : {}), [key]: color };
}
