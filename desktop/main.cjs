'use strict';

const { app, BrowserWindow, Menu, dialog, screen, shell } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const HOST = '127.0.0.1';
// 固定端口很关键：localStorage 按“协议 + 域名 + 端口”隔离，端口变化会丢失面试记忆。
const PORT = 43173;
const APP_TITLE = '到面 · O2O 面试模拟器';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-cache',
  'Content-Security-Policy': [
    "default-src 'self' blob: data:",
    // Vosk 的本地 WASM Worker 会用 new Function 生成异常类型；只加载打包内的可信脚本。
    "script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    // blob: 用于读取两个模型分片在本地拼接后的 Blob URL；不会发起外部上传。
    "connect-src 'self' blob: http: https:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "frame-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; '),
};

let mainWindow = null;
let staticServer = null;
let logFile = null;

function writeLog(message) {
  if (!logFile) return;
  try {
    fs.appendFileSync(logFile, `[${new Date().toISOString()}] ${message}\n`, 'utf8');
  } catch {
    // 日志失败不影响应用运行。
  }
}

function getDistRoot() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'dist')
    : path.resolve(__dirname, '..', 'dist');
}

function resolveStaticFile(root, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded === '/' || decoded === '') decoded = '/index.html';
  const relative = decoded.replace(/^\/+/, '');
  const rootWithSep = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
  const candidate = path.resolve(root, relative);
  if (candidate !== root && !candidate.startsWith(rootWithSep)) return null;
  try {
    const stat = fs.statSync(candidate);
    if (!stat.isFile()) return null;
    return candidate;
  } catch {
    return null;
  }
}

function startStaticServer() {
  if (staticServer) return Promise.resolve(staticServer);
  return new Promise((resolve, reject) => {
    const root = getDistRoot();
    const indexFile = path.join(root, 'index.html');
    if (!fs.existsSync(indexFile)) {
      reject(new Error(`找不到前端资源：${indexFile}`));
      return;
    }

    const server = http.createServer((request, response) => {
      try {
        if (request.method !== 'GET' && request.method !== 'HEAD') {
          response.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
          response.end('Method Not Allowed');
          return;
        }
        const requestUrl = new URL(request.url || '/', `http://${HOST}:${PORT}`);
        const filePath = resolveStaticFile(root, requestUrl.pathname);
        if (!filePath) {
          response.writeHead(404, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
          response.end('Not Found');
          return;
        }
        const extension = path.extname(filePath).toLowerCase();
        const stat = fs.statSync(filePath);
        response.writeHead(200, {
          ...SECURITY_HEADERS,
          'Content-Type': MIME_TYPES[extension] || 'application/octet-stream',
          'Content-Length': stat.size,
        });
        if (request.method === 'HEAD') {
          response.end();
          return;
        }
        const stream = fs.createReadStream(filePath);
        stream.on('error', () => {
          if (!response.headersSent) response.writeHead(500);
          response.end();
        });
        stream.pipe(response);
      } catch (error) {
        writeLog(`request error: ${error && error.stack ? error.stack : error}`);
        if (!response.headersSent) {
          response.writeHead(500, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8' });
        }
        response.end('Internal Server Error');
      }
    });

    server.on('error', (error) => {
      reject(
        new Error(
          error && error.code === 'EADDRINUSE'
            ? `本地端口 ${PORT} 已被其他程序占用。请关闭占用该端口的程序后重试。`
            : `${error && error.message ? error.message : '未知错误'}`,
        ),
      );
    });
    server.listen(PORT, HOST, () => {
      staticServer = server;
      writeLog(`static server ready at http://${HOST}:${PORT}`);
      resolve(server);
    });
  });
}

function createWindow() {
  const workArea = screen.getPrimaryDisplay().workAreaSize;
  const width = Math.max(960, Math.min(1440, workArea.width - 64));
  const height = Math.max(680, Math.min(940, workArea.height - 64));
  const windowOptions = {
    width,
    height,
    minWidth: 960,
    minHeight: 660,
    show: false,
    center: true,
    title: APP_TITLE,
    backgroundColor: '#f5f1e8',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  };
  if (!app.isPackaged) {
    const windowIcon = path.resolve(__dirname, '..', 'build', 'icon.png');
    if (fs.existsSync(windowIcon)) windowOptions.icon = windowIcon;
  }
  mainWindow = new BrowserWindow(windowOptions);

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow) return;
    mainWindow.show();
    mainWindow.focus();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  const appOrigin = `http://${HOST}:${PORT}`;
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(appOrigin)) return;
    event.preventDefault();
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
  });

  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    writeLog(`renderer gone: ${JSON.stringify(details)}`);
  });

  void mainWindow.loadURL(`${appOrigin}/`);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.setAppUserModelId('com.daomian.interview');

  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    try {
      logFile = path.join(app.getPath('userData'), 'daomian.log');
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      writeLog(`starting app ${app.getVersion()} packaged=${app.isPackaged}`);
      await startStaticServer();
      createWindow();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      writeLog(`startup failed: ${message}`);
      dialog.showErrorBox('到面无法启动', `启动本地服务时遇到问题：\n\n${message}`);
      app.quit();
    }
  });

  app.on('before-quit', () => {
    if (staticServer) {
      try {
        staticServer.close();
      } catch {
        // ignore
      }
      staticServer = null;
    }
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
