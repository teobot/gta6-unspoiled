// Invented content for tests. Nothing here comes from the real list.
const sources = ["https://a.example/guide", "https://b.example/guide"];

const part = (place, what, extra = {}) => ({
  place,
  chapter: 1,
  mayOpenEarlier: false,
  until: null,
  urgent: false,
  who: null,
  time: null,
  needs: [],
  edition: null,
  unconfirmed: false,
  what,
  steps: null,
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
    parts: [part("Old water tower", "A short march past the tower.", { until: 1 })],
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
      part("Corner diner", "Order something to drink.", { chapter: 2, who: "either" }),
      part("Bus depot", "Carry a parcel across town.", { chapter: 2, who: "either" }),
      part("Hill road lay-by", "Return what was borrowed.", { chapter: 3, who: "either" }),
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
    parts: [part("Open water", "Something soft drifts past.", { needs: ["a boat"], steps: "Leave it, swim, wait." })],
  },
];
