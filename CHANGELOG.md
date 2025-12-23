# 更新记录

## 2025-12-23

- 适配 **无 root 根节点脑图**：导出 Markdown、官方 XMind 以及增强 XMind 时自动以 `data` 作为根节点，确保实际数据使用中缺失 `root` 字段也能顺利生成文件。

## 2025-12-22

- 新增 **XMind 增强导出官方资源结构**：导出的 `.xmind` 现包含 `resources/`、`content.json`、`metadata.json`、`manifest.json`、`META-INF/manifest.xml` 及 `Thumbnails`，与 XMind 8 的存储方式一致，图片与备注均可在 XMind 中正常展示。
- 优化注入脚本的工具函数，在页面环境无法直接访问背景脚本变量时自动回退本地实现，避免 `generateUuid` 等引用报错。
