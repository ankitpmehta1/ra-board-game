// Ra Board Game — Client-Side Game Controller
// Handles socket communication, screen management, and game rendering

const TILE_INFO = {
    monument_step_pyramid: { name: 'Step Pyramid', emoji: '🔺', category: 'monument' },
    monument_temple: { name: 'Temple', emoji: '🏛️', category: 'monument' },
    monument_shrine: { name: 'Shrine', emoji: '⛩️', category: 'monument' },
    monument_mortuary: { name: 'Mortuary', emoji: '🪦', category: 'monument' },
    monument_statues: { name: 'Statues', emoji: '🗿', category: 'monument' },
    monument_obelisks: { name: 'Obelisks', emoji: '🗼', category: 'monument' },
    monument_pyramids: { name: 'Pyramids', emoji: '🔻', category: 'monument' },
    monument_sphinx: { name: 'Sphinx', emoji: '🦁', category: 'monument' },
    pharaoh: { name: 'Pharaoh', emoji: '👑', category: 'pharaoh' },
    god: { name: 'God', emoji: '🙏', category: 'god' },
    gold: { name: 'Gold', emoji: '💰', category: 'gold' },
    civ_art: { name: 'Art', emoji: '🎨', category: 'civilization' },
    civ_religion: { name: 'Religion', emoji: '☥', category: 'civilization' },
    civ_writing: { name: 'Writing', emoji: '✍️', category: 'civilization' },
    civ_agriculture: { name: 'Agriculture', emoji: '🌾', category: 'civilization' },
    civ_astronomy: { name: 'Astronomy', emoji: '⭐', category: 'civilization' },
    flood: { name: 'Flood', emoji: '🌊', category: 'flood' },
    nile: { name: 'Nile', emoji: '💧', category: 'nile' },
    ra: { name: 'Ra', emoji: '☀️', category: 'ra' },
    disaster_earthquake: { name: 'Earthquake', emoji: '💥', category: 'disaster' },
    disaster_funeral: { name: 'Funeral', emoji: '⚰️', category: 'disaster' },
    disaster_war: { name: 'War', emoji: '⚔️', category: 'disaster' },
    disaster_drought: { name: 'Drought', emoji: '☠️', category: 'disaster' },
};

// ===== STATE =====
let socket;
let myId = null;
let myCode = null;
let isHost = false;
let gameState = null;
let selectedGodTarget = -1;
let selectedDisasterTiles = [];
let isSpendingGods = false;

// ===== INIT =====
document.addEventListener('DOMContentLoaded', () => {
    socket = io();

    // Socket event handlers
    socket.on('lobby-update', handleLobbyUpdate);
    socket.on('game-started', handleGameStarted);
    socket.on('game-state-update', handleGameStateUpdate);

    // Lobby buttons
    document.getElementById('btn-host').addEventListener('click', hostGame);
    document.getElementById('btn-join-toggle').addEventListener('click', toggleJoinPanel);
    document.getElementById('btn-join').addEventListener('click', joinGame);
    document.getElementById('btn-start').addEventListener('click', startGame);

    // Game actions
    document.getElementById('btn-draw').addEventListener('click', () => sendAction('draw_tile'));
    document.getElementById('btn-invoke-ra').addEventListener('click', () => sendAction('invoke_ra'));
    document.getElementById('btn-spend-god').addEventListener('click', enterGodSpendMode);
    document.getElementById('btn-end-god').addEventListener('click', endGodSpendMode);
    document.getElementById('btn-acknowledge-scoring').addEventListener('click', acknowledgeScoring);
    document.getElementById('btn-resolve-disaster').addEventListener('click', resolveDisaster);

    // Log toggle
    document.getElementById('game-log-toggle').addEventListener('click', toggleLog);
    document.getElementById('btn-close-log').addEventListener('click', toggleLog);

    // Enter key on inputs
    document.getElementById('player-name').addEventListener('keydown', e => {
        if (e.key === 'Enter') hostGame();
    });
    document.getElementById('game-code').addEventListener('keydown', e => {
        if (e.key === 'Enter') joinGame();
    });
});

// ===== SCREEN MANAGEMENT =====
function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    document.getElementById(screenId).classList.add('active');
}

function showError(msg) {
    const el = document.getElementById('lobby-error');
    el.textContent = msg;
    el.classList.remove('hidden');
    setTimeout(() => el.classList.add('hidden'), 5000);
}

// ===== LOBBY =====
function hostGame() {
    const name = document.getElementById('player-name').value.trim();
    if (!name) return showError('Please enter your name');

    socket.emit('host-game', { playerName: name }, (res) => {
        if (res.error) return showError(res.error);
        myId = res.playerId;
        myCode = res.code;
        isHost = true;
        showScreen('screen-waiting');
    });
}

function toggleJoinPanel() {
    const panel = document.getElementById('join-panel');
    panel.classList.toggle('hidden');
    if (!panel.classList.contains('hidden')) {
        document.getElementById('game-code').focus();
    }
}

function joinGame() {
    const name = document.getElementById('player-name').value.trim();
    const code = document.getElementById('game-code').value.trim();
    if (!name) return showError('Please enter your name');
    if (!code || code.length !== 4) return showError('Please enter a valid 4-digit code');

    socket.emit('join-game', { code, playerName: name }, (res) => {
        if (res.error) return showError(res.error);
        myId = res.playerId;
        myCode = res.code;
        isHost = false;
        showScreen('screen-waiting');
    });
}

function handleLobbyUpdate(data) {
    myId = data.myId;
    isHost = data.isHost;

    document.getElementById('display-code').textContent = data.code;

    const list = document.getElementById('player-list');
    list.innerHTML = '';
    data.players.forEach(p => {
        const li = document.createElement('li');
        li.className = p.isHost ? 'host' : '';
        li.innerHTML = `
      <span class="player-icon">${p.isHost ? '👑' : '🏛️'}</span>
      <span>${p.name}</span>
      ${p.isHost ? '<span style="margin-left:auto;font-size:0.75rem;color:var(--gold-primary)">(Host)</span>' : ''}
      ${p.id === myId ? '<span style="margin-left:auto;font-size:0.75rem;color:var(--scarab-teal)">(You)</span>' : ''}
    `;
        list.appendChild(li);
    });

    const hint = document.getElementById('player-count-hint');
    const count = data.players.length;
    if (count < 2) {
        hint.textContent = `${count}/5 players — need at least 2 to start`;
    } else {
        hint.textContent = `${count}/5 players — ready to start!`;
    }

    // Show start button only for host with 2+ players
    const btnStart = document.getElementById('btn-start');
    const waitMsg = document.getElementById('waiting-msg');
    if (data.isHost && count >= 2) {
        btnStart.classList.remove('hidden');
        waitMsg.classList.add('hidden');
    } else if (data.isHost) {
        btnStart.classList.add('hidden');
        waitMsg.classList.add('hidden');
    } else {
        btnStart.classList.add('hidden');
        waitMsg.classList.remove('hidden');
        waitMsg.innerHTML = '<i class="fas fa-hourglass-half"></i> Ask host to start the game...';
    }
}

function startGame() {
    socket.emit('start-game', { code: myCode, playerId: myId }, (res) => {
        if (res.error) alert(res.error);
    });
}

function handleGameStarted() {
    showScreen('screen-game');
}

// ===== GAME STATE UPDATE =====
function handleGameStateUpdate(state) {
    gameState = state;
    renderGame();
}

// ===== GAME RENDERER =====
function renderGame() {
    if (!gameState) return;

    renderEpoch();
    renderRaTrack();
    renderTileBag();
    renderAuctionTrack();
    renderCenterSun();
    renderPlayers();
    renderActions();
    renderLog();

    // Overlays
    if (gameState.auctionInProgress) {
        renderAuctionOverlay();
    } else {
        document.getElementById('auction-overlay').classList.add('hidden');
    }

    if (gameState.awaitingDisasterResolution && gameState.disasterPlayerIndex === gameState.myIndex) {
        renderDisasterOverlay();
    } else {
        document.getElementById('disaster-overlay').classList.add('hidden');
    }

    if (gameState.scoringInProgress && !gameState.gameOver) {
        renderScoringOverlay();
    } else {
        document.getElementById('scoring-overlay').classList.add('hidden');
    }

    if (gameState.gameOver) {
        renderGameOver();
    } else {
        document.getElementById('gameover-overlay').classList.add('hidden');
    }
}

function renderEpoch() {
    const romanNumerals = ['', 'I', 'II', 'III'];
    document.getElementById('epoch-number').textContent = romanNumerals[gameState.epoch] || gameState.epoch;
}

function renderRaTrack() {
    const track = document.getElementById('ra-track');
    track.innerHTML = '';

    for (let i = 0; i < gameState.raTrackLength; i++) {
        const space = document.createElement('div');
        space.className = 'ra-track-space';

        if (i < gameState.raTrackPosition) {
            space.classList.add('filled');
        }

        if (i === gameState.raTrackPosition && gameState.raTrackPosition < gameState.raTrackLength) {
            space.classList.add('sun-boat');
            space.innerHTML = '⛵';
        }

        if (i === gameState.raTrackLength - 1) {
            space.classList.add('last-space');
        }

        track.appendChild(space);
    }
}

function renderTileBag() {
    document.getElementById('tiles-remaining').textContent = gameState.tileBagCount;
}

function renderAuctionTrack() {
    const track = document.getElementById('auction-track');
    track.innerHTML = '';

    for (let i = 0; i < 8; i++) {
        const slot = document.createElement('div');
        slot.className = 'auction-slot';

        if (i < gameState.auctionTrack.length) {
            const tile = gameState.auctionTrack[i];
            const info = TILE_INFO[tile.type] || { name: tile.type, emoji: '❓', category: 'unknown' };

            slot.classList.add('has-tile', `tile-cat-${info.category}`, 'tile-appear');

            // Make selectable during god spending
            if (isSpendingGods && info.category !== 'god') {
                slot.classList.add('selectable');
                if (selectedGodTarget === i) slot.classList.add('selected');
                slot.addEventListener('click', () => selectGodTarget(i));
            }

            slot.innerHTML = `
        <span class="tile-icon">${info.emoji}</span>
        <span class="tile-name">${info.name}</span>
      `;
        }

        track.appendChild(slot);
    }
}

function renderCenterSun() {
    const el = document.getElementById('center-sun');
    el.textContent = gameState.centerSunDisk;
}

function renderPlayers() {
    const strip = document.getElementById('players-strip');
    strip.innerHTML = '';

    gameState.players.forEach((player, idx) => {
        const board = document.createElement('div');
        board.className = 'player-board';

        if (idx === gameState.currentPlayerIndex && !gameState.auctionInProgress) {
            board.classList.add('active-player');
        }
        if (idx === gameState.myIndex) {
            board.classList.add('my-board');
        }

        // Header
        const header = document.createElement('div');
        header.className = 'player-board-header';

        const nameEl = document.createElement('div');
        nameEl.className = 'player-board-name';
        nameEl.innerHTML = `${player.isHost ? '<span class="crown">👑</span>' : ''}${player.name}${idx === gameState.myIndex ? ' (You)' : ''}`;

        header.appendChild(nameEl);

        if (idx === gameState.currentPlayerIndex && !gameState.auctionInProgress && !gameState.scoringInProgress) {
            const turn = document.createElement('span');
            turn.className = 'player-turn-indicator';
            turn.textContent = 'Turn';
            header.appendChild(turn);
        }

        if (gameState.auctionInProgress && idx === gameState.currentBidderIndex) {
            const bidding = document.createElement('span');
            bidding.className = 'player-turn-indicator';
            bidding.textContent = 'Bidding';
            header.appendChild(bidding);
        }

        board.appendChild(header);

        // Sun disks
        const disksEl = document.createElement('div');
        disksEl.className = 'player-sun-disks';

        const sortedDisks = [...player.sunDisks].sort((a, b) => a - b);
        sortedDisks.forEach(value => {
            const disk = document.createElement('div');
            disk.className = 'player-sun-disk';
            disk.textContent = value;
            disksEl.appendChild(disk);
        });

        // Show used disk count
        for (let i = 0; i < player.usedSunDisksCount; i++) {
            const disk = document.createElement('div');
            disk.className = 'player-sun-disk used';
            disk.textContent = '·';
            disksEl.appendChild(disk);
        }

        board.appendChild(disksEl);

        // Tiles summary
        const tilesEl = document.createElement('div');
        tilesEl.className = 'player-tiles-summary';

        const tileCounts = {};
        for (const tile of player.tiles) {
            const info = TILE_INFO[tile.type];
            if (info) {
                const key = info.category;
                if (!tileCounts[key]) tileCounts[key] = { emoji: info.emoji, count: 0, types: new Set() };
                tileCounts[key].count++;
                tileCounts[key].types.add(tile.type);
            }
        }

        // Show monument count specially (with type diversity)
        const categoryOrder = ['pharaoh', 'monument', 'god', 'gold', 'civilization', 'flood', 'nile'];
        const categoryEmojis = {
            pharaoh: '👑', monument: '🏛️', god: '🙏', gold: '💰',
            civilization: '🎨', flood: '🌊', nile: '💧'
        };

        for (const cat of categoryOrder) {
            if (tileCounts[cat]) {
                const badge = document.createElement('span');
                badge.className = 'tile-badge';
                badge.innerHTML = `<span class="badge-icon">${categoryEmojis[cat] || tileCounts[cat].emoji}</span><span class="badge-count">${tileCounts[cat].count}</span>`;
                badge.title = `${cat}: ${tileCounts[cat].count} tiles`;
                tilesEl.appendChild(badge);
            }
        }

        board.appendChild(tilesEl);
        strip.appendChild(board);
    });
}

function renderActions() {
    const actions = gameState.availableActions || [];
    const isMyTurn = gameState.currentPlayerIndex === gameState.myIndex;

    document.getElementById('btn-draw').disabled = !actions.includes('draw_tile');
    document.getElementById('btn-invoke-ra').disabled = !actions.includes('invoke_ra');
    document.getElementById('btn-spend-god').disabled = !actions.includes('spend_god');

    // God spending mode
    if (isSpendingGods) {
        document.getElementById('btn-spend-god').classList.add('hidden');
        document.getElementById('btn-end-god').classList.remove('hidden');
        document.getElementById('btn-end-god').disabled = false;
        document.getElementById('btn-draw').disabled = true;
        document.getElementById('btn-invoke-ra').disabled = true;
    } else {
        document.getElementById('btn-end-god').classList.add('hidden');
        document.getElementById('btn-spend-god').classList.remove('hidden');
    }
}

function renderLog() {
    const entries = document.getElementById('log-entries');
    entries.innerHTML = '';

    if (gameState.log) {
        [...gameState.log].reverse().forEach(entry => {
            const div = document.createElement('div');
            div.className = 'log-entry';
            div.textContent = entry.message;
            entries.appendChild(div);
        });
    }
}

// ===== AUCTION OVERLAY =====
function renderAuctionOverlay() {
    const overlay = document.getElementById('auction-overlay');
    overlay.classList.remove('hidden');

    const statusEl = document.getElementById('auction-status');
    const infoEl = document.getElementById('auction-info');
    const bidArea = document.getElementById('auction-bid-area');

    const raPlayer = gameState.players[gameState.raPlayerIndex];
    const currentBidder = gameState.players[gameState.currentBidderIndex];
    const isMyBid = gameState.currentBidderIndex === gameState.myIndex;

    statusEl.innerHTML = `<strong>${raPlayer.name}</strong> triggered the auction. ${currentBidder.name}'s turn to bid.`;

    // Show highest bid
    if (gameState.highestBid > 0) {
        const highBidder = gameState.players[gameState.highestBidderIndex];
        infoEl.innerHTML = `<div class="current-high-bid">Highest Bid: <strong>${gameState.highestBid}</strong> by ${highBidder.name}</div>`;
    } else {
        infoEl.innerHTML = '<div class="current-high-bid">No bids yet</div>';
    }

    bidArea.innerHTML = '';

    if (isMyBid) {
        const me = gameState.players[gameState.myIndex];
        const sortedDisks = [...me.sunDisks].sort((a, b) => a - b);

        // Show my sun disks as bid options
        sortedDisks.forEach(value => {
            const disk = document.createElement('div');
            disk.className = 'sun-disk';
            const canBid = value > gameState.highestBid;

            if (canBid) {
                disk.style.background = 'linear-gradient(135deg, #ffe44d, #c5a000, #8B6914)';
                disk.style.color = '#0a0e1a';
                disk.style.cursor = 'pointer';
                disk.addEventListener('click', () => sendAction('bid', { sunDiskValue: value }));
            } else {
                disk.classList.add('invalid-bid');
                disk.style.background = 'rgba(255,255,255,0.08)';
                disk.style.color = '#6b6050';
            }

            disk.textContent = value;
            bidArea.appendChild(disk);
        });

        // Pass button (check if allowed)
        const actions = gameState.availableActions || [];
        if (actions.includes('pass')) {
            const passBtn = document.createElement('button');
            passBtn.className = 'btn btn-pass';
            passBtn.innerHTML = '<i class="fas fa-times"></i> Pass';
            passBtn.addEventListener('click', () => sendAction('pass'));
            bidArea.appendChild(passBtn);
        }
    } else {
        bidArea.innerHTML = `<p style="color: var(--text-secondary); font-style: italic;">Waiting for ${currentBidder.name} to bid...</p>`;
    }
}

// ===== DISASTER OVERLAY =====
function renderDisasterOverlay() {
    const overlay = document.getElementById('disaster-overlay');
    overlay.classList.remove('hidden');

    const disaster = gameState.pendingDisasters[0];
    if (!disaster) return;

    const dInfo = TILE_INFO[disaster.type] || { name: 'Unknown', emoji: '❓' };
    document.getElementById('disaster-info').innerHTML =
        `<strong>${dInfo.emoji} ${dInfo.name}</strong> — Choose up to 2 tiles to discard.`;

    const me = gameState.players[gameState.myIndex];
    const choices = document.getElementById('disaster-choices');
    choices.innerHTML = '';
    selectedDisasterTiles = [];

    // Determine which tiles can be discarded
    let targetCategory;
    if (disaster.type === 'disaster_earthquake') targetCategory = 'monument';
    else if (disaster.type === 'disaster_funeral') targetCategory = 'pharaoh';
    else if (disaster.type === 'disaster_war') targetCategory = 'civilization';
    else if (disaster.type === 'disaster_drought') targetCategory = 'river';

    const matchingTiles = me.tiles.filter(t => {
        const info = TILE_INFO[t.type];
        if (!info) return false;
        if (targetCategory === 'river') {
            return info.category === 'flood' || info.category === 'nile';
        }
        return info.category === targetCategory;
    });

    matchingTiles.forEach(tile => {
        const info = TILE_INFO[tile.type];
        const el = document.createElement('div');
        el.className = 'disaster-tile-choice';
        el.innerHTML = `<span style="font-size:1.5rem">${info.emoji}</span><span style="font-size:0.75rem">${info.name}</span>`;
        el.addEventListener('click', () => {
            if (selectedDisasterTiles.includes(tile.id)) {
                selectedDisasterTiles = selectedDisasterTiles.filter(id => id !== tile.id);
                el.classList.remove('selected');
            } else if (selectedDisasterTiles.length < 2) {
                selectedDisasterTiles.push(tile.id);
                el.classList.add('selected');
            }
            document.getElementById('btn-resolve-disaster').disabled = selectedDisasterTiles.length === 0;
        });
        choices.appendChild(el);
    });

    document.getElementById('btn-resolve-disaster').disabled = true;
}

// ===== SCORING OVERLAY =====
function renderScoringOverlay() {
    const overlay = document.getElementById('scoring-overlay');
    overlay.classList.remove('hidden');

    document.getElementById('scoring-title').innerHTML =
        `<i class="fas fa-scroll"></i> Epoch ${gameState.epoch} Scoring`;

    const results = gameState.lastScoringResults;
    if (!results) return;

    const table = document.getElementById('scoring-table');
    const categories = ['pharaohs', 'nileFlood', 'gods', 'gold', 'civilizations'];
    if (gameState.epoch === 3) {
        categories.push('monuments', 'sunDisks');
    }

    const categoryLabels = {
        pharaohs: '👑 Pharaohs',
        nileFlood: '🌊 Nile/Flood',
        gods: '🙏 Gods',
        gold: '💰 Gold',
        civilizations: '🎨 Civilizations',
        monuments: '🏛️ Monuments',
        sunDisks: '☀️ Sun Disks',
    };

    let html = '<table><thead><tr><th>Player</th>';
    categories.forEach(cat => {
        html += `<th>${categoryLabels[cat]}</th>`;
    });
    html += '<th>Total</th></tr></thead><tbody>';

    results.forEach(r => {
        html += `<tr><td class="player-name-cell">${r.playerName}</td>`;
        categories.forEach(cat => {
            const val = r.breakdown[cat] || 0;
            const cls = val > 0 ? 'score-positive' : val < 0 ? 'score-negative' : 'score-zero';
            html += `<td class="${cls}">${val > 0 ? '+' : ''}${val}</td>`;
        });
        const cls = r.total > 0 ? 'score-positive' : r.total < 0 ? 'score-negative' : 'score-zero';
        html += `<td class="total-cell ${cls}">${r.total > 0 ? '+' : ''}${r.total}</td></tr>`;
    });

    html += '</tbody></table>';
    table.innerHTML = html;
}

// ===== GAME OVER OVERLAY =====
function renderGameOver() {
    const overlay = document.getElementById('gameover-overlay');
    overlay.classList.remove('hidden');

    // Also show scoring overlay if available
    if (gameState.lastScoringResults) {
        renderScoringOverlay();
    }

    const winner = gameState.players.find(p => p.id === gameState.winner);
    document.getElementById('winner-announcement').textContent =
        winner ? `${winner.name} wins the game!` : 'Game Over!';

    const scores = document.getElementById('final-scores');
    scores.innerHTML = '';

    // Sort players by score
    const sorted = [...gameState.players].sort((a, b) => {
        // For final display, we show all scores
        const scoreA = gameState.lastScoringResults?.find(r => r.playerId === a.id);
        const scoreB = gameState.lastScoringResults?.find(r => r.playerId === b.id);
        return 0; // keep order
    });

    gameState.players.forEach(p => {
        const row = document.createElement('div');
        row.className = 'final-score-row';
        if (p.id === gameState.winner) row.classList.add('winner');

        const result = gameState.lastScoringResults?.find(r => r.playerId === p.id);
        row.innerHTML = `
      <span>${p.id === gameState.winner ? '🏆 ' : ''}${p.name}</span>
      <span class="score-value">${p.score !== null ? p.score : '?'} pts</span>
    `;
        scores.appendChild(row);
    });
}

// ===== ACTIONS =====
function sendAction(action, payload = {}) {
    socket.emit('player-action', {
        code: myCode,
        playerId: myId,
        action,
        payload
    }, (res) => {
        if (res.error) {
            console.warn('Action error:', res.error);
            // Show brief notification
            showActionError(res.error);
        }
    });
}

function showActionError(msg) {
    // Create a temporary notification
    const notif = document.createElement('div');
    notif.style.cssText = `
    position: fixed; top: 20px; right: 20px; z-index: 200;
    background: rgba(220,38,38,0.9); color: white; padding: 12px 20px;
    border-radius: 8px; font-size: 0.9rem; font-family: 'Roboto', sans-serif;
    box-shadow: 0 4px 20px rgba(0,0,0,0.5); animation: fadeIn 0.3s ease;
  `;
    notif.textContent = msg;
    document.body.appendChild(notif);
    setTimeout(() => notif.remove(), 3000);
}

function enterGodSpendMode() {
    isSpendingGods = true;
    selectedGodTarget = -1;
    renderGame();
}

function endGodSpendMode() {
    isSpendingGods = false;
    selectedGodTarget = -1;
    sendAction('end_god_spending');
}

function selectGodTarget(index) {
    if (selectedGodTarget === index) {
        // Confirm the selection — spend the god tile
        sendAction('spend_god', { auctionTileIndex: index });
        selectedGodTarget = -1;
    } else {
        selectedGodTarget = index;
        renderAuctionTrack(); // re-render to show selection
    }
}

function acknowledgeScoring() {
    sendAction('acknowledge_scoring');
}

function resolveDisaster() {
    sendAction('resolve_disaster', {
        disasterIndex: 0,
        discardTileIds: selectedDisasterTiles
    });
    selectedDisasterTiles = [];
}

function toggleLog() {
    const log = document.getElementById('game-log');
    const toggle = document.getElementById('game-log-toggle');
    log.classList.toggle('hidden');
    toggle.style.display = log.classList.contains('hidden') ? 'flex' : 'none';
}
