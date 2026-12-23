// PeerJS 只負責配對；連上後遊戲訊息由瀏覽器間的 DataConnection 傳送。
const PREFIX = 'jit1151-05-';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function createNetwork(onEvent) {
  let peer = null;
  let connection = null;
  let role = null;
  let connected = false;
  let heartbeat = null;
  let reconnectTimer = null;
  let lastReceivedAt = 0;
  let ended = false;
  let roomCode = '';

  const emit = (type, detail = {}) => onEvent({ type, ...detail });
  const randomCode = () => Array.from({ length: 4 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
  const log = (direction, message) => console.log(`[net ${direction}]`, JSON.stringify(message));
  const readableError = (error) => error?.type === 'peer-unavailable'
    ? '找不到房間。請確認代碼，或請開房方重新開房。'
    : error?.message || '連線發生問題，請稍後重試。';

  function stopReconnectLoop() {
    if (reconnectTimer) clearInterval(reconnectTimer);
    reconnectTimer = null;
  }

  function send(message) {
    if (!connection?.open) return false;
    connection.send(message);
    if (message.type !== 'ping' && message.type !== 'pong') log('送出', message);
    return true;
  }

  function stopHeartbeat() {
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = null;
  }

  function markOffline(reason = 'connection-lost') {
    if (ended) return;
    ended = true;
    connected = false;
    stopHeartbeat();
    stopReconnectLoop();
    emit('offline', { reason });
  }

  function startHeartbeat() {
    stopHeartbeat();
    lastReceivedAt = Date.now();
    heartbeat = setInterval(() => {
      if (!connected) return;
      if (Date.now() - lastReceivedAt > 6000) {
        markOffline('heartbeat-timeout');
        connection?.close();
        return;
      }
      send({ type: 'ping', at: Date.now() });
    }, 2000);
  }

  function receive(data) {
    if (!data || typeof data !== 'object' || typeof data.type !== 'string') return;
    lastReceivedAt = Date.now();
    if (data.type === 'ping') {
      send({ type: 'pong', at: data.at });
      return;
    }
    if (data.type === 'pong') return;
    log('收到', data);
    if (data.type === 'bye') {
      markOffline('bye');
      return;
    }
    emit('message', { message: data });
  }

  function attachConnection(conn) {
    if (role === 'host' && connection && connection !== conn) {
      conn.close();
      return;
    }
    connection = conn;
    conn.on('open', () => {
      if (ended) return;
      connected = true;
      emit('connected', { role, roomCode });
      startHeartbeat();
    });
    conn.on('data', receive);
    conn.on('close', () => markOffline('connection-closed'));
    conn.on('error', (error) => {
      if (!connected) emit('connection-error', { message: readableError(error) });
    });
  }

  function cleanupPeer() {
    if (reconnectTimer) clearInterval(reconnectTimer);
    reconnectTimer = null;
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = null;
    if (connection) {
      try { connection.close(); } catch {}
    }
    connection = null;
    if (peer && !peer.destroyed) {
      try { peer.destroy(); } catch {}
    }
    peer = null;
  }

  function startHostPeer() {
    if (ended || role !== 'host') return;
    roomCode = randomCode();
    emit('room-code', { roomCode, peerId: PREFIX + roomCode });
    const current = new Peer(PREFIX + roomCode, { debug: 1 });
    peer = current;
    current.on('connection', attachConnection);
    current.on('disconnected', () => {
      if (connected || ended || current !== peer) return;
      emit('waiting-reconnect');
      if (!reconnectTimer) reconnectTimer = setInterval(() => {
        if (connected || ended || current !== peer || !current.disconnected) return;
        try { current.reconnect(); } catch {}
      }, 1500);
    });
    current.on('open', () => {
      stopReconnectLoop();
      emit('waiting', { roomCode });
    });
    current.on('error', (error) => {
      if (current !== peer || ended) return;
      if (error?.type === 'unavailable-id') {
        // PeerServer 重新配對時回報 ID 已被占用，既有 WebRTC 對戰仍可繼續。
        if (connected) return;
        try { current.destroy(); } catch {}
        setTimeout(startHostPeer, 80);
      } else if (error?.type === 'network' || error?.type === 'socket-error' || error?.type === 'socket-closed') {
        if (!connected) emit('waiting-reconnect');
        // PeerJS 的信令伺服器中斷不會關閉已建立的 DataConnection。
      } else if (!connected) {
        emit('connection-error', { message: readableError(error) });
      }
    });
  }

  function startHost() {
    cleanupPeer();
    ended = false;
    connected = false;
    role = 'host';
    startHostPeer();
  }

  function joinRoom(code) {
    cleanupPeer();
    ended = false;
    connected = false;
    role = 'guest';
    roomCode = code.toUpperCase();
    emit('joining', { roomCode });
    const current = new Peer(undefined, { debug: 1 });
    peer = current;
    current.on('open', () => {
      if (current !== peer || ended) return;
      stopReconnectLoop();
      attachConnection(current.connect(PREFIX + roomCode, { serialization: 'json', reliable: true }));
    });
    current.on('disconnected', () => {
      if (connected || ended || current !== peer) return;
      emit('waiting-reconnect');
      if (!reconnectTimer) reconnectTimer = setInterval(() => {
        if (connected || ended || current !== peer || !current.disconnected) return;
        try { current.reconnect(); } catch {}
      }, 1500);
    });
    current.on('error', (error) => {
      if (current !== peer || ended) return;
      if (error?.type === 'network' || error?.type === 'socket-error' || error?.type === 'socket-closed') {
        if (!connected) emit('waiting-reconnect');
        return;
      }
      if (!connected) emit('connection-error', { message: readableError(error) });
    });
  }

  function close() {
    if (connected) send({ type: 'bye' });
    markOffline('local-close');
    cleanupPeer();
  }

  return {
    startHost,
    joinRoom,
    send,
    close,
    get connected() { return connected; },
    get role() { return role; },
  };
}
