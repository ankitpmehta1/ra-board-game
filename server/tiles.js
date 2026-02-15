// Complete tile definitions for Ra board game
// All counts match the retail rulebook v17

export const TILE_TYPES = {
    // Monuments (40 tiles, 8 types × 5 each) — score end of 3rd epoch only
    MONUMENT_STEP_PYRAMID: 'monument_step_pyramid',
    MONUMENT_TEMPLE: 'monument_temple',
    MONUMENT_SHRINE: 'monument_shrine',
    MONUMENT_MORTUARY: 'monument_mortuary',
    MONUMENT_STATUES: 'monument_statues',
    MONUMENT_OBELISKS: 'monument_obelisks',
    MONUMENT_PYRAMIDS: 'monument_pyramids',
    MONUMENT_SPHINX: 'monument_sphinx',

    // Pharaohs (25 tiles)
    PHARAOH: 'pharaoh',

    // Gods (8 tiles)
    GOD: 'god',

    // Gold (5 tiles)
    GOLD: 'gold',

    // Civilizations (25 tiles, 5 types × 5 each)
    CIV_ART: 'civ_art',
    CIV_RELIGION: 'civ_religion',
    CIV_WRITING: 'civ_writing',
    CIV_AGRICULTURE: 'civ_agriculture',
    CIV_ASTRONOMY: 'civ_astronomy',

    // River tiles
    FLOOD: 'flood',
    NILE: 'nile',

    // Ra tiles (30)
    RA: 'ra',

    // Disaster tiles (8 total)
    DISASTER_EARTHQUAKE: 'disaster_earthquake',   // destroys monuments (2)
    DISASTER_FUNERAL: 'disaster_funeral',          // destroys pharaohs (2)
    DISASTER_WAR: 'disaster_war',                  // destroys civilizations (2)
    DISASTER_DROUGHT: 'disaster_drought',          // destroys flood first, then nile (2)
};

export const TILE_CATEGORIES = {
    MONUMENT: 'monument',
    PHARAOH: 'pharaoh',
    GOD: 'god',
    GOLD: 'gold',
    CIVILIZATION: 'civilization',
    FLOOD: 'flood',
    NILE: 'nile',
    RA: 'ra',
    DISASTER: 'disaster',
};

// Map each tile type to its category
export function getTileCategory(tileType) {
    if (tileType.startsWith('monument_')) return TILE_CATEGORIES.MONUMENT;
    if (tileType.startsWith('civ_')) return TILE_CATEGORIES.CIVILIZATION;
    if (tileType.startsWith('disaster_')) return TILE_CATEGORIES.DISASTER;
    if (tileType === TILE_TYPES.PHARAOH) return TILE_CATEGORIES.PHARAOH;
    if (tileType === TILE_TYPES.GOD) return TILE_CATEGORIES.GOD;
    if (tileType === TILE_TYPES.GOLD) return TILE_CATEGORIES.GOLD;
    if (tileType === TILE_TYPES.FLOOD) return TILE_CATEGORIES.FLOOD;
    if (tileType === TILE_TYPES.NILE) return TILE_CATEGORIES.NILE;
    if (tileType === TILE_TYPES.RA) return TILE_CATEGORIES.RA;
    return null;
}

// Which disaster affects which category
export const DISASTER_TARGETS = {
    [TILE_TYPES.DISASTER_EARTHQUAKE]: TILE_CATEGORIES.MONUMENT,
    [TILE_TYPES.DISASTER_FUNERAL]: TILE_CATEGORIES.PHARAOH,
    [TILE_TYPES.DISASTER_WAR]: TILE_CATEGORIES.CIVILIZATION,
    [TILE_TYPES.DISASTER_DROUGHT]: 'river', // special: flood first, then nile
};

// Tile display info for the client
export const TILE_INFO = {
    [TILE_TYPES.MONUMENT_STEP_PYRAMID]: { name: 'Step Pyramid', emoji: '🔺', category: TILE_CATEGORIES.MONUMENT },
    [TILE_TYPES.MONUMENT_TEMPLE]: { name: 'Temple', emoji: '🏛️', category: TILE_CATEGORIES.MONUMENT },
    [TILE_TYPES.MONUMENT_SHRINE]: { name: 'Shrine', emoji: '⛩️', category: TILE_CATEGORIES.MONUMENT },
    [TILE_TYPES.MONUMENT_MORTUARY]: { name: 'Mortuary', emoji: '🪦', category: TILE_CATEGORIES.MONUMENT },
    [TILE_TYPES.MONUMENT_STATUES]: { name: 'Statues', emoji: '🗿', category: TILE_CATEGORIES.MONUMENT },
    [TILE_TYPES.MONUMENT_OBELISKS]: { name: 'Obelisks', emoji: '🗼', category: TILE_CATEGORIES.MONUMENT },
    [TILE_TYPES.MONUMENT_PYRAMIDS]: { name: 'Pyramids', emoji: '🔻', category: TILE_CATEGORIES.MONUMENT },
    [TILE_TYPES.MONUMENT_SPHINX]: { name: 'Sphinx', emoji: '🦁', category: TILE_CATEGORIES.MONUMENT },
    [TILE_TYPES.PHARAOH]: { name: 'Pharaoh', emoji: '👑', category: TILE_CATEGORIES.PHARAOH },
    [TILE_TYPES.GOD]: { name: 'God', emoji: '🙏', category: TILE_CATEGORIES.GOD },
    [TILE_TYPES.GOLD]: { name: 'Gold', emoji: '💰', category: TILE_CATEGORIES.GOLD },
    [TILE_TYPES.CIV_ART]: { name: 'Art', emoji: '🎨', category: TILE_CATEGORIES.CIVILIZATION },
    [TILE_TYPES.CIV_RELIGION]: { name: 'Religion', emoji: '☥', category: TILE_CATEGORIES.CIVILIZATION },
    [TILE_TYPES.CIV_WRITING]: { name: 'Writing', emoji: '✍️', category: TILE_CATEGORIES.CIVILIZATION },
    [TILE_TYPES.CIV_AGRICULTURE]: { name: 'Agriculture', emoji: '🌾', category: TILE_CATEGORIES.CIVILIZATION },
    [TILE_TYPES.CIV_ASTRONOMY]: { name: 'Astronomy', emoji: '⭐', category: TILE_CATEGORIES.CIVILIZATION },
    [TILE_TYPES.FLOOD]: { name: 'Flood', emoji: '🌊', category: TILE_CATEGORIES.FLOOD },
    [TILE_TYPES.NILE]: { name: 'Nile', emoji: '💧', category: TILE_CATEGORIES.NILE },
    [TILE_TYPES.RA]: { name: 'Ra', emoji: '☀️', category: TILE_CATEGORIES.RA },
    [TILE_TYPES.DISASTER_EARTHQUAKE]: { name: 'Earthquake', emoji: '💥', category: TILE_CATEGORIES.DISASTER },
    [TILE_TYPES.DISASTER_FUNERAL]: { name: 'Funeral', emoji: '⚰️', category: TILE_CATEGORIES.DISASTER },
    [TILE_TYPES.DISASTER_WAR]: { name: 'War', emoji: '⚔️', category: TILE_CATEGORIES.DISASTER },
    [TILE_TYPES.DISASTER_DROUGHT]: { name: 'Drought', emoji: '☠️', category: TILE_CATEGORIES.DISASTER },
};

// Which tiles are kept between epochs (left side of player board) vs discarded (right side)
// Kept: Monuments, Pharaohs, River (Nile + Flood)
// Discarded: Gods, Gold, Civilizations
export function isTileKeptBetweenEpochs(tileType) {
    const cat = getTileCategory(tileType);
    return cat === TILE_CATEGORIES.MONUMENT ||
        cat === TILE_CATEGORIES.PHARAOH ||
        cat === TILE_CATEGORIES.NILE ||
        cat === TILE_CATEGORIES.FLOOD;
}

// Tile distribution — how many of each go in the bag
const TILE_DISTRIBUTION = [
    // Monuments: 5 each
    { type: TILE_TYPES.MONUMENT_STEP_PYRAMID, count: 5 },
    { type: TILE_TYPES.MONUMENT_TEMPLE, count: 5 },
    { type: TILE_TYPES.MONUMENT_SHRINE, count: 5 },
    { type: TILE_TYPES.MONUMENT_MORTUARY, count: 5 },
    { type: TILE_TYPES.MONUMENT_STATUES, count: 5 },
    { type: TILE_TYPES.MONUMENT_OBELISKS, count: 5 },
    { type: TILE_TYPES.MONUMENT_PYRAMIDS, count: 5 },
    { type: TILE_TYPES.MONUMENT_SPHINX, count: 5 },
    // Pharaohs
    { type: TILE_TYPES.PHARAOH, count: 25 },
    // Gods
    { type: TILE_TYPES.GOD, count: 8 },
    // Gold
    { type: TILE_TYPES.GOLD, count: 5 },
    // Civilizations: 5 each
    { type: TILE_TYPES.CIV_ART, count: 5 },
    { type: TILE_TYPES.CIV_RELIGION, count: 5 },
    { type: TILE_TYPES.CIV_WRITING, count: 5 },
    { type: TILE_TYPES.CIV_AGRICULTURE, count: 5 },
    { type: TILE_TYPES.CIV_ASTRONOMY, count: 5 },
    // River
    { type: TILE_TYPES.FLOOD, count: 12 },
    { type: TILE_TYPES.NILE, count: 25 },
    // Ra
    { type: TILE_TYPES.RA, count: 30 },
    // Disasters
    { type: TILE_TYPES.DISASTER_EARTHQUAKE, count: 2 },
    { type: TILE_TYPES.DISASTER_FUNERAL, count: 2 },
    { type: TILE_TYPES.DISASTER_WAR, count: 4 },
    { type: TILE_TYPES.DISASTER_DROUGHT, count: 2 },
];

// Fisher-Yates shuffle
function shuffle(array) {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

// Create a full shuffled tile bag
export function createTileBag() {
    const tiles = [];
    let id = 0;
    for (const { type, count } of TILE_DISTRIBUTION) {
        for (let i = 0; i < count; i++) {
            tiles.push({ id: id++, type });
        }
    }
    return shuffle(tiles);
}

// Check if a tile is a disaster tile
export function isDisasterTile(tileType) {
    return getTileCategory(tileType) === TILE_CATEGORIES.DISASTER;
}

// Check if a tile is a God tile
export function isGodTile(tileType) {
    return tileType === TILE_TYPES.GOD;
}

// Get all monument types
export function getMonumentTypes() {
    return [
        TILE_TYPES.MONUMENT_STEP_PYRAMID,
        TILE_TYPES.MONUMENT_TEMPLE,
        TILE_TYPES.MONUMENT_SHRINE,
        TILE_TYPES.MONUMENT_MORTUARY,
        TILE_TYPES.MONUMENT_STATUES,
        TILE_TYPES.MONUMENT_OBELISKS,
        TILE_TYPES.MONUMENT_PYRAMIDS,
        TILE_TYPES.MONUMENT_SPHINX,
    ];
}

// Get all civilization types
export function getCivilizationTypes() {
    return [
        TILE_TYPES.CIV_ART,
        TILE_TYPES.CIV_RELIGION,
        TILE_TYPES.CIV_WRITING,
        TILE_TYPES.CIV_AGRICULTURE,
        TILE_TYPES.CIV_ASTRONOMY,
    ];
}
