// Game state factory and management for Ra board game
import { createTileBag } from './tiles.js';

// Sun disk starting values per player count (from rulebook)
const SUN_DISK_CONFIGS = {
    2: [
        [2, 5, 6, 9],
        [3, 4, 7, 8],
    ],
    3: [
        [3, 6, 9, 12],
        [4, 7, 10, 13],
        [2, 5, 8, 11],
    ],
    4: [
        [2, 6, 9, 13],
        [3, 7, 10, 14],
        [4, 8, 11, 15],
        [5, 1, 12, 16], // Note: '1' won't be used since 1 starts in center
    ],
    5: [
        [2, 6, 13],
        [3, 7, 14],
        [4, 8, 15],
        [5, 9, 16],
        [1, 10, 11], // 1 won't be used
    ],
};

// Correct 4-player config from rulebook
// Each player gets specific disks, the "1" goes to center
const SUN_DISK_CONFIGS_CORRECT = {
    2: {
        disks: [[2, 5, 6, 9], [3, 4, 7, 8]],
        maxDiskValue: 9,
    },
    3: {
        disks: [[3, 6, 9, 12], [4, 7, 10, 13], [2, 5, 8, 11]],
        maxDiskValue: 13,
    },
    4: {
        disks: [[2, 6, 9, 13], [3, 7, 10, 14], [4, 8, 11, 15], [5, 12, 16]],
        maxDiskValue: 16,
    },
    5: {
        disks: [[2, 6, 13], [3, 7, 14], [4, 8, 15], [5, 9, 16], [10, 11, 12]],
        maxDiskValue: 16,
    },
};

// Ra track lengths per player count
const RA_TRACK_LENGTHS = {
    2: 6,
    3: 8,
    4: 9,
    5: 10,
};

/**
 * Create a new game state from lobby players.
 * @param {Array} players - [{id, name, isHost}]
 * @returns {Object} Complete game state
 */
export function createGameState(players) {
    const playerCount = players.length;
    const config = SUN_DISK_CONFIGS_CORRECT[playerCount];

    if (!config) throw new Error(`Invalid player count: ${playerCount}`);

    const gamePlayers = players.map((p, i) => ({
        id: p.id,
        name: p.name,
        isHost: p.isHost,
        sunDisks: [...(config.disks[i] || [])],  // face-up (available)
        usedSunDisks: [],                          // face-down (spent this epoch)
        tiles: [],                                 // collected auction tiles
        score: 10,                                 // starting score (2x 5-point tokens)
        connected: true,
    }));

    // Find who has the highest sun disk to go first
    let highestDisk = 0;
    let firstPlayerIndex = 0;
    for (let i = 0; i < gamePlayers.length; i++) {
        const maxDisk = Math.max(...gamePlayers[i].sunDisks);
        if (maxDisk > highestDisk) {
            highestDisk = maxDisk;
            firstPlayerIndex = i;
        }
    }

    return {
        // Core state
        epoch: 1,
        raTrackPosition: 0,
        raTrackLength: RA_TRACK_LENGTHS[playerCount],
        auctionTrack: [],          // tiles on the auction track (up to 8)
        tileBag: createTileBag(),
        centerSunDisk: 1,          // sun disk on the auction board center

        // Players
        players: gamePlayers,
        playerCount: playerCount,
        currentPlayerIndex: firstPlayerIndex,

        // Auction state
        auctionInProgress: false,
        raPlayerIndex: -1,         // who triggered the auction
        auctionTriggerType: null,  // 'ra_tile' | 'invoke_ra'
        bids: [],                  // {playerIndex, sunDiskValue} or {playerIndex, pass: true}
        currentBidderIndex: -1,
        highestBid: 0,
        highestBidderIndex: -1,

        // Disaster resolution state
        awaitingDisasterResolution: false,
        pendingDisasters: [],       // disaster tiles awaiting resolution
        disasterPlayerIndex: -1,

        // Scoring state
        scoringInProgress: false,
        lastScoringResults: null,

        // Game over state
        gameOver: false,
        winner: null,

        // Log
        log: [],
        turnNumber: 0,
    };
}

/**
 * Get a sanitized view of the game state for a specific player.
 * Hides the tile bag and other players' scoring tokens.
 */
export function getPlayerView(state, playerId) {
    return {
        epoch: state.epoch,
        raTrackPosition: state.raTrackPosition,
        raTrackLength: state.raTrackLength,
        auctionTrack: state.auctionTrack,
        centerSunDisk: state.centerSunDisk,
        tileBagCount: state.tileBag.length,

        players: state.players.map(p => ({
            id: p.id,
            name: p.name,
            isHost: p.isHost,
            sunDisks: [...p.sunDisks].sort((a, b) => a - b),
            usedSunDisksCount: p.usedSunDisks.length,
            tiles: p.tiles,
            score: p.id === playerId ? p.score : null, // hide other scores
            connected: p.connected,
            hasSunDisks: p.sunDisks.length > 0,
        })),

        playerCount: state.playerCount,
        currentPlayerIndex: state.currentPlayerIndex,
        myIndex: state.players.findIndex(p => p.id === playerId),

        auctionInProgress: state.auctionInProgress,
        raPlayerIndex: state.raPlayerIndex,
        auctionTriggerType: state.auctionTriggerType,
        currentBidderIndex: state.currentBidderIndex,
        highestBid: state.highestBid,
        highestBidderIndex: state.highestBidderIndex,
        bids: state.bids,

        awaitingDisasterResolution: state.awaitingDisasterResolution,
        pendingDisasters: state.pendingDisasters,
        disasterPlayerIndex: state.disasterPlayerIndex,

        scoringInProgress: state.scoringInProgress,
        lastScoringResults: state.lastScoringResults,

        gameOver: state.gameOver,
        winner: state.winner,

        log: state.log.slice(-20), // last 20 log entries
        turnNumber: state.turnNumber,
    };
}
