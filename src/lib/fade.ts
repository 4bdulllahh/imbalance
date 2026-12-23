/**
 * Fade percentages from the pattern number, with the game's own random number generator.
 * Follows csgo-fade-percentage-calculator by chescos (MIT, see data/NOTICE.md), so the
 * numbers match CSFloat and Skinport.
 */
type Range = readonly [from: number, to: number];
type Finish = {
  weapons: readonly string[];
  /** Weapons whose best fade is the lowest value. */
  reversed: readonly string[];
};
const FINISHES: Record<string, Finish> = {
  Fade: {
    weapons: [
      ..."AWP,Glock-18,M4A1-S,MAC-10,MP7,R8 Revolver,UMP-45,Bayonet,Shadow Daggers".split(
        ",",
      ),
      ..."Karambit,M9 Bayonet".split(","),
      ..."Bowie,Butterfly,Classic,Falchion,Flip,Gut,Huntsman,Kukri,Navaja,Nomad,Paracord,Skeleton,Stiletto,Survival,Talon,Ursus"
        .split(",")
        .map((k) => `${k} Knife`),
    ],
    reversed: ["AWP", "Karambit", "MP7", "Talon Knife"],
  },
  "Amber Fade": {
    weapons: "AUG,Galil AR,MAC-10,P2000,R8 Revolver,Sawed-Off".split(","),
    reversed: [],
  },
  "Acid Fade": { weapons: ["SSG 08"], reversed: ["SSG 08"] },
};
const ROTATE: Range = [-55, -65];
/** Finishes that also shift sideways, or only do that. */
const SPECIAL: Record<string, { x: Range; rotate: Range }> = {
  "MP7 | Fade": { x: [-0.9, -0.3], rotate: ROTATE },
  "M4A1-S | Fade": { x: [-0.14, 0.05], rotate: [-45, -45] },
  "SSG 08 | Acid Fade": { x: [-2.4, -2.1], rotate: ROTATE },
};

/** Source engine's random stream for one pattern number. */
function random(seed: number) {
  let idum = seed ? -seed : 0;
  let iy = 0;
  const iv: number[] = [];
  const step = () => {
    const k = Math.floor(idum / 127773);
    idum = 16807 * (idum - k * 127773) - 2836 * k;
    if (idum < 0) idum += 2147483647;
  };
  return ([from, to]: Range) => {
    if (idum <= 0 || !iy) {
      idum = -idum < 1 ? 1 : -idum;
      for (let j = 39; j >= 0; j--) {
        step();
        if (j < 32) iv[j] = idum;
      }
      iy = iv[0];
    }
    step();
    const j = Math.floor(iy / (1 + 2147483646 / 32));
    iy = iv[j];
    iv[j] = idum;
    return Math.min(iy / 2147483647, 1 - 1.2e-7) * (to - from) + from;
  };
}

export function hasFade(weapon: string, finish: string): boolean {
  return FINISHES[finish]?.weapons.includes(weapon) ?? false;
}

/** Fade percentage (80 to 100) for pattern numbers 0 to 1000. */
export function fadePercentages(weapon: string, finish: string): number[] {
  const special = SPECIAL[`${weapon} | ${finish}`];
  const values = Array.from({ length: 1001 }, (_, seed) => {
    const next = random(seed);
    const x = next(special?.x ?? [1, 1]);
    next([0, 0]); // the sideways shift the other way, same for every pattern
    const rotate = next(special?.rotate ?? ROTATE);
    return special
      ? special.rotate[0] === special.rotate[1]
        ? x
        : x * rotate
      : rotate;
  });
  const reversed = FINISHES[finish].reversed.includes(weapon);
  const best = reversed ? Math.min(...values) : Math.max(...values);
  const worst = reversed ? Math.max(...values) : Math.min(...values);
  return values.map((v) => 80 + (20 * (worst - v)) / (worst - best));
}
