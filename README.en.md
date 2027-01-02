<div align="center">

# 🧞 AppGenie · AI App Wish Pool

**Before, you could only wish for AI-built mini-apps while sitting at your computer.**  
**With AppGenie, deploy once and whisper a wish from your phone anytime — minutes later, your custom micro-app or mini-game is live on both mobile and desktop!**

[简体中文](./README.md) · **English** · [日本語](./README.ja.md)

[![Version](https://img.shields.io/badge/version-v1.2.0-6366F1?style=flat-square)](https://github.com/Peteren/AppGenie)
[![License: MIT](https://img.shields.io/badge/license-MIT-2E8B57?style=flat-square)](./LICENSE)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?style=flat-square)](https://www.python.org/)
[![React](https://img.shields.io/badge/React-19%20%2B%20Vite-61DAFB?style=flat-square)](https://react.dev/)

<br />

![AppGenie Hero Banner](./docs/images/hero-banner.jpg)

</div>

> **💬 A Quick Honest Note from the Author**
> - **About the Code**: This tool itself was wished into existence by chatting with AI! Whenever I spot a bug, I test it thoroughly and have AI fix it, but **I haven't actually read the code myself**. If you're interested in this project or want to customize it, please go ahead, deploy it, and chat directly with your own AI to tweak and explore it!
> - **By the Way**: Even creating this GitHub repo, writing this README, and pushing the commits were all done by AI 😂.
> - **About Language Support**: The app UI is currently **Chinese-only** — because I ran out of my weekly AI quota 😅. Multi-language UI (English / Japanese / Chinese) will be added in the next update!

---

## ✨ Why AppGenie?

When building small tools or casual games with AI, a few frustrations always pop up:
- **Tied to your desk**: You think of a handy expense tracker, Pomodoro timer, bill splitter, or 2048 game while out and about, but have to wait until you're back at your PC.
- **Hard to use on mobile**: Every mini-app runs on a different port, has no unified launcher, breaks on mobile screens, or requires manual LAN/HTTPS setup.
- **Messy to manage**: Dozens of scattered scripts with no clean way to start, stop, iterate, or roll back.

**AppGenie** combines a **Personal Micro-App Hub + iOS-style Mobile Widget Desktop + AI App Wish Pool** into one self-hosted platform:
1. Deploy once on your home PC (supports a native Windows desktop app with silent system tray hosting).
2. Scan a QR code on your phone (and "Add to Home Screen" as a full-screen standalone PWA).
3. **Open the "App Wish Pool" on your phone anytime and describe what you want** (e.g., *"Make a cyber wooden fish tapper"* or *"Make a touch-friendly 2048 game"*). Your home PC automatically wakes up the Antigravity AI agent to code, validate, assign a port, and hot-deploy it — **ready to play on both your phone and PC in minutes!**

---

## 🚀 Key Features

| Module | Highlights |
| --- | --- |
| **✨ AI App Wish Pool** | • Make a wish from your phone or PC with a single sentence — **reference images & hand-drawn sketches supported**<br>• Built-in **100-idea inspiration pool** (70 practical daily tools + 30 casual mini-games), showing 5 random picks with one-tap shuffle<br>• Fully automated pipeline: **AI Coding → 8-Point Spec Validation → Auto Self-Heal on Error → Port Allocation & Hot Deploy**<br>• Full lifecycle management: **incremental AI iteration**, **multi-version snapshot rollback**, **one-tap AI Bug Fix**, quick rename/recolor, ZIP export/import, and per-app data backup/reset<br>• Fun anime-style *"Tap to Boost AI"* mini-toy button while waiting (with automatic anti-misclick shield on completion) |
| **📱 4×7 Multi-Screen Mobile Desktop** | • Add/remove up to **8 desktop screens**, long-press icons for smooth spring-animated drag & drop, cross-screen dragging, and 2×2 glass folders<br>• **Declarative Widget Framework**: `1×2 / 1×4 / 2×2 / 2×4` widget sizes with top-left anchored resizing<br>• Mobile-first anti-zoom protection, instant offline loading, Warm Paper Light / Deep Slate Dark themes, custom wallpapers & frosted glass UI |
| **🖥️ Unified Desktop Console** | • Fixed left sidebar + native Windows desktop window (`pywebview`) + system tray + Windows startup support<br>• One-click start/stop/restart all hosted micro-apps, live runtime logs, and quick folder access<br>• Import any third-party project folder or `.zip` package following `toolbox.json` |
| **🌐 Single-Port Proxy & Remote HTTPS** | • **Single-port reverse proxy (`:9000`)**: no matter how many micro-apps you generate, your phone only ever needs one URL — zero extra firewall rules<br>• **Auto-detects Tailscale Fixed HTTPS (Recommended)**: permanent private HTTPS domain accessible only by your own signed-in devices — zero DNS wait & instant mobile camera HTTPS<br>• Also keeps one-click **Cloudflare Quick Tunnel (HTTPS)** as fallback, with optional **Public Tunnel PIN Gate** (exempt on LAN / localhost / Tailscale) |

---

## 🔄 How It Works

![AppGenie Workflow](./docs/images/workflow-diagram.jpg)

1. **① Wish on Your Phone**: Open the Wish Pool tab, pick a random inspiration or type your idea (optionally attach a sketch/screenshot), and tap **Start Wish**.
2. **② AI Codes on Your PC**: Your home PC creates an isolated sandbox and port, invoking Antigravity CLI (`agy`) to build a complete FastAPI backend, offline-ready mobile UI, and desktop widget endpoint.
3. **③ Auto-Validate & Hot-Deploy**: Runs syntax and 8-point spec checks (with automatic AI self-repair if needed), then registers, launches, and notifies you on your phone.
4. **④ Instant Use on Phone & PC**: The new app icon appears right on your home screen — tap to open immediately, pin its widget, or iterate/roll back versions anytime.

---

## 🎨 4 Built-in Sample Micro-Apps

The `examples/` directory ships with **4 clean sample micro-apps generated directly by the App Wish Pool** (auto-loaded on first launch with zero personal data, each including a live desktop widget):

![Built-in Sample Micro-Apps](./docs/images/examples-showcase.jpg)

| Sample App | Directory | Highlights | Default Port |
| --- | --- | --- | :---: |
| **📒 Quick Ledger (随手记账)** | [`examples/sample-ledger`](./examples/sample-ledger) | Minimal mobile expense tracker with categories, monthly total, breakdown bars, and a live home-screen widget | `:8805` |
| **🍅 Pomodoro Timer (番茄钟)** | [`examples/sample-pomodoro`](./examples/sample-pomodoro) | 25m focus / 5m break countdown, offline Web Audio chime, daily stats & 7-day trend chart, plus quick-action widget | `:8806` |
| **🪵 Cyber Wooden Fish (电子木鱼)** | [`examples/sample-muyu`](./examples/sample-muyu) | Stress-relief wooden fish tapper with crisp synthesized sound, floating "+1 Merit" text, auto-tap mode, and merit leaderboard | `:8807` |
| **💎 QQShow Simulator (QQ秀模拟器)** | [`examples/qqshow-simulator`](./examples/qqshow-simulator) · [Standalone Repo](https://github.com/Peteren/QQShow-Simulator) | Classic 2004–2015 QQ Show paper-doll dress-up with 1,300+ retro assets, Red Diamond LV8 free try-on, album/group photo, classic profile cards & 70 toggleable icons (wished & iterated to v21!) | `:8808` |

---

## 📸 Real Screenshots

### Mobile (4×7 Widget Desktop · Wish Pool · AI-Generated Cyber Wooden Fish)

<table>
  <tr>
    <td align="center"><img src="./docs/images/screenshots/mobile-home.png" width="260" alt="Mobile Home Screen" /><br /><sub><b>Mobile Home & Live Widgets</b></sub></td>
    <td align="center"><img src="./docs/images/screenshots/mobile-wish.png" width="260" alt="Mobile Wish Pool" /><br /><sub><b>Mobile App Wish Pool</b></sub></td>
    <td align="center"><img src="./docs/images/screenshots/mobile-muyu.png" width="260" alt="Mobile Cyber Wooden Fish" /><br /><sub><b>AI-Generated Cyber Wooden Fish</b></sub></td>
  </tr>
</table>

### Desktop (Unified App Plaza · Wish Pool Console · 3 Sample Micro-Apps Running Live)

| Desktop App Plaza | Desktop App Wish Pool |
| :---: | :---: |
| ![Desktop App Plaza](./docs/images/screenshots/pc-apps.png) | ![Desktop App Wish Pool](./docs/images/screenshots/pc-wish.png) |

<p align="center">
  <img src="./docs/images/screenshots/pc-sample.png" alt="Desktop 3 Sample Micro-Apps" />
  <br />
  <sub><b>All 3 built-in AI-generated sample apps running in standalone desktop windows (Wooden Fish · Pomodoro · Quick Ledger)</b></sub>
</p>

---

## 🛠️ Deployment

### Prerequisites

- **Python 3.11+**
- **Node.js 18+** (for building the frontend bundle)
- **Antigravity CLI (`agy`)** *(optional: only required for generating new apps via the AI Wish Pool; all existing apps and platform features work without it)*
- **cloudflared** *(optional: only required for remote public HTTPS access outside your home Wi-Fi)*

### Option 1: Run from Source (Windows / macOS / Linux)

```bash
# 1. Clone the repository
git clone https://github.com/Peteren/AppGenie.git
cd AppGenie

# 2. Create a Python virtual environment & install backend dependencies
python -m venv .venv
# Windows (PowerShell):
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate
pip install -r requirements.txt

# 3. Build the frontend
cd frontend
npm install
npm run build
cd ..

# 4. Launch AppGenie (listens on 0.0.0.0:9000)
python -m uvicorn backend.main:app --host 0.0.0.0 --port 9000
```

- **Desktop**: Open `http://127.0.0.1:9000` (the 3 sample micro-apps load automatically on first run).
- **Mobile (same Wi-Fi)**: Open *Settings → Mobile Connect* on desktop and scan the QR code; add to your phone's Home Screen for a native full-screen app experience.

### Option 2: Build Standalone Windows Desktop App (with System Tray)

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\build_exe.ps1
```

Then double-click `release\MyAppMG\MyAppMG.exe` to run silently in your system tray.

### Option 3: Permanent Private HTTPS with Tailscale (Recommended ⭐)

Unlike free temporary Cloudflare tunnels (which rotate URLs on every restart and can suffer DNS propagation delays), **Tailscale** gives you a **permanent, private HTTPS URL** accessible only by your own devices:

1. Install [Tailscale](https://tailscale.com/download) on both your home PC and your phone, and sign in with the **same account**.
2. On your home PC, run once:
   ```bash
   tailscale serve --bg 9000
   ```
   This exposes AppGenie permanently at `https://<machine>.<tailnet>.ts.net/`. *(Enable HTTPS Certificates in the Tailscale admin console if prompted.)*
3. Turn on Tailscale on your phone and open that URL — instant HTTPS, mobile camera support, and "Add to Home Screen" ready!
4. AppGenie **automatically detects** `tailscale serve` (priority: **Tailscale HTTPS > Cloudflare Quick Tunnel > LAN HTTP**). The public tunnel PIN gate only applies to Cloudflare public tunnels, keeping Tailscale private VPN access frictionless.

---

## 📚 Developer Guides

- 📖 [Plugin Development & API Specification (v2.0, Chinese)](./docs/PLUGIN_DEV_AND_API_GUIDE.md)
- 📱 [Mobile UI & Widget Design Spec (v2.0, Chinese)](./docs/MOBILE_UI_SPEC.md)

---

## 🏷️ Release Notes

### v1.2.0 (Latest)
- **Major Wish Pool Upgrades**: Added **reasoning effort (`low/medium/high/xhigh/max`) & AI model selectors** (fixing `--model`/`--effort` conflicts and extending high-effort timeout to `1500s`), **untruncated build logs** modal & `.log` download, App Store-style **changelogs**, live **weekly / 5h quota bar**, **multi-image upload (up to 6)**, **cross-app `@reference` chips**, **optional widget toggle** (create/redesign/remove anytime), and a **smart gradient icon generator** (`backend/wish_icons.py`).
- **Wish / Iterate Tabs & Plugin Card Actions**: Split Wish Pool into dedicated **Wish** and **Iterate** tabs; added full Wish Pool action bars directly on **Plugin Management** cards for Wish Pool-origin apps (`category === 'wish'`), with auto-relink if the wish record was deleted; auto-updates PC plaza app descriptions after each iteration.
- **Crash Recovery & Retry**: Interrupted/failed tasks after a reboot now keep all app actions available and offer **Recover as Usable** and **Retry Last Task** on the same app, plus active-task concurrency guards.
- **Personal Habits Menu**: Added a dedicated **Personal Habits** submenu under Settings to distill recurring preferences from past prompts (AI + instant local heuristic fallback), edit manually, and toggle auto-injection into future wishes & iterations.
- **Mobile Icons, Blue Dot & Force Refresh**: Added a **`42–72px` global icon size slider** in Edit mode, iOS-style **blue update dots** on newly updated apps, automatic icon cache-busting (`ETag` / `no-cache` + `icon_ver`), one-tap **Force Refresh** buttons, and fixed rename accidentally overwriting custom app icons (defaults to keeping original icon, backs up as `.png.bak` when regenerating).
- **Reliability & Security Hardening**: Switched `settings.json`, `plugins.json`, and `wishes.json` to atomic writes (`.tmp` + `os.replace`), hardened ZIP import/restore against path traversal, and synced registry metadata on version rollback.

### v1.1.0
- Added built-in **QQShow Simulator** ([`examples/qqshow-simulator`](./examples/qqshow-simulator), standalone repo: [Peteren/QQShow-Simulator](https://github.com/Peteren/QQShow-Simulator)).
- Added automatic **Tailscale Serve HTTPS detection** (`Tailscale HTTPS > Cloudflare Quick Tunnel > LAN HTTP`).
- Improved Cloudflare tunnel diagnostics (DoH probe, persistent preferred IP & PIN settings, manual-by-default tunnel toggle), fixed standalone child window close handling, and unified `embed=1` proxy routing.

### v1.0.0
- Initial open-source release featuring the AI App Wish Pool, 4×7 multi-screen mobile widget desktop, single-port reverse proxy with optional Cloudflare HTTPS tunnel & PIN gate, standalone Windows desktop app, and 3 built-in AI-generated sample micro-apps.

---

## 📄 License

Released under the [MIT License](./LICENSE). Feel free to self-host, customize, and share the apps you wish into existence!
