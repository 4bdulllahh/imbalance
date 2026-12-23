/** Plain-English explanations behind the words a newcomer won't know. One or two sentences each. */
export const GLOSSARY = {
  tradeup: {
    word: "Trade-up",
    text: "A contract in CS2 where you give up 10 skins of one rarity and get 1 random skin of the next rarity. With 5 red (Covert) skins you get a knife or gloves.",
  },
  rarity: {
    word: "Rarity",
    text: "How rare a skin is, shown by its colour. From common to rare: white, light blue, blue, purple, pink, red. Knives and gloves are gold.",
  },
  float: {
    word: "Float",
    text: "A number from 0 to 1 that says how worn a skin looks. Lower is cleaner and usually worth more. It never changes.",
  },
  wear: {
    word: "Wear",
    text: "The name for a range of floats, from cleanest to most worn: Factory New, Minimal Wear, Field-Tested, Well-Worn, Battle-Scarred.",
  },
  average: {
    word: "Average profit",
    text: "What you would make per trade-up if you did the same one many times, after fees. A single try can end far above or below it.",
  },
  chance: {
    word: "Chance to profit",
    text: "How likely it is that the one item you get sells for more than you paid for everything, after fees.",
  },
  hold: {
    word: "Trade lock",
    text: "After you get a skin by trade, Steam locks it for a few days. Until it unlocks you can't sell it, trade it or use it in a trade-up.",
  },
  risky: {
    word: "Risky",
    text: "The profit depends on skins that almost never sell or have no price. You may not find a buyer at the price shown.",
  },
  usual: {
    word: "Usual price",
    text: "The middle price of all sales in the last 30 days: half sold for more, half for less. One odd sale doesn't change it.",
  },
  fee: {
    word: "Fee",
    text: "What the marketplace keeps when you sell: Steam about 13%, Skinport 8%, CSFloat 2%. Every profit shown already has it taken off.",
  },
  pattern: {
    word: "Pattern number",
    text: "A number from 0 to 1000 that decides how the paint sits on a skin. CS2 calls it Pattern Template: inspect your skin and open the info icon. On a few finishes, rare ones sell for far more.",
  },
} as const;
export type GlossaryKey = keyof typeof GLOSSARY;
