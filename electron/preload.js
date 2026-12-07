const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('kasteAPI', {
  getPathForFile: (file) => webUtils.getPathForFile(file),
  inspectFiles: (paths) => ipcRenderer.invoke('inspect-files', paths),
  pickFiles: () => ipcRenderer.invoke('pick-files'),
  pickOutputFolder: () => ipcRenderer.invoke('pick-output-folder'),
  convertFile: (job) => ipcRenderer.invoke('convert-file', job),
  mergePdfs: (payload) => ipcRenderer.invoke('merge-pdfs', payload),
  showInFolder: (filePath) => ipcRenderer.invoke('show-in-folder', filePath),
  onProgress: (cb) => {
    const listener = (_evt, data) => cb(data);
    ipcRenderer.on('conversion-progress', listener);
    return () => ipcRenderer.removeListener('conversion-progress', listener);
  },
});
