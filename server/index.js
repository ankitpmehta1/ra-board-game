// Main server — Express + Socket.IO for multiplayer Ra
import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import path from 'path';
import { fileURLToPath } from 'url';
import {
    createLobby, joinLobby, getLobby, leaveLobby,
    startLobbyGame, findLobbyBySocket, updatePlayerSocket
} from './lobby.js';
import { createGameState, getPlayerView } from './gameState.js';
import {
    drawTile, invokeRa, spendGodTile, endGodSpending,
    placeBid, passBid, resolveDisaster, acknowledgeScoring,
    getAvailableActions
} from './gameLogic.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
    cors: { origin: '*' },
});

// Serve static files from the public directory
app.use(express.static(path.join(__dirname, '..', 'public')));

// Serve index.html for all routes (SPA)
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

/**
 * Broadcast full state to all players in a game.
 */
function broadcastGameState(lobby) {
    if (!lobby.gameState) return;

    for (const player of lobby.players) {
        const view = getPlayerView(lobby.gameState, player.id);
        view.availableActions = getAvailableActions(lobby.gameState, player.id);
        io.to(player.socketId).emit('game-state-update', view);
    }
}

/**
 * Broadcast lobby state to all players.
 */
function broadcastLobbyState(lobby) {
    const lobbyView = {
        code: lobby.code,
        players: lobby.players.map(p => ({
            id: p.id,
            name: p.name,
            isHost: p.isHost,
        })),
        state: lobby.state,
    };

    for (const player of lobby.players) {
        io.to(player.socketId).emit('lobby-update', {
            ...lobbyView,
            myId: player.id,
            isHost: player.isHost,
        });
    }
}

io.on('connection', (socket) => {
    console.log(`Client connected: ${socket.id}`);

    // ===== LOBBY EVENTS =====

    socket.on('host-game', (data, callback) => {
        const { playerName } = data;
        if (!playerName || playerName.trim().length === 0) {
            return callback({ error: 'Please enter your name' });
        }

        const { code, lobby, playerId } = createLobby(playerName.trim(), socket.id);
        socket.join(code);
        callback({ success: true, code, playerId });
        broadcastLobbyState(lobby);
    });

    socket.on('join-game', (data, callback) => {
        const { code, playerName } = data;
        if (!playerName || playerName.trim().length === 0) {
            return callback({ error: 'Please enter your name' });
        }
        if (!code || code.trim().length !== 4) {
            return callback({ error: 'Please enter a valid 4-digit code' });
        }

        const result = joinLobby(code.trim(), playerName.trim(), socket.id);
        if (result.error) return callback({ error: result.error });

        socket.join(code);
        callback({ success: true, code, playerId: result.playerId });
        broadcastLobbyState(result.lobby);
    });

    socket.on('start-game', (data, callback) => {
        const { code, playerId } = data;
        const lobby = getLobby(code);
        if (!lobby) return callback({ error: 'Lobby not found' });

        const result = startLobbyGame(code, playerId);
        if (result.error) return callback({ error: result.error });

        // Create game state
        lobby.gameState = createGameState(lobby.players);

        // Notify all players
        for (const player of lobby.players) {
            io.to(player.socketId).emit('game-started', {
                playerCount: lobby.players.length,
            });
        }

        broadcastGameState(lobby);
        callback({ success: true });
    });

    // ===== GAME ACTION EVENTS =====

    socket.on('player-action', (data, callback) => {
        const { code, playerId, action, payload } = data;
        const lobby = getLobby(code);

        if (!lobby || !lobby.gameState) {
            return callback({ error: 'Game not found' });
        }

        let result;

        switch (action) {
            case 'draw_tile':
                result = drawTile(lobby.gameState, playerId);
                break;

            case 'invoke_ra':
                result = invokeRa(lobby.gameState, playerId);
                break;

            case 'spend_god':
                result = spendGodTile(lobby.gameState, playerId, payload.auctionTileIndex);
                break;

            case 'end_god_spending':
                result = endGodSpending(lobby.gameState, playerId);
                break;

            case 'bid':
                result = placeBid(lobby.gameState, playerId, payload.sunDiskValue);
                break;

            case 'pass':
                result = passBid(lobby.gameState, playerId);
                break;

            case 'resolve_disaster':
                result = resolveDisaster(
                    lobby.gameState, playerId,
                    payload.disasterIndex, payload.discardTileIds
                );
                break;

            case 'acknowledge_scoring':
                result = acknowledgeScoring(lobby.gameState);
                break;

            default:
                result = { error: `Unknown action: ${action}` };
        }

        callback(result);
        broadcastGameState(lobby);
    });

    // ===== DISCONNECT =====

    socket.on('disconnect', () => {
        console.log(`Client disconnected: ${socket.id}`);
        const found = findLobbyBySocket(socket.id);
        if (found) {
            const { code, lobby, player } = found;
            if (lobby.state === 'waiting') {
                const result = leaveLobby(code, player.id);
                if (!result?.destroyed) {
                    broadcastLobbyState(lobby);
                }
            } else {
                // Mark player as disconnected but keep them in the game
                const gamePlayer = lobby.gameState?.players.find(p => p.id === player.id);
                if (gamePlayer) {
                    gamePlayer.connected = false;
                    broadcastGameState(lobby);
                }
            }
        }
    });
});

const PORT = process.env.PORT || 3000;
httpServer.listen(PORT, () => {
    console.log(`🌞 Ra server running on http://localhost:${PORT}`);
});
