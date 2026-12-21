// Electron shell for the SynthForge web UI.
// The UI is served from a privileged app:// scheme instead of file:// so that ES module workers,
// fetch and the Web Audio API behave exactly as they do on the Vite dev server.
const { app, BrowserWindow, Menu, protocol, net, session, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const DIST = path.join(__dirname, '..', 'dist');
const SMOKE = process.env.SYNTHFORGE_SMOKE === '1';
// Content-Security-Policy for the packaged app (sent as a header, so the web build and the Vite dev server are unaffected)
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'none'";

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

function createWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0b0714',
    title: 'SynthForge',
    show: !SMOKE,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.setMenuBarVisibility(false);
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  // the window only ever shows the app itself: no navigating away (links open in the browser instead)
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://synthforge/')) e.preventDefault(); });
  win.loadURL('app://synthforge/index.html');
  if (SMOKE) smokeTest(win);
  return win;
}

// `SYNTHFORGE_SMOKE=1 electron .` loads the UI headless, renders a note through the worker and exits 0/1.
function smokeTest(win) {
  const errors = [];
  win.webContents.on('console-message', (event) => { const e = event.level !== undefined ? event : { level: 0 }; if (e.level === 'error' || e.level === 3) errors.push(event.message); });
  win.webContents.on('did-fail-load', (_e, code, desc) => errors.push(`load failed ${code} ${desc}`));
  win.webContents.on('did-finish-load', async () => {
    try {
      await new Promise((r) => setTimeout(r, 2500));
      // render a sound effect through the worker and read the result back from the page
      const info = await win.webContents.executeJavaScript(`(async () => {
        document.getElementById('sfxGo').click();
        for (let i = 0; i < 100 && !document.getElementById('sfxInfo').textContent; i++) await new Promise((r) => setTimeout(r, 100));
        return {
          title: document.title, worker: typeof Worker, nav: document.querySelectorAll('button.nav').length,
          patches: Number(document.getElementById('bankCount').textContent), sfx: document.getElementById('sfxInfo').textContent,
        };
      })()`);
      console.log('smoke', JSON.stringify(info), 'errors', errors.length);
      for (const e of errors) console.log('console error:', e);
      app.exit(errors.length === 0 && info.nav >= 3 && info.patches >= 1024 && /Hz/.test(info.sfx) ? 0 : 1);
    } catch (err) {
      console.log('smoke failed', err);
      app.exit(1);
    }
  });
  setTimeout(() => { console.log('smoke timeout'); app.exit(1); }, 30000);
}

app.whenReady().then(() => {
  protocol.handle('app', (request) => {
    const url = new URL(request.url);
    const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const file = path.normalize(path.join(DIST, rel));
    if (!file.startsWith(DIST + path.sep)) return new Response('forbidden', { status: 403 });
    return net.fetch(pathToFileURL(file).toString()).then((r) => {
      const headers = new Headers(r.headers);
      headers.set('Content-Security-Policy', CSP);
      return new Response(r.body, { status: r.status, statusText: r.statusText, headers });
    });
  });
  // nothing in the UI needs camera, microphone, notifications ...: say no to every permission request
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      { role: 'appMenu' }, { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' },
    ]));
  } else {
    Menu.setApplicationMenu(null);
  }
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
