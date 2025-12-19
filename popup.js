const runButton = document.getElementById('run');
const statusEl = document.getElementById('status');

function setStatus(text) {
  statusEl.textContent = text;
}

runButton.addEventListener('click', async () => {
  runButton.disabled = true;
  setStatus('正在注入脚本...');

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    if (!tab?.id || !tab.url) {
      setStatus('未找到当前标签页。');
      return;
    }

    if (!tab.url.startsWith('https://naotu.baidu.com/')) {
      setStatus('请在 https://naotu.baidu.com/ 页面使用该插件。');
      return;
    }

    const response = await chrome.runtime.sendMessage({
      type: 'RUN_BATCH_EXPORT',
      tabId: tab.id,
    });

    if (response?.ok) {
      setStatus('已触发批量导出，请稍候（导出结果会自动下载）。');
      return;
    }

    setStatus(response?.error || '触发失败：未知错误');
  } catch (error) {
    setStatus(`触发失败：${String(error)}`);
  } finally {
    runButton.disabled = false;
  }
});
