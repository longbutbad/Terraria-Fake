// OpenWorld Multiplayer Server
// Run: node server.js
// Requires: npm install ws

const WebSocket = require('ws');
const PORT = process.env.PORT || 8080;
const wss = new WebSocket.Server({ port: PORT });

let players = new Map(); // id -> { ws, name, x, y, right, swingT, af }
let nextId = 1;

wss.on('connection', (ws) => {
  const id = nextId++;
  players.set(id, { ws, name: 'Player' + id, x: 0, y: 0, right: true, swingT: 0, af: 0 });
  console.log(`Player ${id} connected. Total: ${players.size}`);

  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    const p = players.get(id);
    if (!p) return;

    switch (msg.type) {
      case 'join':
        p.name = String(msg.name || ('Player' + id)).slice(0, 16);
        // Tell new player about existing players
        ws.send(JSON.stringify({
          type: 'welcome',
          id,
          players: [...players.entries()]
            .filter(([pid]) => pid !== id)
            .map(([pid, pp]) => ({ id: pid, name: pp.name, x: pp.x, y: pp.y, right: pp.right }))
        }));
        // Tell existing players about new player
        broadcast(id, { type: 'player_join', id, name: p.name, x: p.x, y: p.y });
        console.log(`${p.name} (${id}) joined. Total: ${players.size}`);
        break;

      case 'move':
        p.x = msg.x; p.y = msg.y;
        p.right = msg.right; p.swingT = msg.swingT; p.af = msg.af;
        broadcast(id, { type: 'player_move', id, x: msg.x, y: msg.y, right: msg.right, swingT: msg.swingT, af: msg.af });
        break;

      case 'block_set':
        broadcast(null, { type: 'block_set', id, x: msg.x|0, y: msg.y|0, tile: msg.tile|0 });
        break;

      case 'block_break':
        broadcast(null, { type: 'block_break', id, x: msg.x|0, y: msg.y|0 });
        break;

      case 'chat':
        const text = String(msg.msg || '').slice(0, 100).trim();
        if (!text) break;
        broadcast(null, { type: 'chat', id, name: p.name, msg: text });
        console.log(`[Chat] ${p.name}: ${text}`);
        break;
    }
  });

  ws.on('close', () => {
    const p = players.get(id);
    broadcast(id, { type: 'player_leave', id });
    players.delete(id);
    console.log(`${p?.name || id} disconnected. Total: ${players.size}`);
  });

  ws.on('error', () => ws.terminate());
});

function broadcast(excludeId, msg) {
  const data = JSON.stringify(msg);
  for (const [pid, p] of players) {
    if (pid === excludeId) continue;
    if (p.ws.readyState === WebSocket.OPEN) p.ws.send(data);
  }
}

console.log(`OpenWorld server running on ws://localhost:${PORT}`);
console.log('Share your IP with friends so they can connect!');
