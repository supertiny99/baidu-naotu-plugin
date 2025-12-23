const OFFICIAL_EXPORT_B64_RESOURCE_PATH = 'official_export.b64';

const DEFAULT_THUMBNAIL_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP8/5+hHgAHggJ/Pj7KxQAAAABJRU5ErkJggg==';

function base64ToUint8Array(base64) {
  const cleaned = base64.replace(/\s+/g, '');
  const binary = typeof atob === 'function' ? atob(cleaned) : Buffer.from(cleaned, 'base64').toString('binary');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

const DEFAULT_THUMBNAIL_BYTES = base64ToUint8Array(DEFAULT_THUMBNAIL_BASE64);

function generateUuid() {
  if (typeof crypto?.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function arrayBufferToHex(buffer) {
  const bytes = new Uint8Array(buffer);
  const hex = [];
  for (let i = 0; i < bytes.length; i += 1) {
    hex.push(bytes[i].toString(16).padStart(2, '0'));
  }
  return hex.join('');
}

async function sha256Hex(buffer) {
  const subtle = typeof crypto?.subtle?.digest === 'function' ? crypto.subtle : null;
  if (!subtle) {
    return null;
  }
  const digest = await subtle.digest('SHA-256', buffer);
  return arrayBufferToHex(digest);
}

/**
 * 解析 KM 数据的根节点，兼容既有 root 结构与仅 data 的结构
 * @param {any} kmObject
 * @returns {any | null}
 */
function resolveKmRoot(kmObject) {
  if (!kmObject || typeof kmObject !== 'object') {
    return null;
  }
  if (kmObject.root && typeof kmObject.root === 'object') {
    return kmObject.root;
  }
  if (kmObject.data && typeof kmObject.data === 'object') {
    const { children: embeddedChildren, ...restData } = kmObject.data;
    const normalizedChildren = Array.isArray(kmObject.children)
      ? kmObject.children
      : Array.isArray(embeddedChildren)
        ? embeddedChildren
        : [];
    return {
      data: restData,
      children: normalizedChildren,
    };
  }
  return null;
}

/**
 * 构建包含备注和图片的 XMind 压缩包（官方存储结构）
 * @param {any} kmObject
 * @param {{ title?: string }} [options]
 * @returns {Promise<ArrayBuffer>}
 */
async function buildEnhancedXmindZip(kmObject, options = {}) {
  const kmRoot = resolveKmRoot(kmObject);
  if (!kmRoot) {
    throw new Error('KM 数据缺失有效根节点，无法导出 XMind');
  }
  if (!window.JSZip) {
    throw new Error('JSZip 未加载，无法生成 XMind 文件');
  }

  const localBase64ToUint8Array =
    typeof base64ToUint8Array === 'function'
      ? base64ToUint8Array
      : (base64) => {
          const cleaned = String(base64).replace(/\s+/g, '');
          const binary =
            typeof atob === 'function' ? atob(cleaned) : Buffer.from(cleaned, 'base64').toString('binary');
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i += 1) {
            bytes[i] = binary.charCodeAt(i);
          }
          return bytes;
        };

  const localGenerateUuid =
    typeof generateUuid === 'function'
      ? generateUuid
      : () =>
          'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
            const r = (Math.random() * 16) | 0;
            const v = c === 'x' ? r : (r & 0x3) | 0x8;
            return v.toString(16);
          });

  const localArrayBufferToHex =
    typeof arrayBufferToHex === 'function'
      ? arrayBufferToHex
      : (buffer) => {
          const bytes = new Uint8Array(buffer);
          const hex = [];
          for (let i = 0; i < bytes.length; i += 1) {
            hex.push(bytes[i].toString(16).padStart(2, '0'));
          }
          return hex.join('');
        };

  const localSha256Hex =
    typeof sha256Hex === 'function'
      ? sha256Hex
      : async (buffer) => {
          const subtle = typeof crypto?.subtle?.digest === 'function' ? crypto.subtle : null;
          if (!subtle) {
            return null;
          }
          const digest = await subtle.digest('SHA-256', buffer);
          return localArrayBufferToHex(digest);
        };

  const localThumbnailBytes =
    typeof DEFAULT_THUMBNAIL_BYTES !== 'undefined' && DEFAULT_THUMBNAIL_BYTES instanceof Uint8Array
      ? DEFAULT_THUMBNAIL_BYTES
      : localBase64ToUint8Array(
          typeof DEFAULT_THUMBNAIL_BASE64 === 'string'
            ? DEFAULT_THUMBNAIL_BASE64
            : 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP8/5+hHgAHggJ/Pj7KxQAAAABJRU5ErkJggg==',
        );

  const escapeXml = (value) =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

  const toCdata = (value) =>
    value === undefined || value === null || value === ''
      ? ''
      : String(value).replace(/]]>/g, ']]]]><![CDATA[>');

  const guessExtension = (url) => {
    let pathname = '';
    try {
      const parsed = new URL(url, window.location.href);
      pathname = parsed.pathname || '';
    } catch {
      pathname = url || '';
    }
    const name = pathname.split('/').pop() || '';
    const match = name.match(/\.([a-zA-Z0-9]{2,5})(?:$|\?)/);
    return match ? match[1].toLowerCase() : 'png';
  };

  const guessMimeType = (ext) => {
    const map = {
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      gif: 'image/gif',
      bmp: 'image/bmp',
      svg: 'image/svg+xml',
      webp: 'image/webp',
    };
    return map[ext] || 'application/octet-stream';
  };

  let topicCounter = 1;
  const attachments = [];

  const prepareNode = (node) => {
    if (!node || typeof node !== 'object') {
      return null;
    }
    const data = node.data || {};
    const text = typeof data.text === 'string' && data.text.trim() ? data.text.trim() : '';
    const prepared = {
      id: `topic-${topicCounter}`,
      title: text || `未命名节点-${topicCounter}`,
      note: typeof data.note === 'string' ? data.note : '',
      image: null,
      children: [],
    };
    topicCounter += 1;

    if (typeof data.image === 'string' && data.image.trim()) {
      const extension = guessExtension(data.image);
      attachments.push({
        url: data.image.trim(),
        extension,
        mime: guessMimeType(extension),
        width: Number.isFinite(data?.imageSize?.width) ? Math.round(Number(data.imageSize.width)) : undefined,
        height: Number.isFinite(data?.imageSize?.height) ? Math.round(Number(data.imageSize.height)) : undefined,
        node: prepared,
      });
    }

    const children = Array.isArray(node.children) ? node.children : [];
    prepared.children = children.map((child) => prepareNode(child)).filter(Boolean);
    return prepared;
  };

  const preparedRoot = prepareNode(kmRoot);
  if (!preparedRoot) {
    throw new Error('脑图节点为空，无法导出 XMind');
  }

  const xmindZip = new window.JSZip();
  const resourcesFolder = xmindZip.folder('resources');
  const manifestJsonEntries = {
    'content.json': {},
    'metadata.json': {},
    'manifest.json': {},
    'content.xml': {},
    'meta.xml': {},
    'META-INF/manifest.xml': {},
    'Thumbnails/thumbnail.png': {},
  };

  if (attachments.length && !resourcesFolder) {
    throw new Error('资源目录创建失败');
  }

  for (const attachment of attachments) {
    if (!resourcesFolder) {
      break;
    }
    try {
      const response = await fetch(attachment.url);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const buffer = await response.arrayBuffer();
      let hash = null;
      try {
        hash = await localSha256Hex(buffer);
      } catch {
        hash = null;
      }
      const baseName = hash || `res-${localGenerateUuid().replace(/-/g, '')}`;
      const fileName = `${baseName}.${attachment.extension}`;
      resourcesFolder.file(fileName, buffer);
      manifestJsonEntries[`resources/${fileName}`] = {};
      attachment.node.image = {
        path: `resources/${fileName}`,
        width: attachment.width,
        height: attachment.height,
      };
    } catch (error) {
      attachment.node.image = null;
      const fallback = `图片下载失败：${attachment.url}`;
      attachment.node.note = attachment.node.note ? `${attachment.node.note}\n\n${fallback}` : fallback;
    }
  }

  const renderTopic = (node) => {
    if (!node) {
      return '';
    }
    let xml = `<topic id="${node.id}">`;
    xml += `<title>${escapeXml(node.title)}</title>`;
    if (node.note) {
      xml += `<notes><plain><![CDATA[${toCdata(node.note)}]]></plain></notes>`;
    }
    if (node.image?.path) {
      const attrs = [];
      if (Number.isFinite(node.image.width) && node.image.width > 0) {
        attrs.push(`width="${Math.round(node.image.width)}"`);
      }
      if (Number.isFinite(node.image.height) && node.image.height > 0) {
        attrs.push(`height="${Math.round(node.image.height)}"`);
      }
      const attrStr = attrs.length ? ` ${attrs.join(' ')}` : '';
      xml += `<image xlink:href="xap:${node.image.path}"${attrStr}/>`;
    }
    if (node.children.length) {
      xml += '<children><topics type="attached">';
      node.children.forEach((child) => {
        xml += renderTopic(child);
      });
      xml += '</topics></children>';
    }
    xml += '</topic>';
    return xml;
  };

  const buildJsonTopic = (node) => {
    if (!node) {
      return null;
    }
    const json = {
      id: node.id,
      class: 'topic',
      title: node.title,
    };
    if (node.note) {
      json.notes = { plain: { content: node.note } };
    }
    if (node.image?.path) {
      json.image = {
        src: `xap:${node.image.path}`,
      };
      if (Number.isFinite(node.image.width)) {
        json.image.width = node.image.width;
      }
      if (Number.isFinite(node.image.height)) {
        json.image.height = node.image.height;
      }
    }
    if (node.children.length) {
      json.children = {
        attached: node.children.map((child) => buildJsonTopic(child)).filter(Boolean),
      };
    }
    return json;
  };

  const sheetTitle = options?.title ? String(options.title).trim() : '';
  const safeSheetTitle = sheetTitle || preparedRoot.title || 'Mindmap';
  const sheetId = localGenerateUuid();
  const revisionId = localGenerateUuid();

  const contentJsonPayload = [
    {
      id: sheetId,
      revisionId,
      class: 'sheet',
      rootTopic: buildJsonTopic(preparedRoot),
      title: safeSheetTitle,
      theme: {},
    },
  ];

  const metadataJsonPayload = {
    dataStructureVersion: '2',
    creator: {
      name: 'Baidu NaoTu Exporter',
      version: '1.0.0',
    },
    layoutEngineVersion: '4',
  };

  const manifestJsonPayload = {
    'file-entries': manifestJsonEntries,
  };

  const contentXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<xmap-content xmlns="urn:xmind:xmap:xmlns:content:2.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:xap="http://www.xmind.net/xmap/1.0/attachments" version="2.0">
  <sheet id="sheet-1">
    <title>${escapeXml(safeSheetTitle)}</title>
    ${renderTopic(preparedRoot)}
  </sheet>
</xmap-content>`;

  const metaXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<meta xmlns="urn:xmind:xmap:xmlns:meta:2.0">
  <Creator>
    <name>Baidu NaoTu Exporter</name>
    <version>1.0</version>
  </Creator>
</meta>`;

  const manifestEntries = [
    '<file-entry full-path="content.xml" media-type="text/xml"/>',
    '<file-entry full-path="meta.xml" media-type="text/xml"/>',
    '<file-entry full-path="META-INF/manifest.xml" media-type="text/xml"/>',
  ];
  Object.keys(manifestJsonEntries)
    .filter((entry) => entry.startsWith('resources/'))
    .forEach((entry) => {
      manifestEntries.push(`<file-entry full-path="${entry}" media-type="application/octet-stream"/>`);
    });
  manifestEntries.push('<file-entry full-path="Thumbnails/thumbnail.png" media-type="image/png"/>');

  const manifestXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<manifest xmlns="urn:xmind:xmap:xmlns:manifest:1.0">
  ${manifestEntries.join('\n  ')}
</manifest>`;

  xmindZip.file('content.xml', contentXml);
  xmindZip.file('meta.xml', metaXml);
  xmindZip.file('content.json', `${JSON.stringify(contentJsonPayload)}`);
  xmindZip.file('metadata.json', JSON.stringify(metadataJsonPayload));
  xmindZip.file('manifest.json', JSON.stringify(manifestJsonPayload));
  const manifestFolder = xmindZip.folder('META-INF');
  manifestFolder.file('manifest.xml', manifestXml);
  const thumbnailsFolder = xmindZip.folder('Thumbnails');
  thumbnailsFolder.file('thumbnail.png', localThumbnailBytes);

  return xmindZip.generateAsync({ type: 'arraybuffer' });
}

/**
 * 全量导出：递归目录树 + bos/open 获取内容 +（可选）home/export + JSZip 打包。
 * 支持格式：km / md / xmind / xmind_plus / pdf
 * 目标：完全不依赖远端 CDN。
 */
async function injectedRunAllExport(options, enhancedBuilderSource) {
  const progressEventName = 'BAIDU_NAOTU_EXPORT_PROGRESS';
  const enhancedBuilder =
    typeof enhancedBuilderSource === 'string' ? eval(`(${enhancedBuilderSource})`) : null;

  /**
   * 在页面侧尽量从 DOM 中获取 csrf_token（兼容未显式传入 token 的场景）
   * @returns {string | null}
   */
  function getCsrfTokenFromDom() {
    const input = document.querySelector('#csrf_token');
    if (input && typeof input.value === 'string' && input.value.trim()) {
      return input.value.trim();
    }

  /**
   * 构建包含备注和图片的 XMind 压缩包
   * @param {any} kmObject
   * @param {{ title?: string }} [options]
   * @returns {Promise<ArrayBuffer>}
   */
  async function buildEnhancedXmindZip(kmObject, options = {}) {
    if (!kmObject || typeof kmObject !== 'object' || !kmObject.root) {
      throw new Error('KM 数据缺失 root 节点，无法导出 XMind');
    }
    if (!window.JSZip) {
      throw new Error('JSZip 未加载，无法生成 XMind 文件');
    }

    const escapeXml = (value) =>
      String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');

    const toCdata = (value) => {
      if (value === undefined || value === null || value === '') {
        return '';
      }
      return String(value).replace(/]]>/g, ']]]]><![CDATA[>');
    };

    const guessExtension = (url) => {
      let pathname = '';
      try {
        const parsed = new URL(url, window.location.href);
        pathname = parsed.pathname || '';
      } catch {
        pathname = url || '';
      }
      const name = pathname.split('/').pop() || '';
      const match = name.match(/\.([a-zA-Z0-9]{2,5})(?:$|\?)/);
      return match ? match[1].toLowerCase() : 'png';
    };

    const guessMimeType = (ext) => {
      const map = {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        gif: 'image/gif',
        bmp: 'image/bmp',
        svg: 'image/svg+xml',
        webp: 'image/webp',
      };
      return map[ext] || 'application/octet-stream';
    };

    let topicCounter = 1;
    let attachmentCounter = 1;
    const attachments = [];

    const prepareNode = (node) => {
      if (!node || typeof node !== 'object') {
        return null;
      }
      const data = node.data || {};
      const text = typeof data.text === 'string' && data.text.trim() ? data.text.trim() : '';
      const prepared = {
        id: `topic-${topicCounter}`,
        title: text || `未命名节点-${topicCounter}`,
        note: typeof data.note === 'string' ? data.note : '',
        image: null,
        children: [],
      };
      topicCounter += 1;

      if (typeof data.image === 'string' && data.image.trim()) {
        const extension = guessExtension(data.image);
        const fileName = `image-${attachmentCounter}.${extension}`;
        attachmentCounter += 1;
        prepared.image = {
          path: `attachments/${fileName}`,
          width: Number.isFinite(data?.imageSize?.width) ? Math.round(Number(data.imageSize.width)) : undefined,
          height: Number.isFinite(data?.imageSize?.height) ? Math.round(Number(data.imageSize.height)) : undefined,
        };
        attachments.push({
          name: fileName,
          url: data.image.trim(),
          mime: guessMimeType(extension),
          node: prepared,
          downloaded: false,
        });
      }

      const children = Array.isArray(node.children) ? node.children : [];
      prepared.children = children.map((child) => prepareNode(child)).filter(Boolean);
      return prepared;
    };

    const preparedRoot = prepareNode(kmObject.root);
    if (!preparedRoot) {
      throw new Error('脑图节点为空，无法导出 XMind');
    }

    const xmindZip = new window.JSZip();
    const attachmentsFolder = attachments.length ? xmindZip.folder('attachments') : null;

    for (const attachment of attachments) {
      if (!attachmentsFolder) {
        break;
      }
      try {
        const response = await fetch(attachment.url);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const buffer = await response.arrayBuffer();
        attachmentsFolder.file(attachment.name, buffer);
        attachment.downloaded = true;
      } catch (error) {
        attachment.node.image = null;
        const fallback = `图片下载失败：${attachment.url}`;
        attachment.node.note = attachment.node.note ? `${attachment.node.note}\n\n${fallback}` : fallback;
      }
    }

    const renderTopic = (node) => {
      if (!node) {
        return '';
      }
      let xml = `<topic id="${node.id}">`;
      xml += `<title>${escapeXml(node.title)}</title>`;
      if (node.note) {
        xml += `<notes><plain><![CDATA[${toCdata(node.note)}]]></plain></notes>`;
      }
      if (node.image) {
        const attrs = [];
        if (Number.isFinite(node.image.width) && node.image.width > 0) {
          attrs.push(`width="${Math.round(node.image.width)}"`);
        }
        if (Number.isFinite(node.image.height) && node.image.height > 0) {
          attrs.push(`height="${Math.round(node.image.height)}"`);
        }
        const attrStr = attrs.length ? ` ${attrs.join(' ')}` : '';
        xml += `<image xlink:href="xap:${node.image.path}"${attrStr}/>`;
      }
      if (node.children.length) {
        xml += '<children><topics type="attached">';
        node.children.forEach((child) => {
          xml += renderTopic(child);
        });
        xml += '</topics></children>';
      }
      xml += '</topic>';
      return xml;
    };

    const sheetTitle = options?.title ? String(options.title).trim() : '';
    const safeSheetTitle = sheetTitle || preparedRoot.title || 'Mindmap';

    const contentXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<xmap-content xmlns="urn:xmind:xmap:xmlns:content:2.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:xap="http://www.xmind.net/xmap/1.0/attachments" version="2.0">
  <sheet id="sheet-1">
    <title>${escapeXml(safeSheetTitle)}</title>
    ${renderTopic(preparedRoot)}
  </sheet>
</xmap-content>`;

    const metaXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<meta xmlns="urn:xmind:xmap:xmlns:meta:2.0">
  <Creator>
    <name>Baidu NaoTu Exporter</name>
    <version>1.0</version>
  </Creator>
</meta>`;

    const manifestEntries = [
      '<file-entry full-path="content.xml" media-type="text/xml"/>',
      '<file-entry full-path="meta.xml" media-type="text/xml"/>',
      '<file-entry full-path="manifest.xml" media-type="text/xml"/>',
    ];
    attachments.forEach((attachment) => {
      if (attachment.downloaded) {
        manifestEntries.push(
          `<file-entry full-path="attachments/${attachment.name}" media-type="${attachment.mime}"/>`,
        );
      }
    });

    const manifestXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<manifest xmlns="urn:xmind:xmap:xmlns:manifest:1.0">
  ${manifestEntries.join('\n  ')}
</manifest>`;

    xmindZip.file('content.xml', contentXml);
    xmindZip.file('meta.xml', metaXml);
    xmindZip.file('manifest.xml', manifestXml);

    return xmindZip.generateAsync({ type: 'arraybuffer' });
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
   * 构建包含备注和图片的 XMind 压缩包
   * @param {any} kmObject
   * @param {{ title?: string }} [options]
   * @returns {Promise<ArrayBuffer>}
   */
  async function buildEnhancedXmindZip(kmObject, options = {}) {
    if (!kmObject || typeof kmObject !== 'object' || !kmObject.root) {
      throw new Error('KM 数据缺失 root 节点，无法导出 XMind');
    }
    if (!window.JSZip) {
      throw new Error('JSZip 未加载，无法生成 XMind 文件');
    }

    const escapeXml = (value) =>
      String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');

    const toCdata = (value) =>
      value === undefined || value === null || value === ''
        ? ''
        : String(value).replace(/]]>/g, ']]]]><![CDATA[>');

    const guessExtension = (url) => {
      let pathname = '';
      try {
        const parsed = new URL(url, window.location.href);
        pathname = parsed.pathname || '';
      } catch {
        pathname = url || '';
      }
      const name = pathname.split('/').pop() || '';
      const match = name.match(/\.([a-zA-Z0-9]{2,5})(?:$|\?)/);
      return match ? match[1].toLowerCase() : 'png';
    };

    const guessMimeType = (ext) => {
      const map = {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        gif: 'image/gif',
        bmp: 'image/bmp',
        svg: 'image/svg+xml',
        webp: 'image/webp',
      };
      return map[ext] || 'application/octet-stream';
    };

    let topicCounter = 1;
    let attachmentCounter = 1;
    const attachments = [];

    const prepareNode = (node) => {
      if (!node || typeof node !== 'object') {
        return null;
      }
      const data = node.data || {};
      const text = typeof data.text === 'string' && data.text.trim() ? data.text.trim() : '';
      const prepared = {
        id: `topic-${topicCounter}`,
        title: text || `未命名节点-${topicCounter}`,
        note: typeof data.note === 'string' ? data.note : '',
        image: null,
        children: [],
      };
      topicCounter += 1;

      if (typeof data.image === 'string' && data.image.trim()) {
        const extension = guessExtension(data.image);
        const fileName = `image-${attachmentCounter}.${extension}`;
        attachmentCounter += 1;
        prepared.image = {
          path: `attachments/${fileName}`,
          width: Number.isFinite(data?.imageSize?.width) ? Math.round(Number(data.imageSize.width)) : undefined,
          height: Number.isFinite(data?.imageSize?.height) ? Math.round(Number(data.imageSize.height)) : undefined,
        };
        attachments.push({
          name: fileName,
          url: data.image.trim(),
          mime: guessMimeType(extension),
          node: prepared,
          downloaded: false,
        });
      }

      const children = Array.isArray(node.children) ? node.children : [];
      prepared.children = children.map((child) => prepareNode(child)).filter(Boolean);
      return prepared;
    };

    const preparedRoot = prepareNode(kmObject.root);
    if (!preparedRoot) {
      throw new Error('脑图节点为空，无法导出 XMind');
    }

    const xmindZip = new window.JSZip();
    const attachmentsFolder = attachments.length ? xmindZip.folder('attachments') : null;

    for (const attachment of attachments) {
      if (!attachmentsFolder) {
        break;
      }
      try {
        const response = await fetch(attachment.url);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const buffer = await response.arrayBuffer();
        attachmentsFolder.file(attachment.name, buffer);
        attachment.downloaded = true;
      } catch (error) {
        attachment.node.image = null;
        const fallback = `图片下载失败：${attachment.url}`;
        attachment.node.note = attachment.node.note ? `${attachment.node.note}\n\n${fallback}` : fallback;
      }
    }

    const renderTopic = (node) => {
      if (!node) {
        return '';
      }
      let xml = `<topic id="${node.id}">`;
      xml += `<title>${escapeXml(node.title)}</title>`;
      if (node.note) {
        xml += `<notes><plain><![CDATA[${toCdata(node.note)}]]></plain></notes>`;
      }
      if (node.image) {
        const attrs = [];
        if (Number.isFinite(node.image.width) && node.image.width > 0) {
          attrs.push(`width="${Math.round(node.image.width)}"`);
        }
        if (Number.isFinite(node.image.height) && node.image.height > 0) {
          attrs.push(`height="${Math.round(node.image.height)}"`);
        }
        const attrStr = attrs.length ? ` ${attrs.join(' ')}` : '';
        xml += `<image xlink:href="xap:${node.image.path}"${attrStr}/>`;
      }
      if (node.children.length) {
        xml += '<children><topics type="attached">';
        node.children.forEach((child) => {
          xml += renderTopic(child);
        });
        xml += '</topics></children>';
      }
      xml += '</topic>';
      return xml;
    };

    const sheetTitle = options?.title ? String(options.title).trim() : '';
    const safeSheetTitle = sheetTitle || preparedRoot.title || 'Mindmap';

    const contentXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<xmap-content xmlns="urn:xmind:xmap:xmlns:content:2.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:xap="http://www.xmind.net/xmap/1.0/attachments" version="2.0">
  <sheet id="sheet-1">
    <title>${escapeXml(safeSheetTitle)}</title>
    ${renderTopic(preparedRoot)}
  </sheet>
</xmap-content>`;

    const metaXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<meta xmlns="urn:xmind:xmap:xmlns:meta:2.0">
  <Creator>
    <name>Baidu NaoTu Exporter</name>
    <version>1.0</version>
  </Creator>
</meta>`;

    const manifestEntries = [
      '<file-entry full-path="content.xml" media-type="text/xml"/>',
      '<file-entry full-path="meta.xml" media-type="text/xml"/>',
      '<file-entry full-path="manifest.xml" media-type="text/xml"/>',
    ];
    attachments.forEach((attachment) => {
      if (attachment.downloaded) {
        manifestEntries.push(
          `<file-entry full-path="attachments/${attachment.name}" media-type="${attachment.mime}"/>`,
        );
      }
    });

    const manifestXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<manifest xmlns="urn:xmind:xmap:xmlns:manifest:1.0">
  ${manifestEntries.join('\n  ')}
</manifest>`;

    xmindZip.file('content.xml', contentXml);
    xmindZip.file('meta.xml', metaXml);
    xmindZip.file('manifest.xml', manifestXml);

    return xmindZip.generateAsync({ type: 'arraybuffer' });
  }

  /**
   * 构建包含备注和图片的 XMind 压缩包
   * @param {any} kmObject
   * @param {{ title?: string }} [options]
   * @returns {Promise<ArrayBuffer>}
   */
  async function buildEnhancedXmindZip(kmObject, options = {}) {
    if (!kmObject || typeof kmObject !== 'object' || !kmObject.root) {
      throw new Error('KM 数据缺失 root 节点，无法导出 XMind');
    }
    if (!window.JSZip) {
      throw new Error('JSZip 未加载，无法生成 XMind 文件');
    }

    const escapeXml = (value) =>
      String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');

    const toCdata = (value) =>
      value === undefined || value === null || value === ''
        ? ''
        : String(value).replace(/]]>/g, ']]]]><![CDATA[>');

    const guessExtension = (url) => {
      let pathname = '';
      try {
        const parsed = new URL(url, window.location.href);
        pathname = parsed.pathname || '';
      } catch {
        pathname = url || '';
      }
      const name = pathname.split('/').pop() || '';
      const match = name.match(/\.([a-zA-Z0-9]{2,5})(?:$|\?)/);
      return match ? match[1].toLowerCase() : 'png';
    };

    const guessMimeType = (ext) => {
      const map = {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        gif: 'image/gif',
        bmp: 'image/bmp',
        svg: 'image/svg+xml',
        webp: 'image/webp',
      };
      return map[ext] || 'application/octet-stream';
    };

    let topicCounter = 1;
    let attachmentCounter = 1;
    const attachments = [];

    const prepareNode = (node) => {
      if (!node || typeof node !== 'object') {
        return null;
      }
      const data = node.data || {};
      const text = typeof data.text === 'string' && data.text.trim() ? data.text.trim() : '';
      const prepared = {
        id: `topic-${topicCounter}`,
        title: text || `未命名节点-${topicCounter}`,
        note: typeof data.note === 'string' ? data.note : '',
        image: null,
        children: [],
      };
      topicCounter += 1;

      if (typeof data.image === 'string' && data.image.trim()) {
        const extension = guessExtension(data.image);
        const fileName = `image-${attachmentCounter}.${extension}`;
        attachmentCounter += 1;
        prepared.image = {
          path: `attachments/${fileName}`,
          width: Number.isFinite(data?.imageSize?.width) ? Math.round(Number(data.imageSize.width)) : undefined,
          height: Number.isFinite(data?.imageSize?.height) ? Math.round(Number(data.imageSize.height)) : undefined,
        };
        attachments.push({
          name: fileName,
          url: data.image.trim(),
          mime: guessMimeType(extension),
          node: prepared,
          downloaded: false,
        });
      }

      const children = Array.isArray(node.children) ? node.children : [];
      prepared.children = children.map((child) => prepareNode(child)).filter(Boolean);
      return prepared;
    };

    const preparedRoot = prepareNode(kmObject.root);
    if (!preparedRoot) {
      throw new Error('脑图节点为空，无法导出 XMind');
    }

    const xmindZip = new window.JSZip();
    const attachmentsFolder = attachments.length ? xmindZip.folder('attachments') : null;

    for (const attachment of attachments) {
      if (!attachmentsFolder) {
        break;
      }
      try {
        const response = await fetch(attachment.url);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const buffer = await response.arrayBuffer();
        attachmentsFolder.file(attachment.name, buffer);
        attachment.downloaded = true;
      } catch (error) {
        attachment.node.image = null;
        const fallback = `图片下载失败：${attachment.url}`;
        attachment.node.note = attachment.node.note ? `${attachment.node.note}\n\n${fallback}` : fallback;
      }
    }

    const renderTopic = (node) => {
      if (!node) {
        return '';
      }
      let xml = `<topic id="${node.id}">`;
      xml += `<title>${escapeXml(node.title)}</title>`;
      if (node.note) {
        xml += `<notes><plain><![CDATA[${toCdata(node.note)}]]></plain></notes>`;
      }
      if (node.image) {
        const attrs = [];
        if (Number.isFinite(node.image.width) && node.image.width > 0) {
          attrs.push(`width="${Math.round(node.image.width)}"`);
        }
        if (Number.isFinite(node.image.height) && node.image.height > 0) {
          attrs.push(`height="${Math.round(node.image.height)}"`);
        }
        const attrStr = attrs.length ? ` ${attrs.join(' ')}` : '';
        xml += `<image xlink:href="xap:${node.image.path}"${attrStr}/>`;
      }
      if (node.children.length) {
        xml += '<children><topics type="attached">';
        node.children.forEach((child) => {
          xml += renderTopic(child);
        });
        xml += '</topics></children>';
      }
      xml += '</topic>';
      return xml;
    };

    const sheetTitle = options?.title ? String(options.title).trim() : '';
    const safeSheetTitle = sheetTitle || preparedRoot.title || 'Mindmap';

    const contentXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<xmap-content xmlns="urn:xmind:xmap:xmlns:content:2.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:xap="http://www.xmind.net/xmap/1.0/attachments" version="2.0">
  <sheet id="sheet-1">
    <title>${escapeXml(safeSheetTitle)}</title>
    ${renderTopic(preparedRoot)}
  </sheet>
</xmap-content>`;

    const metaXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<meta xmlns="urn:xmind:xmap:xmlns:meta:2.0">
  <Creator>
    <name>Baidu NaoTu Exporter</name>
    <version>1.0</version>
  </Creator>
</meta>`;

    const manifestEntries = [
      '<file-entry full-path="content.xml" media-type="text/xml"/>',
      '<file-entry full-path="meta.xml" media-type="text/xml"/>',
      '<file-entry full-path="manifest.xml" media-type="text/xml"/>',
    ];
    attachments.forEach((attachment) => {
      if (attachment.downloaded) {
        manifestEntries.push(
          `<file-entry full-path="attachments/${attachment.name}" media-type="${attachment.mime}"/>`,
        );
      }
    });

    const manifestXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<manifest xmlns="urn:xmind:xmap:xmlns:manifest:1.0">
  ${manifestEntries.join('\n  ')}
</manifest>`;

    xmindZip.file('content.xml', contentXml);
    xmindZip.file('meta.xml', metaXml);
    xmindZip.file('manifest.xml', manifestXml);

    return xmindZip.generateAsync({ type: 'arraybuffer' });
  }

  /**
   * 构建包含备注和图片的 XMind 压缩包
   * @param {any} kmObject
   * @param {{ title?: string }} [options]
   * @returns {Promise<ArrayBuffer>}
   */
  async function buildEnhancedXmindZip(kmObject, options = {}) {
    if (!kmObject || typeof kmObject !== 'object' || !kmObject.root) {
      throw new Error('KM 数据缺失 root 节点，无法导出 XMind');
    }
    if (!window.JSZip) {
      throw new Error('JSZip 未加载，无法生成 XMind 文件');
    }

    const escapeXml = (value) =>
      String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');

    const toCdata = (value) =>
      value === undefined || value === null || value === ''
        ? ''
        : String(value).replace(/]]>/g, ']]]]><![CDATA[>');

    const guessExtension = (url) => {
      let pathname = '';
      try {
        const parsed = new URL(url, window.location.href);
        pathname = parsed.pathname || '';
      } catch {
        pathname = url || '';
      }
      const name = pathname.split('/').pop() || '';
      const match = name.match(/\.([a-zA-Z0-9]{2,5})(?:$|\?)/);
      return match ? match[1].toLowerCase() : 'png';
    };

    const guessMimeType = (ext) => {
      const map = {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        gif: 'image/gif',
        bmp: 'image/bmp',
        svg: 'image/svg+xml',
        webp: 'image/webp',
      };
      return map[ext] || 'application/octet-stream';
    };

    let topicCounter = 1;
    let attachmentCounter = 1;
    const attachments = [];

    const prepareNode = (node) => {
      if (!node || typeof node !== 'object') {
        return null;
      }
      const data = node.data || {};
      const text = typeof data.text === 'string' && data.text.trim() ? data.text.trim() : '';
      const prepared = {
        id: `topic-${topicCounter}`,
        title: text || `未命名节点-${topicCounter}`,
        note: typeof data.note === 'string' ? data.note : '',
        image: null,
        children: [],
      };
      topicCounter += 1;

      if (typeof data.image === 'string' && data.image.trim()) {
        const extension = guessExtension(data.image);
        const fileName = `image-${attachmentCounter}.${extension}`;
        attachmentCounter += 1;
        prepared.image = {
          path: `attachments/${fileName}`,
          width: Number.isFinite(data?.imageSize?.width) ? Math.round(Number(data.imageSize.width)) : undefined,
          height: Number.isFinite(data?.imageSize?.height) ? Math.round(Number(data.imageSize.height)) : undefined,
        };
        attachments.push({
          name: fileName,
          url: data.image.trim(),
          mime: guessMimeType(extension),
          node: prepared,
          downloaded: false,
        });
      }

      const children = Array.isArray(node.children) ? node.children : [];
      prepared.children = children.map((child) => prepareNode(child)).filter(Boolean);
      return prepared;
    };

    const preparedRoot = prepareNode(kmObject.root);
    if (!preparedRoot) {
      throw new Error('脑图节点为空，无法导出 XMind');
    }

    const xmindZip = new window.JSZip();
    const attachmentsFolder = attachments.length ? xmindZip.folder('attachments') : null;

    for (const attachment of attachments) {
      if (!attachmentsFolder) {
        break;
      }
      try {
        const response = await fetch(attachment.url);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const buffer = await response.arrayBuffer();
        attachmentsFolder.file(attachment.name, buffer);
        attachment.downloaded = true;
      } catch (error) {
        attachment.node.image = null;
        const fallback = `图片下载失败：${attachment.url}`;
        attachment.node.note = attachment.node.note ? `${attachment.node.note}\n\n${fallback}` : fallback;
      }
    }

    const renderTopic = (node) => {
      if (!node) {
        return '';
      }
      let xml = `<topic id="${node.id}">`;
      xml += `<title>${escapeXml(node.title)}</title>`;
      if (node.note) {
        xml += `<notes><plain><![CDATA[${toCdata(node.note)}]]></plain></notes>`;
      }
      if (node.image) {
        const attrs = [];
        if (Number.isFinite(node.image.width) && node.image.width > 0) {
          attrs.push(`width="${Math.round(node.image.width)}"`);
        }
        if (Number.isFinite(node.image.height) && node.image.height > 0) {
          attrs.push(`height="${Math.round(node.image.height)}"`);
        }
        const attrStr = attrs.length ? ` ${attrs.join(' ')}` : '';
        xml += `<image xlink:href="xap:${node.image.path}"${attrStr}/>`;
      }
      if (node.children.length) {
        xml += '<children><topics type="attached">';
        node.children.forEach((child) => {
          xml += renderTopic(child);
        });
        xml += '</topics></children>';
      }
      xml += '</topic>';
      return xml;
    };

    const sheetTitle = options?.title ? String(options.title).trim() : '';
    const safeSheetTitle = sheetTitle || preparedRoot.title || 'Mindmap';

    const contentXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<xmap-content xmlns="urn:xmind:xmap:xmlns:content:2.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:xap="http://www.xmind.net/xmap/1.0/attachments" version="2.0">
  <sheet id="sheet-1">
    <title>${escapeXml(safeSheetTitle)}</title>
    ${renderTopic(preparedRoot)}
  </sheet>
</xmap-content>`;

    const metaXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<meta xmlns="urn:xmind:xmap:xmlns:meta:2.0">
  <Creator>
    <name>Baidu NaoTu Exporter</name>
    <version>1.0</version>
  </Creator>
</meta>`;

    const manifestEntries = [
      '<file-entry full-path="content.xml" media-type="text/xml"/>',
      '<file-entry full-path="meta.xml" media-type="text/xml"/>',
      '<file-entry full-path="manifest.xml" media-type="text/xml"/>',
    ];
    attachments.forEach((attachment) => {
      if (attachment.downloaded) {
        manifestEntries.push(
          `<file-entry full-path="attachments/${attachment.name}" media-type="${attachment.mime}"/>`,
        );
      }
    });

    const manifestXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<manifest xmlns="urn:xmind:xmap:xmlns:manifest:1.0">
  ${manifestEntries.join('\n  ')}
</manifest>`;

    xmindZip.file('content.xml', contentXml);
    xmindZip.file('meta.xml', metaXml);
    xmindZip.file('manifest.xml', manifestXml);

    return xmindZip.generateAsync({ type: 'arraybuffer' });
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

  /**
   * 构建包含备注和图片的 XMind 压缩包
   * @param {any} kmObject
   * @param {{ title?: string }} [options]
   * @returns {Promise<ArrayBuffer>}
   */
  async function buildEnhancedXmindZip(kmObject, options = {}) {
    if (!kmObject || typeof kmObject !== 'object' || !kmObject.root) {
      throw new Error('KM 数据缺失 root 节点，无法导出 XMind');
    }
    if (!window.JSZip) {
      throw new Error('JSZip 未加载，无法生成 XMind 文件');
    }

    const escapeXml = (value) =>
      String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');

    const toCdata = (value) => {
      if (value === undefined || value === null || value === '') {
        return '';
      }
      return String(value).replace(/]]>/g, ']]]]><![CDATA[>');
    };

    const guessExtension = (url) => {
      let pathname = '';
      try {
        const parsed = new URL(url, window.location.href);
        pathname = parsed.pathname || '';
      } catch {
        pathname = url || '';
      }
      const name = pathname.split('/').pop() || '';
      const match = name.match(/\.([a-zA-Z0-9]{2,5})(?:$|\?)/);
      return match ? match[1].toLowerCase() : 'png';
    };

    const guessMimeType = (ext) => {
      const map = {
        png: 'image/png',
        jpg: 'image/jpeg',
        jpeg: 'image/jpeg',
        gif: 'image/gif',
        bmp: 'image/bmp',
        svg: 'image/svg+xml',
        webp: 'image/webp',
      };
      return map[ext] || 'application/octet-stream';
    };

    let topicCounter = 1;
    let attachmentCounter = 1;
    const attachments = [];

    const prepareNode = (node) => {
      if (!node || typeof node !== 'object') {
        return null;
      }
      const data = node.data || {};
      const text = typeof data.text === 'string' && data.text.trim() ? data.text.trim() : '';
      const prepared = {
        id: `topic-${topicCounter}`,
        title: text || `未命名节点-${topicCounter}`,
        note: typeof data.note === 'string' ? data.note : '',
        image: null,
        children: [],
      };
      topicCounter += 1;

      if (typeof data.image === 'string' && data.image.trim()) {
        const extension = guessExtension(data.image);
        const fileName = `image-${attachmentCounter}.${extension}`;
        attachmentCounter += 1;
        prepared.image = {
          path: `attachments/${fileName}`,
          width: Number.isFinite(data?.imageSize?.width) ? Math.round(Number(data.imageSize.width)) : undefined,
          height: Number.isFinite(data?.imageSize?.height) ? Math.round(Number(data.imageSize.height)) : undefined,
        };
        attachments.push({
          name: fileName,
          url: data.image.trim(),
          mime: guessMimeType(extension),
          node: prepared,
          downloaded: false,
        });
      }

      const children = Array.isArray(node.children) ? node.children : [];
      prepared.children = children.map((child) => prepareNode(child)).filter(Boolean);
      return prepared;
    };

    const preparedRoot = prepareNode(kmObject.root);
    if (!preparedRoot) {
      throw new Error('脑图节点为空，无法导出 XMind');
    }

    const xmindZip = new window.JSZip();
    const attachmentsFolder = attachments.length ? xmindZip.folder('attachments') : null;

    for (const attachment of attachments) {
      if (!attachmentsFolder) {
        break;
      }
      try {
        const response = await fetch(attachment.url);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }
        const buffer = await response.arrayBuffer();
        attachmentsFolder.file(attachment.name, buffer);
        attachment.downloaded = true;
      } catch (error) {
        attachment.node.image = null;
        const fallback = `图片下载失败：${attachment.url}`;
        attachment.node.note = attachment.node.note ? `${attachment.node.note}\n\n${fallback}` : fallback;
      }
    }

    const renderTopic = (node) => {
      if (!node) {
        return '';
      }
      let xml = `<topic id="${node.id}">`;
      xml += `<title>${escapeXml(node.title)}</title>`;
      if (node.note) {
        xml += `<notes><plain><![CDATA[${toCdata(node.note)}]]></plain></notes>`;
      }
      if (node.image) {
        const attrs = [];
        if (Number.isFinite(node.image.width) && node.image.width > 0) {
          attrs.push(`width="${Math.round(node.image.width)}"`);
        }
        if (Number.isFinite(node.image.height) && node.image.height > 0) {
          attrs.push(`height="${Math.round(node.image.height)}"`);
        }
        const attrStr = attrs.length ? ` ${attrs.join(' ')}` : '';
        xml += `<image xlink:href="xap:${node.image.path}"${attrStr}/>`;
      }
      if (node.children.length) {
        xml += '<children><topics type="attached">';
        node.children.forEach((child) => {
          xml += renderTopic(child);
        });
        xml += '</topics></children>';
      }
      xml += '</topic>';
      return xml;
    };

    const sheetTitle = options?.title ? String(options.title).trim() : '';
    const safeSheetTitle = sheetTitle || preparedRoot.title || 'Mindmap';

    const contentXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<xmap-content xmlns="urn:xmind:xmap:xmlns:content:2.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:xap="http://www.xmind.net/xmap/1.0/attachments" version="2.0">
  <sheet id="sheet-1">
    <title>${escapeXml(safeSheetTitle)}</title>
    ${renderTopic(preparedRoot)}
  </sheet>
</xmap-content>`;

    const metaXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<meta xmlns="urn:xmind:xmap:xmlns:meta:2.0">
  <Creator>
    <name>Baidu NaoTu Exporter</name>
    <version>1.0</version>
  </Creator>
</meta>`;

    const manifestEntries = [
      '<file-entry full-path="content.xml" media-type="text/xml"/>',
      '<file-entry full-path="meta.xml" media-type="text/xml"/>',
      '<file-entry full-path="manifest.xml" media-type="text/xml"/>',
    ];
    attachments.forEach((attachment) => {
      if (attachment.downloaded) {
        manifestEntries.push(
          `<file-entry full-path="attachments/${attachment.name}" media-type="${attachment.mime}"/>`,
        );
      }
    });

    const manifestXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<manifest xmlns="urn:xmind:xmap:xmlns:manifest:1.0">
  ${manifestEntries.join('\n  ')}
</manifest>`;

    xmindZip.file('content.xml', contentXml);
    xmindZip.file('meta.xml', metaXml);
    xmindZip.file('manifest.xml', manifestXml);

    return xmindZip.generateAsync({ type: 'arraybuffer' });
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

    if (!['km', 'md', 'xmind', 'xmind_plus'].includes(format)) {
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
        const mdRoot = resolveKmRoot(kmObject);
        const md = kmToMarkdown({ root: mdRoot });
        zip.file(replaceExt(f.path, 'md'), md || `# ${safePathSegment(openRes.data.file_name)}`);
        continue;
      }

      const safeBaseName = safePathSegment(openRes.data.file_name || openRes.data.file_guid);

      if (format === 'xmind') {
        emitProgress({ stage: 'EXPORT_XMIND', message: `正在导出 XMind (${index + 1}/${files.length})：${f.path}` });
        const xmindRoot = resolveKmRoot(kmObject);
        const xmindData = xmindRoot ? JSON.stringify(xmindRoot) : '{}';
        // eslint-disable-next-line no-await-in-loop
        const blob = await postBlob('/home/export', {
          filename: `${safeBaseName}.xmind`,
          type: 'xmind',
          data: xmindData,
          download: '1',
          csrf_token: csrfToken,
        });
        zip.file(replaceExt(f.path, 'xmind'), blob);
        continue;
      }

      if (format === 'xmind_plus') {
        const builder = enhancedBuilder || buildEnhancedXmindZip;
        if (typeof builder !== 'function') {
          throw new Error('缺少增强 XMind 构建方法');
        }
        emitProgress({
          stage: 'EXPORT_XMIND_PLUS',
          message: `正在导出 XMind 增强 (${index + 1}/${files.length})：${f.path}`,
        });
        const arrayBuffer = await builder(kmObject, { title: safeBaseName });
        zip.file(replaceExt(f.path, 'xmind'), arrayBuffer);
        continue;
      }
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
async function injectedRunSelected(payload, enhancedBuilderSource) {
  const progressEventName = 'BAIDU_NAOTU_EXPORT_PROGRESS';
  const enhancedBuilder =
    typeof enhancedBuilderSource === 'string' ? eval(`(${enhancedBuilderSource})`) : null;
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
    if (!['km', 'md', 'xmind', 'xmind_plus'].includes(format)) {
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
        const mdRoot = resolveKmRoot(kmObject);
        const md = kmToMarkdown({ root: mdRoot });
        zip.file(outputPath('md'), md || `# ${fileNameBase}`);
        continue;
      }

      if (format === 'xmind') {
        emitProgress({ stage: 'EXPORT_XMIND', message: `正在导出 XMind (${index + 1}/${normalizedItems.length})...` });
        const xmindRoot = resolveKmRoot(kmObject);
        const xmindData = xmindRoot ? JSON.stringify(xmindRoot) : '{}';
        // eslint-disable-next-line no-await-in-loop
        const blob = await postBlob('/home/export', {
          filename: `${fileNameBase}.xmind`,
          type: 'xmind',
          data: xmindData,
          download: '1',
          csrf_token: csrfToken,
        });
        zip.file(outputPath('xmind'), blob);
        continue;
      }

      if (format === 'xmind_plus') {
        if (typeof enhancedBuilder !== 'function') {
          throw new Error('缺少增强 XMind 构建方法');
        }
        emitProgress({
          stage: 'EXPORT_XMIND_PLUS',
          message: `正在导出 XMind 增强 (${index + 1}/${normalizedItems.length})...`,
        });
        const arrayBuffer = await enhancedBuilder(kmObject, { title: fileNameBase });
        zip.file(outputPath('xmind'), arrayBuffer);
        continue;
      }

      emitProgress({
        stage: 'EXPORT_XMIND_PLUS',
        message: `正在导出 XMind 增强 (${index + 1}/${normalizedItems.length})...`,
      });
      const builder = enhancedBuilder || buildEnhancedXmindZip;
      const arrayBuffer = await builder(kmObject, { title: fileNameBase });
      zip.file(outputPath('xmind'), arrayBuffer);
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
      const enhancedBuilderSource = buildEnhancedXmindZip.toString();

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
          args: [payload, enhancedBuilderSource],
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
        args: [options, enhancedBuilderSource],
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
