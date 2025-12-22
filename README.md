# Baidu NaoTu Batch Export 插件

本仓库提供一个 Chrome 扩展，用于在百度脑图网页端 (`https://naotu.baidu.com`) 实现批量导出（KM / Markdown / 官方 XMind / 增强 XMind）。

## 功能概览

- 页面内浮窗：刷新目录、选择导出格式、下载选中、一键全量导出。
- **XMind 增强（含备注/图片）**：生成与 XMind 官方一致的 `resources` 结构，完整保留备注与图片。
- 依赖自带：扩展内置 JSZip、FileSaver 以及官方导出脚本的 base64 版本，无需联网拉取 CDN。
- 导出进度反馈：通过自定义事件在浮窗中实时展示。

## 安装（开发者模式加载）

1. 克隆代码：

   ```bash
   git clone https://github.com/supertiny99/baidu-naotu-plugin.git
   cd baidu-naotu-plugin
   ```

2. 打开 Chrome 扩展管理页 `chrome://extensions/`，打开右上角 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选择本仓库根目录（`manifest.json` 所在目录）。
4. 页面右上角固定扩展图标即可使用。

> 更详细的用户操作说明可参考 [`USER_GUIDE.md`](./USER_GUIDE.md)。

## 使用流程

1. 在浏览器地址栏输入 `https://naotu.baidu.com/home` 并登录百度账号。
2. 页面右下角会出现“Baidu 脑图批量导出”浮窗：
   - `刷新目录`：同步最新目录树。
   - `格式下拉框`：选择 `km / md / xmind / xmind_plus`。
   - `下载选中`：勾选节点后仅导出选中内容。
   - `一键全量导出`：打包全部文件。
3. 等待浮窗提示“已触发下载”，浏览器会保存 zip 包。

## 开发与打包

- 代码修改后在扩展管理页点击 **刷新 (Reload)**，并刷新 `naotu.baidu.com` 页面。
- 打包 zip：

  ```bash
  bash package.sh
  ```
  生成的压缩包位于 `dist/` 目录，可直接分发。

## 项目结构速览

```text
├── background.js      # Service Worker，处理导出逻辑以及页面脚本注入
├── content.js / css   # 页面浮窗与交互
├── USER_GUIDE.md      # 面向终端用户的详细使用手册
├── CHANGELOG.md       # 更新记录
├── vendor/            # JSZip / FileSaver 本地依赖
├── source/            # 示例脑图及导出产物
└── manifest.json      # Chrome 扩展声明
```

## 贡献

欢迎提交 Issue / PR，推荐在修改前先阅读 `USER_GUIDE.md` 了解主要功能。若需新增导出格式或优化 UI，请保持现有组件复用性与最小改动原则。
