const COLORS = ["red", "yellow", "green", "blue"];

// Builds the existing Color Clash base deck. Each card is an object with a unique id.
export function buildDeck() {
  const deck = [];
  let id = 0;

  const add = (color, value, type) => {
    deck.push({ id: id++, color, value, type });
  };

  for (const color of COLORS) {
    add(color, "0", "number");
    for (let n = 1; n <= 9; n++) {
      add(color, String(n), "number");
      add(color, String(n), "number");
    }
    for (let i = 0; i < 2; i++) {
      add(color, "Skip", "skip");
      add(color, "Rev", "reverse");
      add(color, "+2", "draw2");
    }
  }

  for (let i = 0; i < 4; i++) {
    add("black", "W", "wild");
    add("black", "+4", "wild4");
  }

  return deck;
}

// Returns a new shuffled copy of the deck using the Fisher-Yates method.
export function shuffle(deck) {
  const shuffled = [...deck];
  const crypto=globalThis.crypto;
  const random=crypto?.getRandomValues?new Uint32Array(256):null;
  let cursor=256;
  function nextRandom(){if(cursor===random.length){crypto.getRandomValues(random);cursor=0}return random[cursor++]}
  for (let i = shuffled.length - 1; i > 0; i--) {
    const n=i+1;let j;
    if(random){const limit=Math.floor(0x100000000/n)*n;let r;do{r=nextRandom()}while(r>=limit);j=r%n}else j=Math.floor(Math.random()*n);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}
