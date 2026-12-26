const net = require('node:net');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const root = fs.realpathSync(path.join(__dirname, '..'));
const windows = process.platform === 'win32';
const key = crypto.createHash('sha256').update(windows ? root.toLowerCase() : root).digest('hex').slice(0, 24);
// Windows named pipes are automatically released when the owner exits.
const endpoint = windows ? `\\\\.\\pipe\\hexora-dev-${key}` : path.join(require('node:os').tmpdir(), `hexora-dev-${key}.sock`);
const guard = net.createServer(socket => socket.end());
function occupied(host) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({ host, port: 1420 });
    socket.setTimeout(1500);
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('error', error => {
      socket.destroy();
      if (['ECONNREFUSED', 'EAFNOSUPPORT', 'EADDRNOTAVAIL'].includes(error.code)) resolve(false);
      else reject(error);
    });
    socket.once('timeout', () => { socket.destroy(); reject(new Error(`Port check timed out on ${host}`)); });
  });
}
guard.on('error', error => {
  console.error(error.code === 'EADDRINUSE' ? 'Hexora development launcher is already active (or its socket remains). Stop the existing launcher first.' : error.message);
  process.exitCode = 1;
});
guard.listen(endpoint, async () => {
  try {
    if ((await Promise.all(['127.0.0.1', '::1'].map(occupied))).some(Boolean)) {
      throw new Error('Port 1420 is already in use. Stop the existing dev server first. No processes were terminated.');
    }
    const child = windows
      ? spawn('cmd.exe', ['/d', '/s', '/c', 'npm run tauri dev'], { cwd: root, stdio: 'inherit' })
      : spawn('npm', ['run', 'tauri', 'dev'], { cwd: root, stdio: 'inherit' });
    // Ctrl+C reaches the attached console process group on Windows.
    // Keep the guard until the child actually exits.
    process.on('SIGINT', () => { if (!windows) child.kill('SIGINT'); });
    process.on('SIGTERM', () => { child.kill('SIGTERM'); });
    child.once('error', error => { console.error(error.message); process.exitCode = 1; guard.close(); });
    child.once('exit', (code, signal) => { process.exitCode = code ?? (signal ? 1 : 0); guard.close(); });
  } catch (error) {
    console.error(error.message); process.exitCode = 1; guard.close();
  }
});
