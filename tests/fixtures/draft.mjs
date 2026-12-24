// Invented content for tests. Nothing here comes from the real list.
const sources = ["https://a.example/guide", "https://b.example/guide"];

const part = (place, what, extra = {}) => ({
  place,
  chapter: 1,
  mayOpenEarlier: false,
  until: null,
  urgent: false,
  who: null,
  hours: null,
  time: null,
  needs: [],
  edition: null,
  unconfirmed: false,
  spots: [],
  what,
  steps: null,
  clue: `The errand near ${place}`,
  sources: [...sources],
  disagreement: null,
  ...extra,
});

export const fixtureDraft = [
  {
    id: 1,
    area: "North",
    size: "mission",
    kind: "mission",
    title: "Zebra Parade",
    names: ["Zebra"],
    pickedBy: [],
    parts: [part("Old water tower", "A short march past the tower.", { clue: "Marching with Zebra", until: 1, spots: [{ x: 200, y: 150, around: 0 }] })],
  },
  {
    id: 2,
    area: "North",
    size: "job",
    kind: "mission",
    title: "Quiet Teapot",
    names: ["Teapot"],
    pickedBy: [],
    parts: [
      part("Corner diner", "Order something to drink.", { chapter: 2, who: "either", spots: [{ x: 300, y: 200, around: 0 }] }),
      part("Bus depot", "Carry a parcel across town.", { chapter: 2, who: "either" }),
      part("Hill road lay-by", "Return what was borrowed.", { chapter: 3, who: "either", spots: [{ x: 320, y: 260, around: 0 }, { x: 420, y: 260, around: 0 }] }),
    ],
  },
  {
    id: 3,
    area: "Coast",
    size: "watch",
    kind: "encounter",
    title: "Velvet Anchor",
    names: ["Anchor"],
    pickedBy: [...sources],
    parts: [part("Open water", "Something soft drifts past.", { clue: "The thing floating by", needs: ["a boat"], steps: "Leave it, swim, wait.", spots: [{ x: 700, y: 800, around: 60 }] })],
  },
];
