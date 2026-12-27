/** The villa — 34 Onyx Renders stills (37 received; 3 near-duplicates left out). Files: web/public/renders/villa/gallery/ (client files, not in git). */
export type VillaRender = { slug: string; title: string; caption: string; source: string };
export const VILLA_GALLERY: { id: string; title: string; renders: VillaRender[] }[] = [
  { id: "exterior", title: "Exterior", renders: [
    { slug: "arrival-approach", title: "Arrival", caption: "The approach along the garden path", source: "c1.png" },
    { slug: "front-entrance", title: "Front entrance", caption: "Columns and the double-height door", source: "c2.png" },
    { slug: "side-elevation", title: "Side elevation", caption: "Terraces and balconies on both floors", source: "c.png" },
    { slug: "garden-front", title: "Garden front", caption: "Lawns over the lower level and garage", source: "B.png" },
    { slug: "side-lawn", title: "Side lawn", caption: "Ramp down to the lower level", source: "B1.png" },
    { slug: "rear-terraces", title: "Rear terraces", caption: "Stepped lawns and the pool deck", source: "b2.png" },
    { slug: "terraced-lawns", title: "Terraced lawns", caption: "The whole house from the garden", source: "b3.png" },
  ] },
  { id: "foyer", title: "Foyer & stairs", renders: [
    { slug: "grand-foyer", title: "Grand foyer", caption: "Double height, glass to the garden", source: "7.png" },
    { slug: "twin-staircase", title: "Twin staircase", caption: "The sweeping stair to the first floor", source: "6.png" },
    { slug: "upper-landing", title: "Upper landing", caption: "Looking down into the foyer", source: "A_24 - Photo.png" },
    { slug: "stair-hall", title: "Stair hall", caption: "Wrought-iron balustrade", source: "A_4 - Photo.png" },
  ] },
  { id: "living", title: "Living", renders: [
    { slug: "living-room", title: "Living room", caption: "Floor-to-ceiling glass over the pool", source: "A_2 - Photo.png" },
    { slug: "living-fireplace", title: "Living \u00b7 fireplace", caption: "Linear fire and stone wall", source: "A_6 - Photo.png" },
    { slug: "fireplace-wall", title: "Fireplace wall", caption: "Art wall and garden view", source: "A_7 - Photo.png" },
    { slug: "family-lounge", title: "Family lounge", caption: "Open to the garden", source: "A_18 - Photo.png" },
    { slug: "lounge-stair", title: "Lounge \u00b7 open stair", caption: "Timber treads and planting", source: "A_19 - Photo.png" },
    { slug: "lounge-seating", title: "Lounge seating", caption: "Conversation corner", source: "A_20 - Photo.png" },
    { slug: "lounge-above", title: "Lounge from above", caption: "View from the first floor", source: "A_21 - Photo.png" },
    { slug: "sitting-room", title: "Sitting room", caption: "Lower-level lounge", source: "A_25 - Photo.png" },
  ] },
  { id: "dining", title: "Dining & kitchen", renders: [
    { slug: "glass-dining", title: "Glass dining room", caption: "Dining pavilion beside the brick wall", source: "A_10 - Photo.png" },
    { slug: "dining", title: "Dining", caption: "Seats ten under pendant lights", source: "A_11 - Photo.png" },
    { slug: "dining-garden", title: "Dining \u00b7 garden view", caption: "Glass on two sides", source: "A_12 - Photo.png" },
    { slug: "dining-detail", title: "Dining detail", caption: "Marble table and art", source: "A_13 - Photo.png" },
    { slug: "hall-art-wall", title: "Hall", caption: "Art wall and timber doors", source: "A_14 - Photo.png" },
    { slug: "kitchen", title: "Kitchen", caption: "Black cabinetry and marble island", source: "A_15 - Photo.png" },
    { slug: "kitchen-island", title: "Kitchen island", caption: "Breakfast bar for four", source: "A_16 - Photo.png" },
    { slug: "kitchen-living", title: "Kitchen to living", caption: "One open space", source: "A_17 - Photo.png" },
  ] },
  { id: "leisure", title: "Leisure", renders: [
    { slug: "games-room", title: "Games room", caption: "Snooker and table tennis", source: "A_26 - Photo.png" },
    { slug: "snooker-bar", title: "Snooker & bar", caption: "Lower level, open to the lawn", source: "A_27 - Photo.png" },
    { slug: "bar", title: "Bar", caption: "Backlit bottle wall", source: "A_28 - Photo.png" },
  ] },
  { id: "outdoor", title: "Outdoor", renders: [
    { slug: "courtyard-pool", title: "Courtyard pool", caption: "At the heart of the home", source: "A_8 - Photo.png" },
    { slug: "garden-terrace", title: "Garden terrace", caption: "Outdoor living by the pool", source: "8.png" },
    { slug: "garden-lounge", title: "Garden lounge", caption: "Shade and planting", source: "A_9 - Photo.png" },
    { slug: "lawn-terrace", title: "Lawn terrace", caption: "Sun loungers on the lawn", source: "A_23 - Photo.png" },
  ] },
];
export const villaRenderSrc = (slug: string, small = false) => `/renders/villa/gallery/${slug}${small ? "-960" : ""}.webp`;
