const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { classifyFile, getDefaultTargetFormat, convertFile, mergePdfs } = require('./converter');

const ICON_PATH = path.join(__dirname, '..', 'assets', 'icon.ico');
let mainWindow = null;

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1060,
    height: 720,
    minWidth: 840,
    minHeight: 580,
    backgroundColor: '#ffffff',
    title: 'Kaste',
    icon: ICON_PATH,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'src', 'index.html'));
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Inspect dropped or selected file paths
ipcMain.handle('inspect-files', async (_event, filePaths) => {
  const results = [];
  for (const fp of filePaths) {
    if (!fp || !fs.existsSync(fp)) continue;
    const stat = fs.statSync(fp);
    if (!stat.isFile()) continue;
    const kind = classifyFile(fp);
    if (kind === 'unsupported') continue;

    results.push({
      inputPath: fp,
      name: path.basename(fp),
      ext: path.extname(fp).toLowerCase().replace('.', '').toUpperCase(),
      size: stat.size,
      kind,
      targetFormat: getDefaultTargetFormat(fp),
    });
  }
  return results;
});

// Native file picker
ipcMain.handle('pick-files', async () => {
  if (!mainWindow) return [];
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: 'Choose files to convert or compress',
    properties: ['openFile', 'multiSelections'],
    filters: [
      {
        name: 'Supported Media & PDFs',
        extensions: ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'tiff', 'bmp', 'mp4', 'webm', 'mov', 'mkv', 'avi', 'pdf'],
      },
      { name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'avif', 'gif', 'tiff', 'bmp'] },
      { name: 'Videos', extensions: ['mp4', 'webm', 'mov', 'mkv', 'avi'] },
      { name: 'PDF Documents', extensions: ['pdf'] },
    ],
  });
  return canceled ? [] : filePaths;
});

// Pick optional custom output folder
ipcMain.handle('pick-output-folder', async () => {
  if (!mainWindow) return null;
  const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
    title: 'Choose output folder',
    properties: ['openDirectory', 'createDirectory'],
  });
  return canceled || filePaths.length === 0 ? null : filePaths[0];
});

// Run a single conversion job with live progress events
ipcMain.handle('convert-file', async (_event, job) => {
  try {
    const result = await convertFile(job, (percent) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('conversion-progress', {
          id: job.id,
          percent,
        });
      }
    });
    return { ok: true, ...result };
  } catch (err) {
    return { ok: false, error: err.message || 'Conversion failed' };
  }
});

// Merge multiple queued PDFs into one file
ipcMain.handle('merge-pdfs', async (_event, payload) => {
  try {
    const result = await mergePdfs(payload);
    return { ok: true, ...result };
  } catch (err) {
    return { ok: false, error: err.message || 'Merge failed' };
  }
});

// Reveal output file in Windows Explorer
ipcMain.handle('show-in-folder', async (_event, filePath) => {
  if (filePath && fs.existsSync(filePath)) {
    shell.showItemInFolder(filePath);
    return true;
  }
  return false;
});
