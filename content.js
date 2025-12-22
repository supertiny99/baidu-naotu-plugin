const WIDGET_ID = 'baidu-naotu-export-widget';
const EVENT_NAME = 'BAIDU_NAOTU_EXPORT_PROGRESS';

const API_PATH = {
  getRootDir: '/bos/get_root_dir',
  ls: '/bos/ls',
};

function getCsrfToken() {
  const candidates = [
    document.querySelector('input[name="csrf_token"]'),
    document.getElementById('csrf_token'),
    document.getElementById('csrf-token'),
    document.querySelector('meta[name="csrf-token"]'),
  ];

  for (const node of candidates) {
    if (!node) {
      continue;
    }
    const value = node.getAttribute('content') || node.value;
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  return null;
}

async function postForm(url, data) {
  const body = new URLSearchParams();
  Object.entries(data).forEach(([k, v]) => {
    if (v === undefined || v === null) {
      return;
    }
    body.set(k, String(v));
  });

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
    },
    credentials: 'include',
    body,
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} ${response.statusText}`);
  }

  return response.json();
}

async function loadDirectoryTree(csrfToken) {
  const rootRes = await postForm(API_PATH.getRootDir, { csrf_token: csrfToken });
  if (rootRes?.errno !== 0 || !rootRes?.data?.file_guid) {
    throw new Error(rootRes?.msg || '获取根目录失败');
  }

  const rootGuid = rootRes.data.file_guid;
  const nodes = [];

  const walk = async (dirGuid, depth, parentPath) => {
    const res = await postForm(API_PATH.ls, { dirGuid, csrf_token: csrfToken });
    if (res?.errno !== 0 || !Array.isArray(res?.data)) {
      throw new Error(res?.msg || `列目录失败：${dirGuid}`);
    }

    for (const item of res.data) {
      const name = `${item.file_name || ''}${item.ext_name || ''}`;
      const path = parentPath ? `${parentPath}/${name}` : name;
      nodes.push({
        guid: item.file_guid,
        name,
        path,
        fileType: item.file_type,
        depth,
      });

      if (item.file_type === 'directory') {
        // 深度优先
        // eslint-disable-next-line no-await-in-loop
        await walk(item.file_guid, depth + 1, path);
      }
    }
  };

  await walk(rootGuid, 0, '');
  return { rootGuid, nodes };
}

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
      <div class="row">
        <button class="secondary" type="button" data-action="refresh">刷新目录</button>
      </div>
      <div class="row">
        <select class="select" data-role="format">
          <option value="km">KM（源文件）</option>
          <option value="md">Markdown（简化）</option>
          <option value="xmind">XMind（官方 export）</option>
          <option value="xmind_plus">XMind 增强（含备注/图片）</option>
        </select>
      </div>
      <div class="row">
        <button class="secondary" type="button" data-action="download-selected">下载选中</button>
      </div>
      <div class="file-list" data-role="list"></div>
      <div class="row" style="margin-top: 10px;">
        <button class="run" type="button">一键全量导出</button>
      </div>
      <div class="hint">建议在 https://naotu.baidu.com/home 登录后尽量不要刷新页面。</div>
      <div class="status"></div>
    </div>
  `;

  document.documentElement.appendChild(root);

  const closeButton = root.querySelector('.close');
  const runButton = root.querySelector('.run');
  const refreshButton = root.querySelector('[data-action="refresh"]');
  const downloadSelectedButton = root.querySelector('[data-action="download-selected"]');
  const formatSelect = root.querySelector('[data-role="format"]');
  const listEl = root.querySelector('[data-role="list"]');
  const statusEl = root.querySelector('.status');

  let tickerId = null;
  let startTimeMs = null;
  let lastStage = null;
  let lastMessage = '';

  /** @type {Array<{ guid: string, name: string, path: string, fileType: string, depth: number }>} */
  let currentNodes = [];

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
    refreshButton.disabled = isRunning;
    downloadSelectedButton.disabled = isRunning;
  };

  const setStatusOnly = (text) => {
    lastMessage = text;
    setStatus(text);
  };

  const getSelectedFileItems = () => {
    const inputs = listEl.querySelectorAll('input[type="checkbox"][data-kind="file"]');
    /** @type {Array<{ guid: string, path: string }>} */
    const items = [];

    inputs.forEach((input) => {
      if (!(input instanceof HTMLInputElement)) {
        return;
      }
      if (!input.checked) {
        return;
      }

      const guid = input.getAttribute('data-guid');
      const path = input.getAttribute('data-path');
      if (!guid || !path) {
        return;
      }
      items.push({ guid, path });
    });

    return items;
  };

  const renderList = (nodes) => {
    currentNodes = Array.isArray(nodes) ? nodes : [];
    listEl.innerHTML = '';
    if (!nodes.length) {
      listEl.textContent = '暂无文件';
      return;
    }

    for (let idx = 0; idx < nodes.length; idx += 1) {
      const node = nodes[idx];
      const itemEl = document.createElement('label');
      itemEl.className = 'file-item';
      itemEl.style.paddingLeft = `${Math.min(6 + node.depth * 12, 60)}px`;

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.setAttribute('data-guid', node.guid);
      checkbox.setAttribute('data-kind', node.fileType === 'directory' ? 'dir' : 'file');
      checkbox.setAttribute('data-index', String(idx));
      checkbox.setAttribute('data-path', node.path);
      checkbox.disabled = false;

      const nameEl = document.createElement('span');
      nameEl.className = 'name';
      nameEl.textContent = node.name || node.guid;

      const metaEl = document.createElement('span');
      metaEl.className = 'meta';
      metaEl.textContent = node.fileType === 'directory' ? 'dir' : 'file';

      itemEl.appendChild(checkbox);
      itemEl.appendChild(nameEl);
      itemEl.appendChild(metaEl);
      listEl.appendChild(itemEl);
    }
  };

  listEl.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) {
      return;
    }
    if (target.type !== 'checkbox') {
      return;
    }

    const kind = target.getAttribute('data-kind');
    if (kind !== 'dir') {
      return;
    }

    const indexStr = target.getAttribute('data-index');
    const index = Number(indexStr);
    if (!Number.isFinite(index) || index < 0 || index >= currentNodes.length) {
      return;
    }

    const dirDepth = currentNodes[index].depth;
    const shouldCheck = target.checked;

    // 选中/取消选中该目录下所有子“目录/文件”。
    for (let i = index + 1; i < currentNodes.length; i += 1) {
      const node = currentNodes[i];
      if (node.depth <= dirDepth) {
        break;
      }

      const input = listEl.querySelector(`input[type="checkbox"][data-index="${i}"]`);
      if (input instanceof HTMLInputElement) {
        input.checked = shouldCheck;
      }
    }
  });

  closeButton.addEventListener('click', () => {
    root.style.display = 'none';
  });

  refreshButton.addEventListener('click', async () => {
    const csrfToken = getCsrfToken();
    if (!csrfToken) {
      setStatusOnly('未找到 csrf_token：请确保已登录且停留在 /home 页面。');
      return;
    }

    setRunning(true);
    lastStage = 'REFRESH_LIST';
    setStatusOnly('正在加载目录树...');

    try {
      const { nodes } = await loadDirectoryTree(csrfToken);
      renderList(nodes);
      lastStage = 'LIST_READY';
      setStatusOnly(`目录加载完成，共 ${nodes.filter((n) => n.fileType === 'file').length} 个文件`);
    } catch (error) {
      setStatusOnly(`目录加载失败：${String(error)}`);
    } finally {
      setRunning(false);
    }
  });

  downloadSelectedButton.addEventListener('click', async () => {
    const csrfToken = getCsrfToken();
    if (!csrfToken) {
      setStatusOnly('未找到 csrf_token：请确保已登录且停留在 /home 页面。');
      return;
    }

    const selectedItems = getSelectedFileItems();
    if (!selectedItems.length) {
      setStatusOnly('请先勾选要下载的文件（文件夹不支持直接下载）。');
      return;
    }

    const format = formatSelect.value;
    setRunning(true);
    lastStage = 'RUN_SELECTED';
    lastMessage = `准备下载选中项：${selectedItems.length} 个（格式：${format}）`;
    setStatus(lastMessage);
    startTicker();

    try {
      const response = await chrome.runtime.sendMessage({
        type: 'RUN_SELECTED_EXPORT',
        payload: {
          fileItems: selectedItems,
          format,
          csrfToken,
        },
      });

      if (!response?.ok) {
        stopTicker();
        setStatusOnly(response?.error || '触发失败：未知错误');
        setRunning(false);
        return;
      }

      lastStage = 'TRIGGERED';
      lastMessage = '已触发选中导出，请稍候...';
      setStatus(lastMessage);
    } catch (error) {
      stopTicker();
      setStatusOnly(`触发失败：${String(error)}`);
      setRunning(false);
    }
  });

  runButton.addEventListener('click', async () => {
    const csrfToken = getCsrfToken();
    if (!csrfToken) {
      setStatusOnly('未找到 csrf_token：请确保已登录且停留在 /home 页面。');
      return;
    }

    const format = formatSelect.value;

    setRunning(true);
    lastStage = 'TRIGGER';
    lastMessage = `正在触发全量导出（格式：${format}）...`;
    setStatus(lastMessage);
    startTicker();

    try {
      const response = await chrome.runtime.sendMessage({
        type: 'RUN_BATCH_EXPORT',
        payload: {
          format,
          csrfToken,
        },
      });

      if (!response?.ok) {
        stopTicker();
        setRunning(false);
        setStatus(response?.error || '触发失败：未知错误');
        return;
      }

      lastStage = 'TRIGGERED';
      lastMessage = '已触发全量导出，请稍候...';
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
