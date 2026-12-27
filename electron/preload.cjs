const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  platform: process.platform,
  getInfo: () => ipcRenderer.invoke('app:info'),
  saveFile: (payload) => ipcRenderer.invoke('file:save', payload),
  showFile: (filePath) => ipcRenderer.invoke('file:show', filePath),
  aiRequest: (payload) => ipcRenderer.invoke('ai:request', payload),
  aiTranscribe: (payload) => ipcRenderer.invoke('ai:transcribe', payload),
  communityRequest: (payload) => ipcRenderer.invoke('community:request', payload),
  openBrowser: (payload) => ipcRenderer.invoke('browser:open', payload),
  googleOAuth: (payload) => ipcRenderer.invoke('google:oauth', payload),
  checkForUpdates: (options) => ipcRenderer.invoke('update:check', options),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  onUpdateStatus: (callback) => {
    const listener = (_event, data) => callback(data);
    ipcRenderer.on('update:status', listener);
    return () => ipcRenderer.removeListener('update:status', listener);
  },
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  notify: (title, body) => ipcRenderer.invoke('notify', { title, body }),
  enterExamRoom: (examId, random) => ipcRenderer.invoke('exam:enter', { examId, random: Boolean(random) }),
  finishExamRoom: (attemptId) => ipcRenderer.invoke('exam:finish', { attemptId }),
  leaveExamRoom: () => ipcRenderer.invoke('exam:leave'),
  onExamFinished: (callback) => {
    const listener = (_event, data) => callback(data || {});
    ipcRenderer.on('exam:finished', listener);
    return () => ipcRenderer.removeListener('exam:finished', listener);
  },
  onExamLeft: (callback) => {
    const listener = (_event, data) => callback(data || {});
    ipcRenderer.on('exam:left', listener);
    return () => ipcRenderer.removeListener('exam:left', listener);
  },
});
