const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const { spawn } = require('node:child_process');
const path = require('node:path');
const http = require('node:http');

const port = 31415;
let serverProcess;

function projectRoot() {
  return app.isPackaged ? process.resourcesPath : path.resolve(__dirname, '..');
}

function startNextServer() {
  const root = projectRoot();
  const environment = {
    ...process.env,
    PORT: String(port),
    HOSTNAME: '127.0.0.1',
    NEXT_TELEMETRY_DISABLED: '1',
    CODEX_HOME: path.join(app.getPath('userData'), '.codex-runtime'),
    WORKFLOW_STUDIO_DATA_DIR: path.join(app.getPath('userData'), 'data')
  };
  // Invoke JavaScript entrypoints directly. Spawning npm.cmd with shell
  // execution disabled produces EINVAL on some managed Windows machines.
  const developmentNode = process.env.npm_node_execpath || (process.platform === 'win32'
    ? path.join(process.env.ProgramFiles || 'C:\\Program Files', 'nodejs', 'node.exe')
    : 'node');
  const command = app.isPackaged ? process.execPath : developmentNode;
  const args = app.isPackaged
    ? [path.join(root, '.next', 'standalone', 'server.js')]
    : [path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next'), 'dev', '-p', String(port)];
  if (app.isPackaged) environment.ELECTRON_RUN_AS_NODE = '1';

  serverProcess = spawn(command, args, {
    cwd: root,
    env: environment,
    windowsHide: true,
    stdio: 'pipe'
  });
  serverProcess.stderr.on('data', (chunk) => console.error(`[next] ${chunk}`));
  serverProcess.stdout.on('data', (chunk) => console.log(`[next] ${chunk}`));
}

function waitForServer() {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    serverProcess.once('error', (error) => reject(new Error(`Could not start the local Next.js server: ${error.message}`)));
    const check = () => {
      const request = http.get(`http://127.0.0.1:${port}`, (response) => { response.resume(); resolve(); });
      request.on('error', () => {
        if (Date.now() - started > 30000) reject(new Error('Workflow Studio server did not start within 30 seconds.'));
        else setTimeout(check, 250);
      });
    };
    check();
  });
}

async function createWindow() {
  try {
    startNextServer();
    await waitForServer();
    const window = new BrowserWindow({
      width: 1440,
      height: 960,
      minWidth: 960,
      minHeight: 700,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        preload: path.join(__dirname, 'preload.cjs')
      }
    });
    await window.loadURL(`http://127.0.0.1:${port}`);
  } catch (error) {
    dialog.showErrorBox('Workflow Studio could not start', error.message);
    app.quit();
  }
}

app.whenReady().then(() => {
  ipcMain.handle('workspace:select-folder', async () => {
    const options = {
      title: 'Select or create a project folder',
      properties: ['openDirectory', 'createDirectory']
    };
    const focusedWindow = BrowserWindow.getFocusedWindow();
    const result = focusedWindow ? await dialog.showOpenDialog(focusedWindow, options) : await dialog.showOpenDialog(options);
    return result.canceled ? null : result.filePaths[0] ?? null;
  });
  return createWindow();
});
app.on('window-all-closed', () => { if (serverProcess) serverProcess.kill(); if (process.platform !== 'darwin') app.quit(); });
app.on('before-quit', () => { if (serverProcess) serverProcess.kill(); });
