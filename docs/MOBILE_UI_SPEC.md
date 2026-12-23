# MyAppMG 手机端 UI 统一设计规范（v2.0）

为保证所有已接入工具（BookMG、MusicMG、DoubanVault）以及未来新建或通过「App 许愿池」自动生成的工具在手机上拥有**像同一套系统原生 App 一样的视觉与手势体验**，请严格遵循以下手机端 UI 规范。

---

## 一、双主题统一色彩令牌（必须同步）

所有小工具启动时必须读取 URL 参数 `?theme=light|dark`（并可持久化到 `localStorage`），当为 `dark` 时给 `<html>` 加上 `theme-dark` 类。

| 语义令牌 | 暖纸书房亮色（默认） | 深邃暗色（`html.theme-dark`） | 用途 |
| :--- | :--- | :--- | :--- |
| `--canvas` | `#F5F2EB` | `#0F1117` | 页面主画布底色 |
| `--surface` | `#FCFAF6` | `#181B24` | 卡片、顶栏、底栏表面色 |
| `--surface-subtle` | `#EFECE4` | `#202431` | 次级面板、胶囊按钮、输入底色 |
| `--border` | `#E5DEC9` | `#2A2F3D` | 卡片与分隔线边框 |
| `--ink` | `#1F1D1A` | `#F3F4F6` | 主标题与正文文字 |
| `--ink-secondary` | `#6B655C` | `#9CA3AF` | 副标题、次要说明与图标 |
| `--accent` | 工具品牌主色 | 工具品牌主色 | 主按钮、选中态高亮 |

---

## 二、统一返回工具箱协议（手机端核心体验）

### 1. 位置与视觉
- **固定位置**：手机端（`< 768px`）顶部导航栏 **最左上角第一位**。
- **视觉样式**：圆角胶囊按钮（高度 `30px`，`border-radius: 9999px`，文字 `← 工具箱`，靛蓝柔底 `rgba(79,70,229,0.12)`，文字 `#4F46E5`，`12px` 半粗体）。
- **显示条件**：仅当通过工具箱启动时显示（URL 含 `?toolbox=`、或 `sessionStorage.getItem('myappmg_toolbox_url')` 有值、或处于 `window.parent.__MYAPPMG_SHELL__` 壳层内）；**独立启动小工具时隐藏**。

### 2. 标准跳转代码（可直接复用）
```js
const qs = new URLSearchParams(location.search);
const inShell = window.parent && window.parent !== window && window.parent.__MYAPPMG_SHELL__;
const tbUrl = qs.get("toolbox") || sessionStorage.getItem("myappmg_toolbox_url") || (inShell ? "/tb-home" : "");
if (tbUrl) {
  sessionStorage.setItem("myappmg_toolbox_url", tbUrl);
  const btn = document.getElementById("backBtn");
  btn.style.display = "inline-flex";
  btn.onclick = (e) => {
    e.preventDefault();
    if (window.parent && window.parent !== window && window.parent.__MYAPPMG_SHELL__) {
      window.parent.__MYAPPMG_SHELL__.closeApp();
    } else {
      window.location.href = tbUrl;
    }
  };
}
```
- **兜底入口**：若子工具有「更多 / 全部」抽屉，应在抽屉底部同步放一个「返回工具箱」按钮（同样仅在工具箱启动时显示），避免极端加载情况下无法退回。

---

## 三、视口、防自动放大、安全区与防崩溃红线

1. **严格禁止自动放大**：
   - Meta 必须声明：`<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />`。
   - 移动端（`< 768px`）所有 `<input>`、`<textarea>`、`<select>` 计算字号必须 `>= 16px`（防止 iOS Safari 聚焦自动放大并导致键盘收起后视口跳动/底部大块空白）。
   - 弹窗内禁止对输入框使用 `autoFocus`；全局设置 `touch-action: manipulation` 与 `-webkit-text-size-adjust: 100%`。
2. **零横向溢出与防崩溃**：根容器设置 `overflow-x: hidden; overscroll-behavior-x: none`，任何表格、长路径、API 代码块必须支持换行（`break-all` / `flex-wrap`）或局部横向滚动；所有异步请求必须有 `try/catch` 兜底，前端根组件必须包裹 `ErrorBoundary` 杜绝白屏崩溃。
3. **触控热区**：所有主要交互按钮最小高度 `44px`，相邻按钮间距 ≥ `8px`。
4. **底部安全区**：固定底部导航栏或页面底部内容必须留出 `env(safe-area-inset-bottom)`，避免被 iPhone 底部手势横条遮挡。
5. **顶部安全区（全屏 PWA）**：无顶栏的全屏桌面页需预留 `max(46px, calc(env(safe-area-inset-top, 0px) + 6px))`，避免与灵动岛/状态栏时间电量重叠。

---

## 四、导航结构与毛玻璃视觉层次

- **工具箱主平台底栏（固定 5 项）**：`应用 · 插件 · 许愿池 · 帮助 · 设置`，采用自适应毛玻璃（`backdrop-filter: blur(22px) saturate(180%)`）。
- **子工具底栏规范**：最多保留 `4~5` 个最高频入口，最后一项统一为「更多 / 全部」唤出侧滑抽屉，其余低频模块收进抽屉。
- **壁纸可读性保护**：自定义壁纸开启时，非桌面图标的内容页必须包裹在半透明毛玻璃容器（`.ui-glass-sheet`）内，确保任意明暗壁纸下正文清晰可读。

---

## 五、手机端 4×7 多屏桌面与小组件规格

MyAppMG 手机端「应用」页采用 **4 列 × 7 行显式坐标网格**（支持自由留空行、多屏左右滑动与贴边跨屏拖拽）：

| 规格 | 网格占位（行×列） | 典型高度 | 适用场景 |
| :--- | :---: | :---: | :--- |
| 应用图标 / 文件夹 | `1×1` | `78px` | `54×54` 无边框应用图标（离线黑白、在线全彩）或 `50×50` 2×2 毛玻璃文件夹 |
| 迷你小组件 | `1×2` | `78px` | 极简时钟、单键 +1 打卡、迷你三键播歌 |
| 横条小组件 | `1×4` | `78px` | 横向时钟状态条、进度条 + 打卡按钮、横向音乐控制条 |
| 方形小组件 | `2×2` | `168px` | 经典 iOS 方形卡片（支持两个并排，或旁边放 4 个应用图标） |
| 宽幅小组件 | `2×4` | `168px` | 带大封面与歌单选择的完整音乐卡片、带连续天数与大进度条的数据看板 |

- **图标规范**：为新工具制作 `assets/<plugin_id>.png` 时，采用 `512×512` 透明底 PNG，主体圆角矩形四周留 **`24px` 透明边距**，这样在 4 列桌面网格和 2×2 文件夹里会与其他应用图标大小完全对齐。
