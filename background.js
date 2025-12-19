const OFFICIAL_EXPORT_B64_RESOURCE_PATH = 'official_export.b64';

/**
 * 注意：chrome.scripting.executeScript({ func }) 注入时不会携带外层作用域。
 * 所以依赖加载函数必须写在注入函数内部，且需要通过 args 传入需要执行的脚本内容。
 */
async function injectedRun(source) {
  const progressEventName = 'BAIDU_NAOTU_EXPORT_PROGRESS';

  /**
   * @param {{ stage: string, message: string }} payload
   */
  function emitProgress(payload) {
    try {
      window.dispatchEvent(new CustomEvent(progressEventName, { detail: payload }));
    } catch {
      // ignore
    }
  }

  /**
   * @param {string} base64
   * @returns {string}
   */
  function decodeBase64Utf8(base64) {
    const cleaned = String(base64).replace(/\s+/g, '').replace(/%$/, '');
    const binary = atob(cleaned);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder('utf-8').decode(bytes);
  }

  /**
   * @param {string} url
   * @returns {Promise<void>}
   */
  function loadScript(url) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error(`Failed to load script: ${url}`));
      document.head.appendChild(script);
    });
  }

  try {
    emitProgress({ stage: 'START', message: '开始加载依赖...' });

    if (!window.jQuery) {
      emitProgress({ stage: 'LOAD_JQUERY', message: '正在加载 jQuery...' });
      await loadScript('https://apps.bdimg.com/libs/jquery/3.1.4/jquery.min.js');
    }

    if (!window.JSZip) {
      emitProgress({ stage: 'LOAD_JSZIP', message: '正在加载 JSZip...' });
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.1.5/jszip.min.js');
    }

    if (!window.saveAs) {
      emitProgress({ stage: 'LOAD_FILESAVER', message: '正在加载 FileSaver...' });
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/FileSaver.js/2.0.5/FileSaver.min.js');
    }

    // 标记“下载已触发”：FileSaver 会通过 window.saveAs 触发浏览器下载。
    // 这里 hook 一层，确保浮窗能在真正开始下载时更新状态。
    if (typeof window.saveAs === 'function' && !window.saveAs.__naotuExportHooked) {
      const originalSaveAs = window.saveAs;
      const wrappedSaveAs = function (...args) {
        emitProgress({ stage: 'DOWNLOAD', message: '已触发浏览器下载（下载完成请查看浏览器下载栏）' });
        return originalSaveAs.apply(this, args);
      };
      wrappedSaveAs.__naotuExportHooked = true;
      window.saveAs = wrappedSaveAs;
    }

    emitProgress({ stage: 'RUN', message: '依赖加载完成，开始执行导出脚本...' });
    const decodedSource = decodeBase64Utf8(source);
    const cleanedSource = decodedSource.replace(/\s*%\s*$/, '');

    // eslint-disable-next-line no-eval
    eval(cleanedSource);

    emitProgress({ stage: 'DONE', message: '已触发导出（若文件较多请耐心等待打包/下载）' });
  } catch (error) {
    console.error('[Baidu NaoTu Batch Export] failed:', error);
    emitProgress({ stage: 'ERROR', message: `批量导出失败：${String(error)}` });
    alert(`批量导出失败：${String(error)}`);
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'RUN_BATCH_EXPORT') {
    return;
  }

  Promise.resolve()
    .then(async () => {
      const requestedTabId = message.tabId;
      if (typeof requestedTabId === 'number') {
        return requestedTabId;
      }

      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!activeTab?.id) {
        throw new Error('未找到当前活动标签页');
      }
      return activeTab.id;
    })
    .then(async (tabId) => {
      const url = chrome.runtime.getURL(OFFICIAL_EXPORT_B64_RESOURCE_PATH);
      const response = await fetch(url);
      if (!response.ok) {
        throw new Error(`读取官方脚本失败：${response.status} ${response.statusText}`);
      }
      const base64 = await response.text();
      return chrome.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        func: injectedRun,
        args: [base64],
      });
    })
    .then(() => {
      sendResponse({ ok: true });
    })
    .catch((error) => {
      sendResponse({ ok: false, error: String(error) });
    });

  return true;
});
