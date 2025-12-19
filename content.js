const WIDGET_ID = 'baidu-naotu-export-widget';
const EVENT_NAME = 'BAIDU_NAOTU_EXPORT_PROGRESS';

function ensureWidget() {
  const existing = document.getElementById(WIDGET_ID);
  if (existing) {
    return existing;
  }

  const root = document.createElement('div');
  root.id = WIDGET_ID;

  root.innerHTML = `
    <div class="header">
      <div>Baidu 脑图批量导出</div>
      <button class="close" title="隐藏">×</button>
    </div>
    <div class="body">
      <button class="run" type="button">批量导出</button>
      <div class="hint">建议在 https://naotu.baidu.com/home 登录后尽量不要刷新页面。</div>
      <div class="status"></div>
    </div>
  `;

  document.documentElement.appendChild(root);

  const closeButton = root.querySelector('.close');
  const runButton = root.querySelector('.run');
  const statusEl = root.querySelector('.status');

  let tickerId = null;
  let startTimeMs = null;
  let lastStage = null;
  let lastMessage = '';

  const setStatus = (text) => {
    statusEl.textContent = text;
  };

  const formatDuration = (ms) => {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const paddedSeconds = String(seconds).padStart(2, '0');
    return `${minutes}:${paddedSeconds}`;
  };

  const stopTicker = () => {
    if (tickerId) {
      clearInterval(tickerId);
      tickerId = null;
    }
    startTimeMs = null;
  };

  const startTicker = () => {
    stopTicker();
    startTimeMs = Date.now();
    tickerId = window.setInterval(() => {
      if (!startTimeMs) {
        return;
      }
      const durationText = formatDuration(Date.now() - startTimeMs);
      const stageText = lastStage ? `阶段：${lastStage}` : '阶段：等待中';
      const messageText = lastMessage ? `\n${lastMessage}` : '';
      setStatus(`运行中 ${durationText}\n${stageText}${messageText}`);
    }, 1000);
  };

  const setRunning = (isRunning) => {
    runButton.disabled = isRunning;
  };

  closeButton.addEventListener('click', () => {
    root.style.display = 'none';
  });

  runButton.addEventListener('click', async () => {
    setRunning(true);
    lastStage = 'TRIGGER';
    lastMessage = '正在触发批量导出...';
    setStatus(lastMessage);
    startTicker();

    try {
      const response = await chrome.runtime.sendMessage({ type: 'RUN_BATCH_EXPORT' });
      if (!response?.ok) {
        stopTicker();
        setRunning(false);
        setStatus(response?.error || '触发失败：未知错误');
        return;
      }

      lastStage = 'TRIGGERED';
      lastMessage = '已触发，请稍候（正在等待页面侧打包/下载）...';
      setStatus(lastMessage);
    } catch (error) {
      stopTicker();
      setRunning(false);
      setStatus(`触发失败：${String(error)}`);
    }
  });

  window.addEventListener(EVENT_NAME, (event) => {
    const detail = event?.detail;
    if (!detail) {
      return;
    }

    const message = typeof detail.message === 'string' ? detail.message : '';
    lastStage = typeof detail.stage === 'string' ? detail.stage : lastStage;
    lastMessage = message;
    if (message) {
      setStatus(message);
    }

    if (detail.stage === 'DONE' || detail.stage === 'ERROR') {
      stopTicker();
      setRunning(false);
    }
  });

  return root;
}

function shouldShowWidget() {
  return location.hostname === 'naotu.baidu.com';
}

if (shouldShowWidget()) {
  ensureWidget();
}
