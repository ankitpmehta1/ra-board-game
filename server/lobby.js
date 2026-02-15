// Lobby management — host/join with 4-digit codes
import { v4 as uuidv4 } from 'uuid';

const lobbies = new Map();

/**
 * Generate a unique 4-digit code.
 */
function generateCode() {
    let code;
    do {
        code = String(Math.floor(1000 + Math.random() * 9000));
    } while (lobbies.has(code));
    return code;
}

/**
 * Create a new lobby.
 * @returns {{ code: string, lobby: Object }}
 */
export function createLobby(hostName, hostSocketId) {
    const code = generateCode();
    const hostId = uuidv4();

    const lobby = {
        code,
        host: {
            id: hostId,
            name: hostName,
            socketId: hostSocketId,
            isHost: true,
        },
        players: [],
        state: 'waiting', // 'waiting' | 'playing' | 'finished'
        gameState: null,
        createdAt: Date.now(),
    };

    lobby.players.push(lobby.host);
    lobbies.set(code, lobby);

    return { code, lobby, playerId: hostId };
}

/**
 * Join an existing lobby.
 * @returns {{ lobby: Object, playerId: string } | { error: string }}
 */
export function joinLobby(code, playerName, socketId) {
    const lobby = lobbies.get(code);

    if (!lobby) return { error: 'Game not found. Check the code and try again.' };
    if (lobby.state !== 'waiting') return { error: 'Game has already started.' };
    if (lobby.players.length >= 5) return { error: 'Game is full (max 5 players).' };

    // Check for duplicate names
    if (lobby.players.some(p => p.name.toLowerCase() === playerName.toLowerCase())) {
        return { error: 'A player with that name already exists.' };
    }

    const playerId = uuidv4();
    const player = {
        id: playerId,
        name: playerName,
        socketId: socketId,
        isHost: false,
    };

    lobby.players.push(player);
    return { lobby, playerId };
}

/**
 * Get lobby by code.
 */
export function getLobby(code) {
    return lobbies.get(code) || null;
}

/**
 * Remove a player from a lobby.
 */
export function leaveLobby(code, playerId) {
    const lobby = lobbies.get(code);
    if (!lobby) return null;

    lobby.players = lobby.players.filter(p => p.id !== playerId);

    // If host left and game hasn't started, destroy lobby
    if (lobby.host.id === playerId) {
        lobbies.delete(code);
        return { destroyed: true };
    }

    // If no players left, destroy
    if (lobby.players.length === 0) {
        lobbies.delete(code);
        return { destroyed: true };
    }

    return { lobby };
}

/**
 * Start the game in a lobby.
 */
export function startLobbyGame(code, hostId) {
    const lobby = lobbies.get(code);
    if (!lobby) return { error: 'Lobby not found' };
    if (lobby.host.id !== hostId) return { error: 'Only the host can start the game' };
    if (lobby.players.length < 2) return { error: 'Need at least 2 players to start' };
    if (lobby.state !== 'waiting') return { error: 'Game already started' };

    lobby.state = 'playing';
    return { lobby };
}

/**
 * Update a player's socket ID (reconnection).
 */
export function updatePlayerSocket(code, playerId, newSocketId) {
    const lobby = lobbies.get(code);
    if (!lobby) return null;

    const player = lobby.players.find(p => p.id === playerId);
    if (player) {
        player.socketId = newSocketId;
    }
    return player;
}

/**
 * Find lobby by player socket ID.
 */
export function findLobbyBySocket(socketId) {
    for (const [code, lobby] of lobbies.entries()) {
        const player = lobby.players.find(p => p.socketId === socketId);
        if (player) return { code, lobby, player };
    }
    return null;
}
