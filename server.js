// CIRCUIT server: serves the game and relays online multiplayer (Socket.IO).
// Runs locally and on Render. Online games survive a reload: players rejoin with a seat token
// and get 30s to come back before the game ends.
//
//   npm install   then   node server.js   (or: npm start)
//   Online multiplayer needs NO key.

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const http = require('http');
const crypto = require('crypto');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 8787;

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(__dirname));           // serve index.html (game UI) + assets

/* ---------------- Online multiplayer relay (host-authoritative) ----------------
 * The host's browser runs the game and streams its full state here. The server keeps the latest
 * copy so either player can reload and rejoin with their seat token. If a player drops, the other
 * gets a 30s countdown; if the host drops, the guest is handed the full state and runs the game
 * until the host is back. Otherwise the guest only sees a copy with the host's contract removed.
 */
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' }, maxHttpBufferSize: 5e6 });   // end-of-game replay can be a few hundred KB
const GRACE_MS = 30000;
const rooms = {};   // code -> { seats:{host,guest}, auth:'host'|'guest', full, replay:[], over }

function genCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // no easily-confused chars
  let c; do { c = ''; for (let i = 0; i < 4; i++) c += A[(Math.random() * A.length) | 0]; } while (rooms[c]);
  return c;
}
const genToken = () => crypto.randomBytes(16).toString('hex');
const other = (r) => (r === 'host' ? 'guest' : 'host');
const newSeat = (name, sid) => ({ token: genToken(), name, sid, timer: null, deadline: 0 });
function sidOf(room, role) { const s = room.seats[role]; return s ? s.sid : null; }
function viewFor(room, role) {
  const g = room.full;
  if (!g || role === 'host' || room.auth === 'guest') return g;
  return Object.assign({}, g, { contract: [null, g.contract ? g.contract[1] : null] });
}
function peerInfo(room, role) {
  const s = room.seats[other(role)];
  if (!s) return null;
  return { name: s.name, connected: !!s.sid, msLeft: !s.sid && s.deadline ? Math.max(0, s.deadline - Date.now()) : 0 };
}
function clearTimers(room) {
  ['host', 'guest'].forEach((k) => { const s = room.seats[k]; if (s) { clearTimeout(s.timer); s.timer = null; s.deadline = 0; } });
}
function endRoom(code, reason, exceptSid) {
  const room = rooms[code]; if (!room) return;
  clearTimers(room);
  ['host', 'guest'].forEach((k) => { const sid = sidOf(room, k); if (sid && sid !== exceptSid) io.to(sid).emit('opponentLeft', { reason }); });
  delete rooms[code];
}

io.on('connection', (socket) => {
  let code = null, role = null;
  const myRoom = () => { const r = rooms[code]; return r && sidOf(r, role) === socket.id ? r : null; };
  const authRoom = () => { const r = myRoom(); return r && r.auth === role ? r : null; };

  socket.on('create', (data, ack) => {
    if (typeof data === 'function') { ack = data; data = {}; }
    if (myRoom()) { if (ack) ack({ ok: false, error: 'Already in a game.' }); return; }
    const name = (data && data.name) || 'Player 1';
    code = genCode(); role = 'host';
    rooms[code] = { seats: { host: newSeat(name, socket.id), guest: null }, auth: 'host', full: null, replay: [], over: false };
    if (ack) ack({ ok: true, code, role, token: rooms[code].seats.host.token });
  });

  socket.on('join', (c, data, ack) => {
    if (typeof data === 'function') { ack = data; data = {}; }
    if (myRoom()) { if (ack) ack({ ok: false, error: 'Already in a game.' }); return; }
    const name = (data && data.name) || 'Player 2';
    const cv = String(c || '').toUpperCase(); const room = rooms[cv];
    if (!room) { if (ack) ack({ ok: false, error: 'No game with that code.' }); return; }
    if (room.seats.guest) { if (ack) ack({ ok: false, error: 'That game is already full.' }); return; }
    room.seats.guest = newSeat(name, socket.id); code = cv; role = 'guest';
    if (ack) ack({ ok: true, code: cv, role, token: room.seats.guest.token, hostName: room.seats.host.name, peer: peerInfo(room, role) });
    const h = sidOf(room, 'host');
    if (h) io.to(h).emit('opponentJoined', { guestName: name });          // tell host to start
  });

  // reload / reconnect: reclaim a seat by its token
  socket.on('rejoin', (d, ack) => {
    if (typeof ack !== 'function') return;
    const cv = String((d && d.code) || '').toUpperCase(); const room = rooms[cv];
    const r = room && ['host', 'guest'].find((k) => room.seats[k] && room.seats[k].token === (d && d.token));
    if (!r) { ack({ ok: false, error: 'gone' }); return; }
    const s = room.seats[r], old = s.sid;
    clearTimeout(s.timer); s.timer = null; s.deadline = 0; s.sid = socket.id; code = cv; role = r;
    if (old && old !== socket.id) {          // same seat still open (another tab, or the pre-reload socket): newest wins
      const os = io.sockets.sockets.get(old);
      if (os) { os.emit('replaced'); os.disconnect(true); }
    }
    const wasAuth = room.auth;
    if (r === 'host') room.auth = 'host';
    else if (!sidOf(room, 'host') && room.full && !room.over) room.auth = 'guest';
    const osid = sidOf(room, other(r));
    if (osid) {
      if (!old) io.to(osid).emit('peerBack', { name: s.name });   // only after a real drop (a tab swap never sent peerDropped)
      if (wasAuth === 'guest' && room.auth === 'host') io.to(osid).emit('authority', { auth: false });
    }
    ack({
      ok: true, code: cv, role: r, name: s.name,
      hostName: room.seats.host.name, guestName: room.seats.guest ? room.seats.guest.name : null,
      auth: room.auth === r, full: viewFor(room, r),
      replay: (room.auth === r || room.over) ? room.replay : null,
      over: room.over, peer: peerInfo(room, r),
    });
  });

  socket.on('state', (g) => {                                   // authority -> server -> other player
    const room = authRoom(); if (!room) return;
    room.full = g;
    const o = other(role), osid = sidOf(room, o);
    if (osid) io.to(osid).emit('state', viewFor(room, o));
  });
  socket.on('frame', (f) => {                                   // one replay snapshot per turn
    const room = authRoom(); if (room && room.replay.length < 1000) room.replay.push(f);
  });
  socket.on('replay', (rp) => {                                 // end of game: full replay
    const room = authRoom(); if (!room) return;
    if (Array.isArray(rp)) room.replay = rp;
    room.over = true; clearTimers(room);
    const osid = sidOf(room, other(role));
    if (osid) io.to(osid).emit('replay', room.replay);
  });
  socket.on('action', (a) => {                                  // non-authority -> authority
    const room = myRoom(); if (!room || room.auth === role) return;
    const asid = sidOf(room, room.auth); if (asid) io.to(asid).emit('action', a);
  });

  socket.on('leave', (ack) => {
    const room = myRoom();
    if (room) endRoom(code, (room.seats[role].name || 'Your opponent') + ' left the game.', socket.id);
    code = null; role = null;
    if (typeof ack === 'function') ack();
  });

  socket.on('disconnect', () => {
    const room = myRoom(); if (!room) return;                   // replaced by a newer socket, or already left
    const c = code, s = room.seats[role];
    s.sid = null;
    const osid = sidOf(room, other(role));
    if (room.over) { if (!osid) delete rooms[c]; return; }
    s.deadline = Date.now() + GRACE_MS;
    s.timer = setTimeout(() => endRoom(c, s.name + ' did not reconnect within 30 seconds.'), GRACE_MS);
    if (osid) {
      io.to(osid).emit('peerDropped', { name: s.name, msLeft: GRACE_MS });
      if (role === 'host' && room.full) {
        room.auth = 'guest';
        io.to(osid).emit('authority', { auth: true, full: room.full, replay: room.replay });
      }
    }
  });
});

server.listen(PORT, () => console.log('CIRCUIT server on http://localhost:' + PORT + '   (online multiplayer)'));
