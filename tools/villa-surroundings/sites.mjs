// Site settings per project (coordinates in the project's GLB, metres; z grows to the south).
export const SITES = {
  // Magnolia Trace — 65 townhomes. Street centre lines read from the model's own road markings and kerbs.
  magnolia: {
    bounds: [18.6, 358.4, -195.3, -27.2],
    ground: -0.03,
    flat: 30,
    roads: [
      // the street between the two rows of terraces (dashed centre line in the model), leaving the site to the west
      { width: 8, points: [[-120, -176], [-40, -164], [18.6, -155], [100, -137], [170, -112.5], [230, -98], [275, -85], [305, -82], [318, -74], [320, -50]] },
      // the main road along the south (curved kerbs in the model)
      { width: 10, points: [[-140, -62], [40, -50], [150, -50], [200, -54], [260, -50], [320, -44], [358, -36], [480, -20], [620, -10]] },
    ],
    innerTrees: 140,
    beltTrees: 220,
    farTrees: 520,
    houses: [[-60, -110, 0.2], [-70, -30, 0.1], [410, -110, 1.4], [420, -200, 1.5], [200, 40, -0.05], [90, 45, 0.1]],
    views: [
      ['Aerial', [320, 75, -5], [185, -2, -118], 45],
      ['Street view', [60, 1.7, -146.5], [140, 1.6, -126], 60],
      ['Entrance', [318.5, 1.7, -50], [296, 1.6, -86], 62],
      ['Pond & homes', [300, 28, -205], [230, -2, -140], 45],
      ["Bird's eye", [188.5, 330, -110], [188.5, 0, -111], 45],
      ['Back gardens', [40, 30, -250], [110, 0, -170], 45],
    ],
  },
  // Masterplan demo villa (Onyx Residences) — its own plot with lawn and a looping driveway that leaves to the south.
  aurelia: {
    bounds: [17.5, 82.5, -94.2, -27.2],
    ground: -0.02,
    flat: 35,
    roads: [{ width: 7.5, points: [[-260, -16.5], [-60, -16.5], [50, -16.5], [160, -16.5], [360, -16.5]] }],
    aprons: [[21.5, -27.2, 29.5, -20.75], [76, -27.2, 82.5, -20.75]],
    innerTrees: 0,
    beltTrees: 150,
    farTrees: 480,
    keepClear: [[15, -100, 85, -25]],
    houses: [[-15, -60, 0.05], [118, -62, -0.05], [-10, 12, 0.08], [50, 16, 0], [112, 14, -0.1], [50, -140, 1.57]],
    views: [
      ['Aerial', [-10, 42, 20], [50, 0, -60], 42],
      ['Street view', [12, 1.7, -14], [50, 1.6, -55], 58],
      ['Entrance', [26, 1.7, -24], [45, 1.6, -60], 62],
      ['Garden & pool', [12, 14, -82], [40, 0, -62], 50],
      ["Bird's eye", [50, 150, -60.5], [50, 0, -61], 40],
      ['From the back', [110, 24, -128], [55, 0, -60], 42],
    ],
  },
};
