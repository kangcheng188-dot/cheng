// Names, stories, label anchors and favourite viewing angles. The `tag` of each
// entry matches the id stamped on its voxels.
// view: [azimuth°, elevation°, distance] around `look`.
export const LANDMARKS = [
  { tag: 1, id: 'mbs', name: 'Marina Bay Sands', note: 'Three hotel towers that lean in pairs, opened in 2010.',
    anchor: [29, 48, -40], look: [28, 30, -44], view: [4, 17, 128], label: true },
  { tag: 18, id: 'skypark', name: 'Sands SkyPark', note: 'A boat-shaped deck with an infinity pool 57 storeys up.',
    anchor: [52, 66, -46], look: [28, 59, -46], view: [-28, 36, 78], label: false },
  { tag: 2, id: 'gardens', name: 'Gardens by the Bay', note: 'Supertrees up to 50 m tall, linked by an aerial walkway.',
    anchor: [76, 42, -14], look: [79, 18, -9], view: [28, 18, 92], label: true },
  { tag: 3, id: 'flowerdome', name: 'Flower Dome', note: 'A cool, column-free glasshouse with a baobab at its heart.',
    anchor: [68, 20, 52], look: [68, 8, 52], view: [22, 30, 70], label: true },
  { tag: 4, id: 'cloudforest', name: 'Cloud Forest', note: 'A misty mountain and indoor waterfall under glass.',
    anchor: [87, 27, 33], look: [85, 11, 33], view: [52, 24, 70], label: true },
  { tag: 5, id: 'merlion', name: 'The Merlion', note: 'Lion head, fish body: guardian of the bay since 1972.',
    anchor: [-25, 23, 6], look: [-21, 11, 7], view: [30, 13, 50], label: true },
  { tag: 6, id: 'flyer', name: 'Singapore Flyer', note: 'A 165 m observation wheel with 28 capsules.',
    anchor: [80, 60, -48], look: [80, 29, -48], view: [-12, 10, 108], label: true },
  { tag: 7, id: 'artscience', name: 'ArtScience Museum', note: 'Ten lotus fingers, each ending in a skylight.',
    anchor: [31, 25, -17], look: [31, 10, -17], view: [-32, 30, 62], label: true },
  { tag: 8, id: 'cbd', name: 'Central Business District', note: 'Raffles Place and its crowd of glass towers.',
    anchor: [-70, 74, -40], look: [-66, 27, -28], view: [30, 24, 150], label: true },
  { tag: 9, id: 'shophouses', name: 'Peranakan Shophouses', note: 'Pastel façades, timber shutters and five-foot ways.',
    anchor: [-61, 20, 29], look: [-61, 8, 29], view: [6, 22, 58], label: true },
  { tag: 10, id: 'hawker', name: 'Hawker Centre', note: 'Chicken rice, laksa and satay under a cast-iron roof.',
    anchor: [-60, 33, 61], look: [-60, 7, 64], view: [8, 33, 58], label: true },
  { tag: 11, id: 'esplanade', name: 'Esplanade', note: 'Theatres on the Bay, known fondly as "the Durians".',
    anchor: [-16, 20, -46], look: [-15, 7, -46], view: [-14, 32, 62], label: true },
  { tag: 12, id: 'helix', name: 'Helix Bridge', note: 'A footbridge wound from two steel strands like DNA.',
    anchor: [3, 15, 46], look: [3, 6, 46], view: [34, 24, 66], label: true },
  { tag: 13, id: 'fullerton', name: 'The Fullerton', note: 'The grand 1928 General Post Office, now a hotel.',
    anchor: [-45, 19, -10], look: [-45, 7, -9], view: [34, 28, 54], label: false },
  { tag: 14, id: 'mrt', name: 'Mass Rapid Transit', note: 'The island loop, calling at Bayfront station.',
    anchor: [-12, 19, 81], look: [-12, 10, 80], view: [16, 20, 62], label: true },
  { tag: 15, id: 'sentosa', name: 'Sentosa', note: 'A pocket of beach, palms and a candy-striped light.',
    anchor: [-150, 22, 58], look: [-148, 6, 58], view: [-18, 27, 82], label: true },
  { tag: 16, id: 'cablecar', name: 'Cable Car', note: 'Cabins swinging across to Sentosa.',
    anchor: [-124, 22, 38], look: [-124, 12, 38], view: [34, 18, 80], label: false },
  { tag: 17, id: 'plaque', name: "Collector's Plaque", note: '1°17′N 103°51′E. Singapore, in a box.',
    anchor: [0, -2, 96], look: [0, -9, 92], view: [0, 4, 82], label: false },
  { tag: 19, id: 'otters', name: 'Smooth-coated Otters', note: "Marina Bay's most beloved residents. Give way to the family.",
    anchor: null, look: [-10, 3, 2], view: [20, 32, 30], label: false },
  { tag: 20, id: 'boats', name: 'Bumboat River Cruise', note: 'Wooden lighters that once carried cargo up the river.',
    anchor: null, look: [0, 3, 10], view: [20, 32, 60], label: false },
  { tag: 21, id: 'train', name: 'MRT Train', note: 'Next station: Bayfront.',
    anchor: null, look: [0, 10, 0], view: [20, 28, 60], label: false },
];
export const byTag = new Map(LANDMARKS.map((l) => [l.tag, l]));
export const byId = new Map(LANDMARKS.map((l) => [l.id, l]));

export function viewPosition(look, [azimuth, elevation, distance]) {
  const a = (azimuth * Math.PI) / 180, e = (elevation * Math.PI) / 180;
  return [
    look[0] + Math.sin(a) * Math.cos(e) * distance,
    look[1] + Math.sin(e) * distance,
    look[2] + Math.cos(a) * Math.cos(e) * distance,
  ];
}
