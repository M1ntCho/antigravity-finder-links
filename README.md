# Antigravity Finder Links (macOS 访达与打开方式插件)

为 macOS 版 **Google Antigravity** 解决一个高频痛点：聊天区里的 `file://` 链接默认只能在内置右侧栏预览，**无法右键“在访达中显示”或“选择打开方式”**，也无法直接打开文件夹、`.app` 应用包、压缩包或二进制产物。

装上本插件后，AI 提到的文件与文件夹旁会自动附带一个安全的 **`[打开方式]`** 链接，点一下即可在右侧弹出交互式操作卡片：

- 📂 **在访达中显示** (`open -R` + 自动置前 Finder)
- 🚀 **默认应用打开** (`open`)
- ⬛ **在终端中打开所在目录** (`Terminal`)
- 📋 **复制完整路径** (`pbcopy`)
- 🛠️ **选择打开方式**：自动识别本机已装常用应用（文本编辑、VS Code、Cursor、Zed、Xcode、Sublime Text、Edge、Safari、预览、QuickTime 等），并支持 **「🔍 选择本机其他应用…」** 直接弹出 macOS 原生应用选择框。

---

## 安装方法 (macOS)

需要本机已安装 Node.js 18+（`node -v`）。

```bash
git clone https://github.com/M1ntCho/antigravity-finder-links.git ~/.gemini/config/plugins/finder-links
chmod +x ~/.gemini/config/plugins/finder-links/sidecars/bridge/run.sh
```

然后在 Antigravity 的 **Plugins Manager** 里启用 **`finder-links`**（或重启 Antigravity）即可生效。

---

## 安全机制

- 仅监听本机回环地址 `127.0.0.1:19821`，不对外网开放。
- 首次运行会在插件目录下自动生成 `0600` 权限的随机密钥 `.secret`（已加入 `.gitignore`，绝不上传）。
- 所有 `/go` 页面与 `/act` 操作请求均严格校验 `HMAC-SHA256` 签名（常量时间比对），拒绝任何未签名或篡改路径的请求。
- 指定应用打开仅允许白名单内的本机已装应用，或由用户在 macOS 原生弹窗中手动确认。

## License

MIT
