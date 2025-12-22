#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_NAME="$(basename "$ROOT_DIR")"
DIST_DIR="$ROOT_DIR/dist"
TIMESTAMP="$(date +"%Y%m%d-%H%M%S")"
ZIP_NAME="${PROJECT_NAME}-${TIMESTAMP}.zip"
OUTPUT_PATH="$DIST_DIR/$ZIP_NAME"

echo "🚀 正在打包 Chrome 扩展：$PROJECT_NAME"

if ! command -v zip >/dev/null 2>&1; then
  echo "❌ 未找到 zip 命令，请先安装 zip (macOS 可执行: brew install zip)"
  exit 1
fi

mkdir -p "$DIST_DIR"

if [ -f "$OUTPUT_PATH" ]; then
  rm -f "$OUTPUT_PATH"
fi

(
  cd "$ROOT_DIR"
  zip -r "$OUTPUT_PATH" . \
    -x ".git/*" \
    -x "dist/*" \
    -x "*.DS_Store" \
    -x "*.zip"
)

echo "✅ 打包完成：$OUTPUT_PATH"
echo "✨ Chrome 可通过解压该 zip 文件后的文件夹进行“加载已解压的扩展程序”。"
