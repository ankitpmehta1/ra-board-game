// Scoring helpers for Ra board game — all rules from the rulebook
import { getTileCategory, TILE_CATEGORIES, getMonumentTypes, getCivilizationTypes } from './tiles.js';

/**
 * Score Pharaoh tiles for all players.
 * Most pharaohs: +5 pts. Fewest pharaohs: -2 pts.
 * Ties get full points. If all same, no change.
 */
export function scorePharaohs(players) {
    const counts = players.map(p => {
        return p.tiles.filter(t => getTileCategory(t.type) === TILE_CATEGORIES.PHARAOH).length;
    });

    const max = Math.max(...counts);
    const min = Math.min(...counts);

    const deltas = counts.map(() => 0);

    if (max === min) return deltas; // All same, no change

    for (let i = 0; i < players.length; i++) {
        if (counts[i] === max) deltas[i] = 5;
        if (counts[i] === min) deltas[i] += -2;
    }

    return deltas;
}

/**
 * Score Nile and Flood tiles for a single player.
 * 1 pt per Flood tile.
 * 1 pt per Nile tile ONLY if player has at least 1 Flood.
 */
export function scoreNileFlood(player) {
    const floodCount = player.tiles.filter(t => getTileCategory(t.type) === TILE_CATEGORIES.FLOOD).length;
    const nileCount = player.tiles.filter(t => getTileCategory(t.type) === TILE_CATEGORIES.NILE).length;

    let points = floodCount; // 1 pt per Flood
    if (floodCount > 0) {
        points += nileCount; // 1 pt per Nile only if have Flood
    }
    return points;
}

/**
 * Score God tiles for a single player.
 * 2 pts per unspent God tile.
 */
export function scoreGods(player) {
    const godCount = player.tiles.filter(t => getTileCategory(t.type) === TILE_CATEGORIES.GOD).length;
    return godCount * 2;
}

/**
 * Score Gold tiles for a single player.
 * 3 pts per Gold tile.
 */
export function scoreGold(player) {
    const goldCount = player.tiles.filter(t => getTileCategory(t.type) === TILE_CATEGORIES.GOLD).length;
    return goldCount * 3;
}

/**
 * Score Civilization tiles for a single player.
 * 0 types: -5 pts
 * 1-2 types: 0 pts
 * 3 types: 5 pts
 * 4 types: 10 pts
 * 5 types: 15 pts
 * Only score largest set.
 */
export function scoreCivilizations(player) {
    const civTypes = getCivilizationTypes();
    const uniqueTypes = new Set();

    for (const tile of player.tiles) {
        if (getTileCategory(tile.type) === TILE_CATEGORIES.CIVILIZATION) {
            uniqueTypes.add(tile.type);
        }
    }

    const count = uniqueTypes.size;
    if (count === 0) return -5;
    if (count <= 2) return 0;
    if (count === 3) return 5;
    if (count === 4) return 10;
    return 15; // 5 types
}

/**
 * Score Monument tiles for a single player (3rd epoch only).
 * MULTIPLICITY: Each group of 3/4/5 identical monuments = 5/10/15 pts
 * DIVERSITY: 1-6 different types = 1 pt each; 7 types = 10 pts; 8 types = 15 pts
 */
export function scoreMonuments(player) {
    const monumentTypes = getMonumentTypes();
    const typeCounts = {};

    for (const type of monumentTypes) {
        typeCounts[type] = 0;
    }

    for (const tile of player.tiles) {
        if (getTileCategory(tile.type) === TILE_CATEGORIES.MONUMENT) {
            typeCounts[tile.type] = (typeCounts[tile.type] || 0) + 1;
        }
    }

    // Multiplicity scoring
    let multiplicityPoints = 0;
    for (const type of monumentTypes) {
        const count = typeCounts[type] || 0;
        if (count >= 5) multiplicityPoints += 15;
        else if (count >= 4) multiplicityPoints += 10;
        else if (count >= 3) multiplicityPoints += 5;
    }

    // Diversity scoring
    let diversityCount = 0;
    for (const type of monumentTypes) {
        if ((typeCounts[type] || 0) > 0) diversityCount++;
    }

    let diversityPoints = 0;
    if (diversityCount >= 8) diversityPoints = 15;
    else if (diversityCount >= 7) diversityPoints = 10;
    else diversityPoints = diversityCount; // 1 pt each for 1-6

    return multiplicityPoints + diversityPoints;
}

/**
 * Score sun disks at end of game (3rd epoch only).
 * Highest total: +5 pts. Lowest total: -5 pts.
 * Ties get full points. If all same, no change.
 */
export function scoreSunDisks(players) {
    const totals = players.map(p => {
        // Sum all sun disks (both face-up and face-down)
        const faceUp = p.sunDisks.reduce((sum, d) => sum + d, 0);
        const faceDown = p.usedSunDisks.reduce((sum, d) => sum + d, 0);
        return faceUp + faceDown;
    });

    const max = Math.max(...totals);
    const min = Math.min(...totals);

    const deltas = totals.map(() => 0);

    if (max === min) return deltas; // All same

    for (let i = 0; i < players.length; i++) {
        if (totals[i] === max) deltas[i] = 5;
        if (totals[i] === min) deltas[i] += -5;
    }

    return deltas;
}

/**
 * Full epoch scoring. Returns array of { playerId, breakdown, total }
 * In epochs 1 & 2: score everything except monuments.
 * In epoch 3: score everything including monuments + sun disks.
 */
export function scoreEpoch(players, epoch) {
    const results = players.map(p => ({
        playerId: p.id,
        playerName: p.name,
        breakdown: {},
        total: 0,
    }));

    // Pharaohs (all epochs)
    const pharaohDeltas = scorePharaohs(players);
    for (let i = 0; i < players.length; i++) {
        results[i].breakdown.pharaohs = pharaohDeltas[i];
        results[i].total += pharaohDeltas[i];
    }

    // Per-player scoring (all epochs)
    for (let i = 0; i < players.length; i++) {
        const nileFlood = scoreNileFlood(players[i]);
        const gods = scoreGods(players[i]);
        const gold = scoreGold(players[i]);
        const civs = scoreCivilizations(players[i]);

        results[i].breakdown.nileFlood = nileFlood;
        results[i].breakdown.gods = gods;
        results[i].breakdown.gold = gold;
        results[i].breakdown.civilizations = civs;

        results[i].total += nileFlood + gods + gold + civs;
    }

    // Monuments (3rd epoch only)
    if (epoch === 3) {
        for (let i = 0; i < players.length; i++) {
            const monuments = scoreMonuments(players[i]);
            results[i].breakdown.monuments = monuments;
            results[i].total += monuments;
        }

        // Sun disks (3rd epoch only)
        const sunDiskDeltas = scoreSunDisks(players);
        for (let i = 0; i < players.length; i++) {
            results[i].breakdown.sunDisks = sunDiskDeltas[i];
            results[i].total += sunDiskDeltas[i];
        }
    }

    return results;
}
