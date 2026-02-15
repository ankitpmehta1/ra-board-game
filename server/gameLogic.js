// Core game logic for Ra board game — all rules implemented
import { getTileCategory, TILE_CATEGORIES, TILE_TYPES, DISASTER_TARGETS, isDisasterTile, isTileKeptBetweenEpochs } from './tiles.js';
import { scoreEpoch } from './scoring.js';

/**
 * Add an entry to the game log.
 */
function addLog(state, message) {
    state.log.push({ message, time: Date.now(), turn: state.turnNumber });
}

/**
 * Get the next active player index (one who still has face-up sun disks).
 */
function getNextActivePlayer(state, fromIndex) {
    const n = state.playerCount;
    for (let i = 1; i <= n; i++) {
        const idx = (fromIndex + i) % n;
        if (state.players[idx].sunDisks.length > 0) {
            return idx;
        }
    }
    return -1; // no active players left
}

/**
 * Check if the epoch should end.
 * Epoch ends when: (1) sun boat reaches last space, OR (2) all players' disks are face down.
 */
function checkEpochEnd(state) {
    // Check if all players have used all sun disks
    const allDisksUsed = state.players.every(p => p.sunDisks.length === 0);
    if (allDisksUsed) return true;

    // Ra track check happens in drawTile when sun boat hits last space
    return false;
}

/**
 * Advance to the next player's turn.
 */
function advanceTurn(state) {
    if (state.gameOver || state.scoringInProgress) return;

    // Check if epoch should end
    if (checkEpochEnd(state)) {
        triggerEpochScoring(state);
        return;
    }

    const nextPlayer = getNextActivePlayer(state, state.currentPlayerIndex);
    if (nextPlayer === -1) {
        triggerEpochScoring(state);
        return;
    }

    state.currentPlayerIndex = nextPlayer;
    state.turnNumber++;
}

/**
 * ACTION: Draw a tile from the bag.
 * Cannot be done if auction track is full (8 tiles).
 */
export function drawTile(state, playerId) {
    const playerIndex = state.players.findIndex(p => p.id === playerId);

    // Validations
    if (state.auctionInProgress) return { error: 'Auction in progress' };
    if (state.awaitingDisasterResolution) return { error: 'Waiting for disaster resolution' };
    if (state.scoringInProgress) return { error: 'Scoring in progress' };
    if (state.gameOver) return { error: 'Game is over' };
    if (playerIndex !== state.currentPlayerIndex) return { error: 'Not your turn' };
    if (state.players[playerIndex].sunDisks.length === 0) return { error: 'No sun disks remaining' };
    if (state.auctionTrack.length >= 8) return { error: 'Auction track is full — must Invoke Ra' };
    if (state.tileBag.length === 0) return { error: 'Tile bag is empty' };

    const tile = state.tileBag.pop();

    // If it's a Ra tile
    if (tile.type === TILE_TYPES.RA) {
        state.raTrackPosition++;
        addLog(state, `${state.players[playerIndex].name} drew a Ra tile! ☀️ Sun boat advances to ${state.raTrackPosition}/${state.raTrackLength}`);

        // If sun boat reaches the last space, epoch ends immediately (no auction)
        if (state.raTrackPosition >= state.raTrackLength) {
            addLog(state, `☀️ The Sun Boat has reached the end! Epoch ${state.epoch} ends!`);
            triggerEpochScoring(state);
            return { success: true, tileDrawn: tile, epochEnded: true };
        }

        // Otherwise, start an auction
        startAuction(state, playerIndex, 'ra_tile');
        return { success: true, tileDrawn: tile, auctionStarted: true };
    }

    // Normal tile — place on auction track
    state.auctionTrack.push(tile);
    addLog(state, `${state.players[playerIndex].name} drew ${tile.type.replace(/_/g, ' ')}`);

    advanceTurn(state);
    return { success: true, tileDrawn: tile };
}

/**
 * ACTION: Invoke Ra — voluntarily trigger an auction.
 */
export function invokeRa(state, playerId) {
    const playerIndex = state.players.findIndex(p => p.id === playerId);

    if (state.auctionInProgress) return { error: 'Auction already in progress' };
    if (state.awaitingDisasterResolution) return { error: 'Waiting for disaster resolution' };
    if (state.scoringInProgress) return { error: 'Scoring in progress' };
    if (state.gameOver) return { error: 'Game is over' };
    if (playerIndex !== state.currentPlayerIndex) return { error: 'Not your turn' };
    if (state.players[playerIndex].sunDisks.length === 0) return { error: 'No sun disks remaining' };

    addLog(state, `${state.players[playerIndex].name} invokes Ra! 🌞`);
    startAuction(state, playerIndex, 'invoke_ra');
    return { success: true };
}

/**
 * ACTION: Spend a God tile to take a non-God tile from the auction track.
 */
export function spendGodTile(state, playerId, auctionTileIndex) {
    const playerIndex = state.players.findIndex(p => p.id === playerId);
    const player = state.players[playerIndex];

    if (state.auctionInProgress) return { error: 'Auction in progress' };
    if (state.awaitingDisasterResolution) return { error: 'Waiting for disaster resolution' };
    if (state.scoringInProgress) return { error: 'Scoring in progress' };
    if (state.gameOver) return { error: 'Game is over' };
    if (playerIndex !== state.currentPlayerIndex) return { error: 'Not your turn' };

    // Find a god tile in player's collection
    const godTileIdx = player.tiles.findIndex(t => t.type === TILE_TYPES.GOD);
    if (godTileIdx === -1) return { error: 'No God tiles to spend' };

    // Validate the auction tile index
    if (auctionTileIndex < 0 || auctionTileIndex >= state.auctionTrack.length) {
        return { error: 'Invalid auction tile index' };
    }

    const targetTile = state.auctionTrack[auctionTileIndex];

    // Cannot take a god tile from the track
    if (targetTile.type === TILE_TYPES.GOD) {
        return { error: 'Cannot use God tile to take another God tile' };
    }

    // Remove God tile from player
    player.tiles.splice(godTileIdx, 1);

    // Remove target tile from auction track
    state.auctionTrack.splice(auctionTileIndex, 1);

    addLog(state, `${player.name} spent a God tile 🙏 to take ${targetTile.type.replace(/_/g, ' ')}`);

    // If the taken tile is a disaster, resolve it immediately
    if (isDisasterTile(targetTile.type)) {
        return handleDisasterAcquisition(state, playerIndex, targetTile);
    }

    // Add tile to player's collection
    player.tiles.push(targetTile);

    // Player can spend multiple god tiles in one action, but we advance turn after
    // Actually per rules: "A player may repeat these steps to spend additional God tiles during the same action"
    // We'll let the client call this action multiple times per turn
    // But for simplicity, we'll advance turn after each god spend (the player can keep spending if it's still their turn)
    // Actually — let's NOT advance the turn, so they can spend multiple gods
    // The client will have a "Done / End Turn" option or they can do another action

    // Per the rules, spending god tiles IS the action. They can spend multiple in one action.
    // We should NOT advance the turn until they indicate they're done.
    // Let's return a flag that says "canContinueSpending"
    const hasMoreGods = player.tiles.some(t => t.type === TILE_TYPES.GOD);
    const hasNonGodOnTrack = state.auctionTrack.some(t => t.type !== TILE_TYPES.GOD);

    return {
        success: true,
        tileTaken: targetTile,
        canContinueSpending: hasMoreGods && hasNonGodOnTrack,
    };
}

/**
 * End the current player's God-spending action and advance to the next player.
 */
export function endGodSpending(state, playerId) {
    const playerIndex = state.players.findIndex(p => p.id === playerId);
    if (playerIndex !== state.currentPlayerIndex) return { error: 'Not your turn' };
    advanceTurn(state);
    return { success: true };
}

/**
 * Start an auction.
 */
function startAuction(state, raPlayerIndex, triggerType) {
    state.auctionInProgress = true;
    state.raPlayerIndex = raPlayerIndex;
    state.auctionTriggerType = triggerType;
    state.bids = [];
    state.highestBid = 0;
    state.highestBidderIndex = -1;

    // Bidding starts with the player to the LEFT of the Ra player
    const n = state.playerCount;
    let startBidder = (raPlayerIndex + 1) % n;

    // Skip players with no sun disks
    let attempts = 0;
    while (state.players[startBidder].sunDisks.length === 0 && attempts < n) {
        startBidder = (startBidder + 1) % n;
        attempts++;
        // Skip the Ra player for now (they bid last)
        if (startBidder === raPlayerIndex) {
            startBidder = (startBidder + 1) % n;
            attempts++;
        }
    }

    state.currentBidderIndex = startBidder;

    addLog(state, `Auction started! 🏺 ${state.players[raPlayerIndex].name} is the Ra player.`);
}

/**
 * Place a bid in the current auction.
 */
export function placeBid(state, playerId, sunDiskValue) {
    if (!state.auctionInProgress) return { error: 'No auction in progress' };

    const playerIndex = state.players.findIndex(p => p.id === playerId);
    const player = state.players[playerIndex];

    if (playerIndex !== state.currentBidderIndex) return { error: 'Not your turn to bid' };

    // Validate the sun disk
    if (!player.sunDisks.includes(sunDiskValue)) {
        return { error: 'You do not have that sun disk' };
    }

    // Must be higher than current highest
    if (sunDiskValue <= state.highestBid) {
        return { error: `Bid must be higher than ${state.highestBid}` };
    }

    // Record the bid
    state.bids.push({ playerIndex, sunDiskValue });
    state.highestBid = sunDiskValue;
    state.highestBidderIndex = playerIndex;

    addLog(state, `${player.name} bids ${sunDiskValue}! 🌟`);

    // Advance to next bidder
    advanceAuctionBidder(state);

    return { success: true };
}

/**
 * Pass in the current auction.
 */
export function passBid(state, playerId) {
    if (!state.auctionInProgress) return { error: 'No auction in progress' };

    const playerIndex = state.players.findIndex(p => p.id === playerId);

    if (playerIndex !== state.currentBidderIndex) return { error: 'Not your turn to bid' };

    // Check if Ra player is forced to bid
    if (playerIndex === state.raPlayerIndex) {
        // Ra player forced to bid if: Invoke Ra + track NOT full + all others passed
        if (state.auctionTriggerType === 'invoke_ra' && state.auctionTrack.length < 8) {
            const allOthersPassed = state.bids.length === state.playerCount - 1 ||
                haveAllOtherPlayersBidOrPassed(state, playerIndex);

            if (allOthersPassed && state.highestBidderIndex === -1) {
                // Check if Ra player actually has any face-up sun disks
                if (state.players[playerIndex].sunDisks.length > 0) {
                    return { error: 'You must bid — all other players have passed (Invoke Ra rule)' };
                }
            }
        }
    }

    state.bids.push({ playerIndex, pass: true });
    addLog(state, `${state.players[playerIndex].name} passes.`);

    // Advance to next bidder
    advanceAuctionBidder(state);

    return { success: true };
}

/**
 * Check if all other players (non-Ra player) have bid or passed.
 */
function haveAllOtherPlayersBidOrPassed(state, raPlayerIndex) {
    for (let i = 0; i < state.playerCount; i++) {
        if (i === raPlayerIndex) continue;
        // Check if player has already acted in this auction
        const hasActed = state.bids.some(b => b.playerIndex === i);
        if (!hasActed && state.players[i].sunDisks.length > 0) return false;
    }
    return true;
}

/**
 * Advance to the next bidder in the auction.
 * The auction goes clockwise from the player left of Ra player, ending with Ra player.
 */
function advanceAuctionBidder(state) {
    const n = state.playerCount;

    // Find the next player who hasn't bid/passed yet and has sun disks
    let nextBidder = (state.currentBidderIndex + 1) % n;
    let found = false;

    for (let i = 0; i < n; i++) {
        const idx = (state.currentBidderIndex + 1 + i) % n;
        const hasActed = state.bids.some(b => b.playerIndex === idx);
        if (!hasActed && state.players[idx].sunDisks.length > 0) {
            nextBidder = idx;
            found = true;
            break;
        }
    }

    if (!found) {
        // All players have acted — resolve the auction
        resolveAuction(state);
        return;
    }

    state.currentBidderIndex = nextBidder;
}

/**
 * Resolve the auction after all players have bid/passed.
 */
function resolveAuction(state) {
    state.auctionInProgress = false;

    if (state.highestBidderIndex === -1) {
        // Nobody bid — all passed
        if (state.auctionTriggerType === 'invoke_ra' && state.auctionTrack.length >= 8) {
            // Invoke Ra with full track, all pass → discard all auction tiles
            addLog(state, 'All players passed with a full auction track. All tiles discarded! 💨');
            state.auctionTrack = [];
        } else {
            // Ra tile drawn or Invoke Ra with non-full track, all pass → tiles stay
            addLog(state, 'All players passed. Tiles remain on the auction track.');
        }

        // Play continues clockwise from Ra player
        state.currentPlayerIndex = state.raPlayerIndex;
        advanceTurn(state);
        return;
    }

    // Winner takes all auction tiles
    const winner = state.players[state.highestBidderIndex];
    const wonTiles = [...state.auctionTrack];

    addLog(state, `${winner.name} wins the auction with a bid of ${state.highestBid}! 🏆`);

    // Swap sun disk: winner's bid disk goes to center, center goes to winner's used pile
    const bidDiskValue = state.highestBid;
    const diskIndex = winner.sunDisks.indexOf(bidDiskValue);
    winner.sunDisks.splice(diskIndex, 1);
    winner.usedSunDisks.push(state.centerSunDisk);
    state.centerSunDisk = bidDiskValue;

    // Clear auction track
    state.auctionTrack = [];

    // Process won tiles — separate disasters from normal tiles
    const normalTiles = [];
    const disasters = [];

    for (const tile of wonTiles) {
        if (isDisasterTile(tile.type)) {
            disasters.push(tile);
        } else {
            normalTiles.push(tile);
        }
    }

    // Add normal tiles to winner's collection
    winner.tiles.push(...normalTiles);

    // Handle disasters
    if (disasters.length > 0) {
        state.awaitingDisasterResolution = true;
        state.pendingDisasters = disasters;
        state.disasterPlayerIndex = state.highestBidderIndex;

        // Auto-resolve disasters where possible (when player has 0 or 1 matching tiles)
        autoResolveDisasters(state);

        if (state.pendingDisasters.length > 0) {
            // Still have disasters that need player input
            return;
        }
    }

    // Continue play clockwise from Ra player
    state.currentPlayerIndex = state.raPlayerIndex;
    advanceTurn(state);
}

/**
 * Handle a disaster tile taken via God tile spending.
 */
function handleDisasterAcquisition(state, playerIndex, disasterTile) {
    state.awaitingDisasterResolution = true;
    state.pendingDisasters = [disasterTile];
    state.disasterPlayerIndex = playerIndex;

    autoResolveDisasters(state);

    if (state.pendingDisasters.length > 0) {
        return { success: true, tileTaken: disasterTile, disasterPending: true };
    }

    // Disaster auto-resolved, but don't advance turn (god spending can continue)
    return { success: true, tileTaken: disasterTile, disasterResolved: true };
}

/**
 * Auto-resolve disasters where the player has no choice.
 */
function autoResolveDisasters(state) {
    const player = state.players[state.disasterPlayerIndex];
    const resolved = [];

    for (const disaster of state.pendingDisasters) {
        const targetCategory = DISASTER_TARGETS[disaster.type];

        if (targetCategory === 'river') {
            // Drought: discard Flood first, then Nile, up to 2 total
            const floods = player.tiles.filter(t => getTileCategory(t.type) === TILE_CATEGORIES.FLOOD);
            const niles = player.tiles.filter(t => getTileCategory(t.type) === TILE_CATEGORIES.NILE);
            const totalRiver = floods.length + niles.length;

            if (totalRiver <= 2) {
                // Auto-resolve: discard all river tiles (at most 2)
                let toDiscard = 2;
                // Remove floods first
                for (const f of floods) {
                    if (toDiscard <= 0) break;
                    const idx = player.tiles.indexOf(f);
                    if (idx !== -1) {
                        player.tiles.splice(idx, 1);
                        toDiscard--;
                    }
                }
                // Then niles
                for (const n of niles) {
                    if (toDiscard <= 0) break;
                    const idx = player.tiles.indexOf(n);
                    if (idx !== -1) {
                        player.tiles.splice(idx, 1);
                        toDiscard--;
                    }
                }
                addLog(state, `${player.name} loses river tiles to drought ☠️`);
                resolved.push(disaster);
            } else {
                // Player needs to choose which 2 to discard
                // But per rules: "discard Flood tiles first, if able, followed by Nile tiles"
                // So it's actually deterministic! Discard floods first, then niles.
                let toDiscard = 2;
                for (const f of floods) {
                    if (toDiscard <= 0) break;
                    const idx = player.tiles.indexOf(f);
                    if (idx !== -1) {
                        player.tiles.splice(idx, 1);
                        toDiscard--;
                    }
                }
                for (const n of niles) {
                    if (toDiscard <= 0) break;
                    const idx = player.tiles.indexOf(n);
                    if (idx !== -1) {
                        player.tiles.splice(idx, 1);
                        toDiscard--;
                    }
                }
                addLog(state, `${player.name} loses river tiles to drought ☠️`);
                resolved.push(disaster);
            }
        } else {
            // Non-drought disaster: discard up to 2 matching tiles
            const matching = player.tiles.filter(t => getTileCategory(t.type) === targetCategory);

            if (matching.length <= 2) {
                // Auto-resolve: discard all matching (0, 1, or 2)
                for (const m of matching) {
                    const idx = player.tiles.indexOf(m);
                    if (idx !== -1) player.tiles.splice(idx, 1);
                }
                if (matching.length > 0) {
                    addLog(state, `${player.name} loses ${matching.length} tile(s) to ${disaster.type.replace(/_/g, ' ')} 💥`);
                } else {
                    addLog(state, `${player.name} has no matching tiles for ${disaster.type.replace(/_/g, ' ')} — no effect.`);
                }
                resolved.push(disaster);
            } else {
                // Player must choose which 2 to discard — need player input
                // We'll leave this in pendingDisasters
            }
        }
    }

    // Remove resolved disasters
    state.pendingDisasters = state.pendingDisasters.filter(d => !resolved.includes(d));

    if (state.pendingDisasters.length === 0) {
        state.awaitingDisasterResolution = false;
        state.disasterPlayerIndex = -1;
    }
}

/**
 * Resolve a disaster that requires player choice.
 * @param {Array} discardTileIds - IDs of tiles the player chooses to discard (up to 2)
 */
export function resolveDisaster(state, playerId, disasterIndex, discardTileIds) {
    if (!state.awaitingDisasterResolution) return { error: 'No disaster to resolve' };

    const playerIndex = state.players.findIndex(p => p.id === playerId);
    if (playerIndex !== state.disasterPlayerIndex) return { error: 'Not your disaster to resolve' };

    const disaster = state.pendingDisasters[disasterIndex || 0];
    if (!disaster) return { error: 'Invalid disaster index' };

    const player = state.players[playerIndex];
    const targetCategory = DISASTER_TARGETS[disaster.type];

    // Validate chosen tiles match the disaster category
    if (discardTileIds.length > 2) return { error: 'Can only discard up to 2 tiles' };

    for (const tileId of discardTileIds) {
        const tile = player.tiles.find(t => t.id === tileId);
        if (!tile) return { error: `Tile ${tileId} not found` };

        const tileCat = getTileCategory(tile.type);
        if (targetCategory === 'river') {
            if (tileCat !== TILE_CATEGORIES.FLOOD && tileCat !== TILE_CATEGORIES.NILE) {
                return { error: 'Must discard Flood or Nile tiles for drought' };
            }
        } else if (tileCat !== targetCategory) {
            return { error: `Must discard ${targetCategory} tiles` };
        }
    }

    // Discard the chosen tiles
    for (const tileId of discardTileIds) {
        const idx = player.tiles.findIndex(t => t.id === tileId);
        if (idx !== -1) player.tiles.splice(idx, 1);
    }

    addLog(state, `${player.name} discards ${discardTileIds.length} tile(s) for ${disaster.type.replace(/_/g, ' ')}`);

    // Remove this disaster from pending
    state.pendingDisasters.splice(disasterIndex || 0, 1);

    // Try to auto-resolve remaining disasters
    if (state.pendingDisasters.length > 0) {
        autoResolveDisasters(state);
    }

    if (state.pendingDisasters.length === 0) {
        state.awaitingDisasterResolution = false;
        state.disasterPlayerIndex = -1;

        // If we were in the middle of an auction resolution, continue
        // Play continues clockwise from Ra player
        if (state.raPlayerIndex >= 0) {
            state.currentPlayerIndex = state.raPlayerIndex;
        }
        advanceTurn(state);
    }

    return { success: true };
}

/**
 * Trigger epoch scoring.
 */
function triggerEpochScoring(state) {
    state.scoringInProgress = true;

    const results = scoreEpoch(state.players, state.epoch);

    // Apply scores
    for (const result of results) {
        const player = state.players.find(p => p.id === result.playerId);
        player.score = Math.max(0, player.score + result.total);
    }

    state.lastScoringResults = results;

    addLog(state, `📊 Epoch ${state.epoch} scoring complete!`);

    if (state.epoch === 3) {
        // Game over
        endGame(state);
    }
}

/**
 * Called by the host/server to acknowledge scoring and advance to next epoch.
 */
export function acknowledgeScoring(state) {
    if (!state.scoringInProgress) return { error: 'No scoring to acknowledge' };

    if (state.gameOver) {
        return { success: true, gameOver: true };
    }

    // Begin new epoch
    beginNewEpoch(state);
    return { success: true };
}

/**
 * Begin a new epoch after scoring.
 */
function beginNewEpoch(state) {
    state.scoringInProgress = false;
    state.epoch++;

    // Discard right-side tiles (Gods, Gold, Civilizations) for each player
    for (const player of state.players) {
        player.tiles = player.tiles.filter(t => isTileKeptBetweenEpochs(t.type));
    }

    // Discard remaining auction tiles
    state.auctionTrack = [];

    // Reset Ra track
    state.raTrackPosition = 0;

    // Flip all sun disks face up (usedSunDisks become sunDisks)
    for (const player of state.players) {
        player.sunDisks = [...player.sunDisks, ...player.usedSunDisks];
        player.usedSunDisks = [];
    }

    // Ra player and auction state reset
    state.raPlayerIndex = -1;
    state.auctionTriggerType = null;
    state.bids = [];
    state.currentBidderIndex = -1;
    state.highestBid = 0;
    state.highestBidderIndex = -1;

    // Find player with highest sun disk to go first
    let highestDisk = 0;
    let firstPlayerIndex = 0;
    for (let i = 0; i < state.players.length; i++) {
        const maxDisk = state.players[i].sunDisks.length > 0
            ? Math.max(...state.players[i].sunDisks) : 0;
        if (maxDisk > highestDisk) {
            highestDisk = maxDisk;
            firstPlayerIndex = i;
        }
    }

    state.currentPlayerIndex = firstPlayerIndex;
    state.turnNumber++;

    addLog(state, `🌅 Epoch ${state.epoch} begins! ${state.players[firstPlayerIndex].name} goes first.`);
}

/**
 * End the game and determine winner.
 */
function endGame(state) {
    state.gameOver = true;

    // Find winner (highest score, tiebreak by highest sun disk)
    let bestScore = -1;
    let bestDisk = -1;
    let winnerId = null;

    for (const player of state.players) {
        const maxDisk = Math.max(
            ...[...player.sunDisks, ...player.usedSunDisks],
            0
        );
        if (player.score > bestScore ||
            (player.score === bestScore && maxDisk > bestDisk)) {
            bestScore = player.score;
            bestDisk = maxDisk;
            winnerId = player.id;
        }
    }

    state.winner = winnerId;
    const winnerPlayer = state.players.find(p => p.id === winnerId);

    addLog(state, `🎉 Game Over! ${winnerPlayer.name} wins with ${bestScore} points!`);
}

/**
 * Get available actions for the current player.
 */
export function getAvailableActions(state, playerId) {
    const playerIndex = state.players.findIndex(p => p.id === playerId);
    const player = state.players[playerIndex];
    const actions = [];

    if (state.gameOver || state.scoringInProgress) return actions;

    if (state.awaitingDisasterResolution) {
        if (playerIndex === state.disasterPlayerIndex) {
            actions.push('resolve_disaster');
        }
        return actions;
    }

    if (state.auctionInProgress) {
        if (playerIndex === state.currentBidderIndex) {
            // Check which sun disks can be used to bid
            const validBids = player.sunDisks.filter(d => d > state.highestBid);
            if (validBids.length > 0) {
                actions.push('bid');
            }

            // Can this player pass?
            // Ra player cannot pass if: invoke ra + track not full + all others passed + no one bid
            const isRaPlayer = playerIndex === state.raPlayerIndex;
            if (isRaPlayer && state.auctionTriggerType === 'invoke_ra' && state.auctionTrack.length < 8) {
                if (haveAllOtherPlayersBidOrPassed(state, playerIndex) && state.highestBidderIndex === -1) {
                    // Ra player must bid, cannot pass
                } else {
                    actions.push('pass');
                }
            } else {
                actions.push('pass');
            }
        }
        return actions;
    }

    if (playerIndex !== state.currentPlayerIndex) return actions;
    if (player.sunDisks.length === 0) return actions;

    // Draw tile (only if auction track not full and bag not empty)
    if (state.auctionTrack.length < 8 && state.tileBag.length > 0) {
        actions.push('draw_tile');
    }

    // Invoke Ra (always available)
    actions.push('invoke_ra');

    // Spend God tile (if player has gods and there are non-god tiles on track)
    const hasGod = player.tiles.some(t => t.type === TILE_TYPES.GOD);
    const hasNonGodOnTrack = state.auctionTrack.some(t => t.type !== TILE_TYPES.GOD);
    if (hasGod && hasNonGodOnTrack) {
        actions.push('spend_god');
    }

    return actions;
}
