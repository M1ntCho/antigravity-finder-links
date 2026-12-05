# Antigravity Finder Links (macOS / Windows 打开方式与文件定位插件)

解决 **Google Antigravity**（macOS & Windows）的一个高频痛点：聊天区里的 `file://` 链接默认只能在内置右侧栏预览，**右键只有 Copy，无法“在访达/资源管理器中显示”或“选择打开方式”**，也无法直接打开文件夹、应用包、压缩包或二进制产物。

装上本插件后，AI 提到的文件与文件夹旁会自动附带一个安全的 **`[打开方式]`** 链接，左键点一下即可在右侧弹出交互式操作面板：

- 📂 **在访达 / 资源管理器中显示**：直接定位并高亮原文件（macOS `open -R` / Windows `explorer.exe /select`）
- 🚀 **默认应用打开**：调用系统默认程序打开文件或运行应用
- ⬛ **在终端中打开**：macOS 打开 Terminal / Windows 优先打开 Windows Terminal（自动回退 CMD）并直达所在目录
- 📋 **复制完整路径**：一键复制绝对路径到剪贴板（完整支持中文路径）
- 🛠️ **选择打开方式**：自动识别本机已装常用应用（VS Code、Cursor、文本编辑/记事本、Xcode、Notepad++、Sublime Text、Edge、Safari/Chrome 等），并支持一键弹出 **macOS / Windows 系统原生「选择打开方式」对话框**，任意挑 App 打开

---

## 环境要求

- **系统**：macOS 或 Windows 10/11
- **Node.js**：18 或以上版本（终端输入 `node -v` 可查看）

---

## 安装教程

### macOS 安装

打开 **终端（Terminal）**，运行：

```bash
git clone https://github.com/M1ntCho/antigravity-finder-links.git ~/.gemini/config/plugins/finder-links
chmod +x ~/.gemini/config/plugins/finder-links/sidecars/bridge/run.sh
```

### Windows 安装（PowerShell）

打开 **PowerShell**，运行：

```powershell
git clone https://github.com/M1ntCho/antigravity-finder-links.git "$env:USERPROFILE\.gemini\config\plugins\finder-links"
```

### 在 Antigravity 中启用

1. 打开 Antigravity，进入 **Plugins Manager（插件管理）**，确认 **`finder-links`** 处于开启状态。
2. 如未自动加载，**重启一次 Antigravity** 即可生效。

---

## 使用教程

### 1. 日常自动触发（无需任何额外操作）

安装启用后，正常和 Antigravity 对话即可。只要 AI 修改、生成或提到**配置文件（`.json`/`.yaml`/`.env`）、脚本、代码文件、文件夹、应用包、压缩包或音视频产物**，都会在原链接旁边自动附带 `[打开方式]`：

> 示例：`settings.json · 打开方式`

- **点左侧文件名**：保持 Antigravity 原生体验，直接在右侧栏预览代码/文本。
- **点右侧「打开方式」**：在右侧弹出交互面板，直接选择定位、默认打开、指定编辑器、终端或系统原生应用选择器，所有动作原地执行，不会反复新开空标签页。

### 2. 手动让 AI 生成链接

也可以直接对 Antigravity 说：
- `在访达/资源管理器中打开当前项目目录`
- `给我生成这个文件的打开方式链接`

### 3. 命令行手动测试（可选）

- **macOS**：
  ```bash
  node ~/.gemini/config/plugins/finder-links/scripts/link.mjs ~/Desktop
  ```
- **Windows (PowerShell)**：
  ```powershell
  node "$env:USERPROFILE\.gemini\config\plugins\finder-links\scripts\link.mjs" "$env:USERPROFILE\Desktop"
  ```

正常会输出包含 `menuUrl`、`revealUrl`、`openUrl` 的 JSON，并自动确保本机 `127.0.0.1:19821` 桥接服务已在后台静默启动。

---

## 自定义常用 App

打开插件目录下的 `scripts/server.mjs`，找到 `KNOWN_MAC_APPS`（macOS）或 `getKnownWinApps()`（Windows），按相同格式添加你常用的应用即可。

---

## 常见问题（FAQ）

**Q：点击「打开方式」提示无法连接？**
- 检查本机 `127.0.0.1:19821/health` 是否返回 `ok`；如未启动，运行一次上面的 `link.mjs` 测试命令即可自动静默拉起后台服务。

**Q：为什么不是直接改聊天区的右键菜单？**
- Antigravity 目前未向外部插件开放聊天区 `file://` 链接的原生右键菜单接口，因此本插件采用「主链接旁附带签名动作链接 + 本机交互面板」的方式实现最接近的体验。

**Q：如何卸载？**
- **macOS**：
  ```bash
  pkill -f "finder-links/scripts/server.mjs" 2>/dev/null || true
  rm -rf ~/.gemini/config/plugins/finder-links
  ```
- **Windows (PowerShell)**：
  ```powershell
  Remove-Item -Recurse -Force "$env:USERPROFILE\.gemini\config\plugins\finder-links"
  ```

---

## 安全机制

- **仅监听本机回环**：服务只绑定 `127.0.0.1:19821`，外部网络无法访问。
- **本机密钥签名**：首次运行会自动在插件目录生成随机密钥 `.secret`（已加入 `.gitignore`，绝不上传）。
- **全链路 HMAC 校验**：所有 `/go` 页面和 `/act` 动作请求均严格校验 `HMAC-SHA256` 签名（常量时间比对），拒绝任何未签名或篡改路径的请求。
- **应用白名单**：指定 App 打开仅允许白名单内的本机已装应用，或由用户在系统原生弹窗中亲自选择确认。

## License

MIT
