const OFFICIAL_EXPORT_B64_RESOURCE_PATH = 'official_export.b64';

/**
 * 全量导出：递归目录树 + bos/open 获取内容 +（可选）home/export + JSZip 打包。
 * 支持格式：km / md / xmind
 * 目标：完全不依赖远端 CDN。
 */
async function injectedRunAllExport(options) {
  const progressEventName = 'BAIDU_NAOTU_EXPORT_PROGRESS';

  /**
   * 在页面侧尽量从 DOM 中获取 csrf_token（兼容未显式传入 token 的场景）
   * @returns {string | null}
   */
  function getCsrfTokenFromDom() {
    const input = document.querySelector('#csrf_token');
    if (input && typeof input.value === 'string' && input.value.trim()) {
      return input.value.trim();
    }

    const other = document.querySelector('input[name="csrf_token"]');
    if (other && typeof other.value === 'string' && other.value.trim()) {
      return other.value.trim();
    }

    return null;
  }

  /**
   * @param {{ stage: string, message: string }} detail
   */
  function emitProgress(detail) {
    try {
      window.dispatchEvent(new CustomEvent(progressEventName, { detail }));
    } catch {
      // ignore
    }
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

  /**
   * @param {Record<string, string>} data
   */
  function toFormBody(data) {
    const body = new URLSearchParams();
    Object.entries(data).forEach(([k, v]) => {
      if (v === undefined || v === null) {
        return;
      }
      body.set(k, String(v));
    });
    return body;
  }

  /**
   * @param {string} path
   * @param {Record<string, string>} data
   */
  async function postJson(path, data) {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
      credentials: 'include',
      body: toFormBody(data),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }
    return response.json();
  }

  function safePathSegment(name) {
    return String(name || 'naotu')
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function kmToMarkdown(kmObject) {
    const lines = [];

    /**
     * @param {any} node
     * @param {number} depth
     */
    const walk = (node, depth) => {
      if (!node) {
        return;
      }
      const text = node?.data?.text;
      if (typeof text === 'string') {
        const prefix = depth === 0 ? '# ' : `${'  '.repeat(depth - 1)}- `;
        lines.push(`${prefix}${text}`);
      }
      const children = Array.isArray(node.children) ? node.children : [];
      children.forEach((child) => walk(child, depth + 1));
    };

    walk(kmObject?.root, 0);
    return lines.join('\n');
  }

  /**
   * @param {string} path
   * @param {string} ext
   */
  function replaceExt(path, ext) {
    const base = String(path).replace(/\.[^./\\]+$/, '');
    return `${base}.${ext}`;
  }

  /**
   * @param {string} path
   * @param {Record<string, string>} data
   */
  async function postBlob(path, data) {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
      credentials: 'include',
      body: toFormBody(data),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }
    return response.blob();
  }

  try {
    const csrfToken = options?.csrfToken || getCsrfTokenFromDom();
    const jszipUrl = options?.jszipUrl;
    const fileSaverUrl = options?.fileSaverUrl;
    const format = options?.format;

    if (!csrfToken) {
      throw new Error('未找到 csrf_token（请确保已登录且停留在 /home 页面）');
    }
    if (!jszipUrl || !fileSaverUrl) {
      throw new Error('缺少本地依赖脚本 URL');
    }

    if (!['km', 'md', 'xmind'].includes(format)) {
      throw new Error(`不支持的格式：${String(format)}`);
    }

    emitProgress({ stage: 'START', message: `开始全量导出（格式：${format}）...` });

    if (!window.JSZip) {
      emitProgress({ stage: 'LOAD_JSZIP', message: '正在加载 JSZip（本地）...' });
      await loadScript(jszipUrl);
    }
    if (!window.saveAs) {
      emitProgress({ stage: 'LOAD_FILESAVER', message: '正在加载 FileSaver（本地）...' });
      await loadScript(fileSaverUrl);
    }

    const rootRes = await postJson('/bos/get_root_dir', { csrf_token: csrfToken });
    if (rootRes?.errno !== 0 || !rootRes?.data?.file_guid) {
      throw new Error(rootRes?.msg || '获取根目录失败');
    }
    const rootGuid = rootRes.data.file_guid;

    const files = [];

    /**
     * @param {string} dirGuid
     * @param {string} parentPath
     */
    const walk = async (dirGuid, parentPath) => {
      const lsRes = await postJson('/bos/ls', { dirGuid, csrf_token: csrfToken });
      if (lsRes?.errno !== 0 || !Array.isArray(lsRes?.data)) {
        throw new Error(lsRes?.msg || `列目录失败：${dirGuid}`);
      }

      for (const item of lsRes.data) {
        const name = safePathSegment(item.file_name);
        const ext = item.ext_name || '';
        const path = parentPath ? `${parentPath}/${name}${ext}` : `${name}${ext}`;

        if (item.file_type === 'directory') {
          const nextParent = parentPath ? `${parentPath}/${name}` : name;
          // eslint-disable-next-line no-await-in-loop
          await walk(item.file_guid, nextParent);
          continue;
        }

        files.push({ guid: item.file_guid, path });
      }
    };

    await walk(rootGuid, '');

    emitProgress({ stage: 'LIST_READY', message: `待导出文件数：${files.length}` });

    const zip = new window.JSZip();
    for (let index = 0; index < files.length; index += 1) {
      const f = files[index];
      emitProgress({ stage: 'OPEN', message: `正在读取 (${index + 1}/${files.length})：${f.path}` });

      // eslint-disable-next-line no-await-in-loop
      const openRes = await postJson('/bos/open', { fileGuid: f.guid, csrf_token: csrfToken });
      if (openRes?.errno !== 0 || !openRes?.data?.content) {
        throw new Error(openRes?.msg || `打开脑图失败：${f.guid}`);
      }

      const kmContentStr = String(openRes.data.content);

      if (format === 'km') {
        zip.file(replaceExt(f.path, 'km'), kmContentStr);
        continue;
      }

      let kmObject;
      try {
        kmObject = JSON.parse(kmContentStr);
      } catch {
        kmObject = null;
      }

      if (format === 'md') {
        const md = kmToMarkdown(kmObject);
        zip.file(replaceExt(f.path, 'md'), md || `# ${safePathSegment(openRes.data.file_name)}`);
        continue;
      }

      // xmind
      emitProgress({ stage: 'EXPORT_XMIND', message: `正在导出 XMind (${index + 1}/${files.length})：${f.path}` });
      const xmindData = kmObject?.root ? JSON.stringify(kmObject.root) : '{}';
      // eslint-disable-next-line no-await-in-loop
      const blob = await postBlob('/home/export', {
        filename: `${safePathSegment(openRes.data.file_name || openRes.data.file_guid)}.xmind`,
        type: 'xmind',
        data: xmindData,
        download: '1',
        csrf_token: csrfToken,
      });
      zip.file(replaceExt(f.path, 'xmind'), blob);
    }

    emitProgress({ stage: 'ZIP', message: '正在打包 zip...' });
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    window.saveAs(zipBlob, `naotu-all-${format}-${stamp}.zip`);
    emitProgress({ stage: 'DONE', message: '已触发下载（请查看浏览器下载栏）' });
  } catch (error) {
    console.error('[Baidu NaoTu All Export] failed:', error);
    try {
      window.dispatchEvent(
        new CustomEvent(progressEventName, { detail: { stage: 'ERROR', message: `全量导出失败：${String(error)}` } }),
      );
    } catch {
      // ignore
    }
    alert(`全量导出失败：${String(error)}`);
  }
}

/**
 * 选中导出：使用 api.md 中的接口
 * - bos/open 获取 km 内容（JSON 字符串）
 * - xmind: home/export
 * - km/md: 本地打包
 */
async function injectedRunSelected(payload) {
  const progressEventName = 'BAIDU_NAOTU_EXPORT_PROGRESS';

  /**
   * 在页面侧尽量从 DOM 中获取 csrf_token（兼容未显式传入 token 的场景）
   * @returns {string | null}
   */
  function getCsrfTokenFromDom() {
    const input = document.querySelector('#csrf_token');
    if (input && typeof input.value === 'string' && input.value.trim()) {
      return input.value.trim();
    }

    const other = document.querySelector('input[name="csrf_token"]');
    if (other && typeof other.value === 'string' && other.value.trim()) {
      return other.value.trim();
    }

    return null;
  }

  /**
   * @param {{ stage: string, message: string }} detail
   */
  function emitProgress(detail) {
    try {
      window.dispatchEvent(new CustomEvent(progressEventName, { detail }));
    } catch {
      // ignore
    }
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

  /**
   * @param {Record<string, string>} data
   */
  function toFormBody(data) {
    const body = new URLSearchParams();
    Object.entries(data).forEach(([k, v]) => {
      if (v === undefined || v === null) {
        return;
      }
      body.set(k, String(v));
    });
    return body;
  }

  /**
   * @param {string} path
   * @param {Record<string, string>} data
   */
  async function postJson(path, data) {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
      credentials: 'include',
      body: toFormBody(data),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }
    return response.json();
  }

  /**
   * @param {string} path
   * @param {Record<string, string>} data
   */
  async function postBlob(path, data) {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
      credentials: 'include',
      body: toFormBody(data),
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }
    return response.blob();
  }

  function safeFileName(name) {
    return String(name || 'naotu')
      .replace(/[\\/:*?"<>|]/g, '_')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function kmToMarkdown(kmObject) {
    const lines = [];

    /**
     * @param {any} node
     * @param {number} depth
     */
    const walk = (node, depth) => {
      if (!node) {
        return;
      }
      const text = node?.data?.text;
      if (typeof text === 'string') {
        const prefix = depth === 0 ? '# ' : `${'  '.repeat(depth - 1)}- `;
        lines.push(`${prefix}${text}`);
      }
      const children = Array.isArray(node.children) ? node.children : [];
      children.forEach((child) => walk(child, depth + 1));
    };

    walk(kmObject?.root, 0);
    return lines.join('\n');
  }

  try {
    const csrfToken = payload?.csrfToken || getCsrfTokenFromDom();
    const fileItems = Array.isArray(payload?.fileItems) ? payload.fileItems : [];
    const fileGuids = Array.isArray(payload?.fileGuids) ? payload.fileGuids : [];
    const format = payload?.format;
    const jszipUrl = payload?.jszipUrl;
    const fileSaverUrl = payload?.fileSaverUrl;

    if (!csrfToken) {
      throw new Error('缺少 csrfToken');
    }
    const normalizedItems = fileItems.length
      ? fileItems
          .map((it) => ({ guid: it?.guid, path: it?.path }))
          .filter((it) => typeof it.guid === 'string' && typeof it.path === 'string' && it.guid && it.path)
      : fileGuids
          .map((guid) => ({ guid, path: `${guid}.km` }))
          .filter((it) => typeof it.guid === 'string' && it.guid);

    if (!normalizedItems.length) {
      throw new Error('未选择任何文件');
    }
    if (!['km', 'md', 'xmind'].includes(format)) {
      throw new Error(`不支持的格式：${String(format)}`);
    }

    emitProgress({ stage: 'START_SELECTED', message: `开始导出选中项：${normalizedItems.length} 个（${format}）` });

    if (!jszipUrl || !fileSaverUrl) {
      throw new Error('缺少本地依赖脚本 URL');
    }

    if (!window.JSZip) {
      emitProgress({ stage: 'LOAD_JSZIP', message: '正在加载 JSZip...' });
      await loadScript(jszipUrl);
    }
    if (!window.saveAs) {
      emitProgress({ stage: 'LOAD_FILESAVER', message: '正在加载 FileSaver...' });
      await loadScript(fileSaverUrl);
    }

    const zip = new window.JSZip();

    for (let index = 0; index < normalizedItems.length; index += 1) {
      const item = normalizedItems[index];
      const fileGuid = item.guid;
      emitProgress({
        stage: 'OPEN',
        message: `正在读取文件内容 (${index + 1}/${normalizedItems.length})...`,
      });

      // eslint-disable-next-line no-await-in-loop
      const openRes = await postJson('/bos/open', { fileGuid, csrf_token: csrfToken });
      if (openRes?.errno !== 0 || !openRes?.data?.content) {
        throw new Error(openRes?.msg || `打开脑图失败：${fileGuid}`);
      }

      const fileNameBase = safeFileName(openRes.data.file_name || openRes.data.file_guid);
      const kmContentStr = String(openRes.data.content);

      const basePath = String(item.path);
      const withoutExt = basePath.replace(/\.[^./\\]+$/, '');
      const outputPath = (ext) => `${withoutExt}.${ext}`;

      if (format === 'km') {
        zip.file(outputPath('km'), kmContentStr);
        continue;
      }

      let kmObject;
      try {
        kmObject = JSON.parse(kmContentStr);
      } catch {
        kmObject = null;
      }

      if (format === 'md') {
        const md = kmToMarkdown(kmObject);
        zip.file(outputPath('md'), md || `# ${fileNameBase}`);
        continue;
      }

      // xmind
      emitProgress({ stage: 'EXPORT_XMIND', message: `正在导出 XMind (${index + 1}/${normalizedItems.length})...` });
      const xmindData = kmObject?.root ? JSON.stringify(kmObject.root) : '{}';
      // eslint-disable-next-line no-await-in-loop
      const blob = await postBlob('/home/export', {
        filename: `${fileNameBase}.xmind`,
        type: 'xmind',
        data: xmindData,
        download: '1',
        csrf_token: csrfToken,
      });
      zip.file(outputPath('xmind'), blob);
    }

    emitProgress({ stage: 'ZIP', message: '正在打包 zip...' });
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    window.saveAs(zipBlob, `naotu-selected-${format}-${stamp}.zip`);
    emitProgress({ stage: 'DONE', message: '已触发下载（请查看浏览器下载栏）' });
  } catch (error) {
    console.error('[Baidu NaoTu Selected Export] failed:', error);
    emitProgress({ stage: 'ERROR', message: `选中导出失败：${String(error)}` });
    alert(`选中导出失败：${String(error)}`);
  }
}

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
  if (message?.type !== 'RUN_BATCH_EXPORT' && message?.type !== 'RUN_SELECTED_EXPORT') {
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
      const jszipUrl = chrome.runtime.getURL('vendor/jszip.min.js');
      const fileSaverUrl = chrome.runtime.getURL('vendor/FileSaver.min.js');

      if (message?.type === 'RUN_SELECTED_EXPORT') {
        const payload = {
          ...(message?.payload || {}),
          jszipUrl,
          fileSaverUrl,
        };

        return chrome.scripting.executeScript({
          target: { tabId },
          world: 'MAIN',
          func: injectedRunSelected,
          args: [payload],
        });
      }

      // 全量导出走 bos 接口 + 本地 vendor 依赖（不依赖 CDN）。
      const options = {
        ...(message?.payload || {}),
        jszipUrl,
        fileSaverUrl,
      };

      return chrome.scripting.executeScript({
        target: { tabId },
        world: 'MAIN',
        func: injectedRunAllExport,
        args: [options],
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
