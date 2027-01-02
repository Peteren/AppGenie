from __future__ import annotations

import math
from pathlib import Path
from typing import List, Optional, Tuple

from PIL import Image, ImageDraw, ImageFont

ICON_STYLE_OPTIONS: List[dict] = [
    {"id": "auto", "label": "智能匹配"},
    {"id": "chat", "label": "聊天/社交"},
    {"id": "music", "label": "音乐/唱片"},
    {"id": "game", "label": "游戏/街机"},
    {"id": "phone", "label": "手机/复古"},
    {"id": "camera", "label": "相机/相册"},
    {"id": "ledger", "label": "记账/理财"},
    {"id": "timer", "label": "计时/番茄"},
    {"id": "water", "label": "喝水/饮品"},
    {"id": "muyu", "label": "木鱼/解压"},
    {"id": "book", "label": "书本/笔记"},
    {"id": "food", "label": "美食/转盘"},
    {"id": "calendar", "label": "日历/天气"},
    {"id": "calc", "label": "计算/工具"},
    {"id": "fitness", "label": "运动/健康"},
    {"id": "shield", "label": "密码/安全"},
    {"id": "monogram", "label": "首字徽章"},
    {"id": "sparkle", "label": "星光"},
]

_KEYWORD_RULES: List[Tuple[str, Tuple[str, ...]]] = [
    ("chat", ("qq", "聊天", "飞信", "人人网", "校内", "msn", "社交", "消息", "论坛", "贴吧", "微信", "名片", "聊")),
    ("phone", ("索尼", "爱立信", "诺基亚", "摩托罗拉", "手机", "3d", "建模", "翻盖", "塞班", "java", "psp", "gameboy", "掌机")),
    ("music", ("音乐", "歌", "唱片", "黑胶", "电台", "播客", "节奏", "节拍", "钢琴", "吉他", "白噪音", "音频", "fm", "mp3")),
    ("muyu", ("木鱼", "功德", "佛", "禅", "念珠", "静心", "冥想", "解压")),
    ("water", ("喝水", "饮水", "水杯", "补水", "水分")),
    ("timer", ("番茄", "计时", "倒计时", "闹钟", "秒表", "专注", "时钟", "时间")),
    ("ledger", ("记账", "账本", "钱包", "支出", "预算", "花销", "aa", "算账", "理财", "汇率", "工资", "存钱", "储蓄")),
    ("camera", ("相机", "拍照", "相册", "照片", "滤镜", "像素画", "画板", "涂鸦", "绘图", "头像", "壁纸", "截图")),
    ("food", ("吃什么", "美食", "菜谱", "做饭", "奶茶", "咖啡", "外卖", "零食", "厨房", "餐饮", "转盘", "抽签")),
    ("game", ("游戏", "2048", "俄罗斯", "贪吃蛇", "扫雷", "五子棋", "象棋", "打字", "消消乐", "抽卡", "骰子", "猜", "闯关", "wordle", "数独", "记忆", "翻牌", "飞镖")),
    ("book", ("书", "阅读", "读书", "笔记", "日记", "手账", "待办", "清单", "todo", "单词", "背诵", "闪卡", "翻译", "便签", "备忘")),
    ("calendar", ("日历", "纪念日", "倒数日", "日程", "课表", "排班", "打卡", "习惯", "天气", "黄历")),
    ("calc", ("计算", "换算", "单位", "尺子", "分贝", "指南针", "二维码", "生成", "转换")),
    ("fitness", ("运动", "健身", "跑步", "步数", "体重", "bmi", "卡路里", "拉伸", "俯卧撑", "睡眠", "健康")),
    ("shield", ("密码", "保险", "加密", "隐私", "安全", "锁", "验证", "备份")),
]


def detect_icon_style(title: str = "", prompt: str = "") -> str:
    text = f"{title} {prompt}".lower()
    for style, keywords in _KEYWORD_RULES:
        for kw in keywords:
            if kw in text:
                return style
    return "monogram" if (title or "").strip() else "sparkle"


def _hex_to_rgb(hex_color: str) -> Tuple[int, int, int]:
    clean = (hex_color or "").lstrip("#")
    try:
        return int(clean[0:2], 16), int(clean[2:4], 16), int(clean[4:6], 16)
    except Exception:
        return 139, 92, 246


def _load_bold_font(size: int) -> ImageFont.ImageFont:
    candidates = [
        r"C:\Windows\Fonts\msyhbd.ttc",
        r"C:\Windows\Fonts\msyh.ttc",
        r"C:\Windows\Fonts\simhei.ttf",
        r"C:\Windows\Fonts\seguisb.ttf",
    ]
    for path in candidates:
        if Path(path).is_file():
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    return ImageFont.load_default()


def _draw_emblem(draw: ImageDraw.ImageDraw, style: str, s: int, title: str) -> None:
    fg = (252, 250, 246, 255)
    soft = (252, 250, 246, 115)
    cx, cy = s // 2, s // 2

    if style == "chat":
        # Rounded speech bubble + 3 dots
        draw.rounded_rectangle([240, 260, 784, 668], radius=160, fill=fg)
        draw.polygon([(350, 632), (288, 780), (484, 650)], fill=fg)
        for dx in (-130, 0, 130):
            draw.ellipse([cx + dx - 38, 464 - 38, cx + dx + 38, 464 + 38], fill=(0, 0, 0, 0))
    elif style == "music":
        # Vinyl / music note emblem
        draw.ellipse([236, 236, 788, 788], outline=fg, width=48)
        draw.ellipse([336, 336, 688, 688], outline=soft, width=18)
        draw.ellipse([432, 432, 592, 592], fill=fg)
        draw.ellipse([486, 486, 538, 538], fill=(0, 0, 0, 0))
    elif style == "game":
        # Retro gamepad
        draw.rounded_rectangle([196, 332, 828, 692], radius=160, fill=fg)
        # D-pad cutout
        draw.rectangle([308, 484, 452, 540], fill=(0, 0, 0, 0))
        draw.rectangle([352, 440, 408, 584], fill=(0, 0, 0, 0))
        # AB buttons cutout
        draw.ellipse([604, 440, 676, 512], fill=(0, 0, 0, 0))
        draw.ellipse([676, 512, 748, 584], fill=(0, 0, 0, 0))
    elif style == "phone":
        # Classic retro handset / flip phone
        draw.rounded_rectangle([312, 180, 712, 844], radius=76, fill=fg)
        draw.rounded_rectangle([372, 260, 652, 548], radius=30, fill=(0, 0, 0, 0))
        draw.rounded_rectangle([442, 210, 582, 232], radius=11, fill=(0, 0, 0, 0))
        # Keypad dots
        for row in range(3):
            for col in range(3):
                kx = 412 + col * 100
                ky = 626 + row * 68
                draw.ellipse([kx - 22, ky - 22, kx + 22, ky + 22], fill=(0, 0, 0, 0))
    elif style == "camera":
        # Retro camera
        draw.rounded_rectangle([200, 316, 824, 756], radius=76, fill=fg)
        draw.rounded_rectangle([368, 240, 560, 336], radius=28, fill=fg)
        draw.ellipse([362, 386, 662, 686], fill=(0, 0, 0, 0))
        draw.ellipse([424, 448, 600, 624], fill=fg)
        draw.ellipse([472, 496, 552, 576], fill=(0, 0, 0, 0))
        draw.ellipse([696, 376, 756, 436], fill=(0, 0, 0, 0))
    elif style == "ledger":
        # Wallet with coin slot
        draw.rounded_rectangle([204, 296, 820, 744], radius=76, fill=fg)
        draw.rounded_rectangle([596, 456, 840, 584], radius=48, fill=(0, 0, 0, 0))
        draw.ellipse([644, 488, 708, 552], fill=fg)
        draw.rounded_rectangle([280, 232, 660, 312], radius=32, fill=soft)
    elif style == "timer":
        # Stopwatch
        draw.rounded_rectangle([420, 172, 604, 232], radius=24, fill=fg)
        draw.ellipse([236, 260, 788, 812], outline=fg, width=54)
        draw.line([(cx, 536), (cx, 376)], fill=fg, width=48)
        draw.line([(cx, 536), (620, 598)], fill=fg, width=44)
        draw.ellipse([cx - 34, 536 - 34, cx + 34, 536 + 34], fill=fg)
    elif style == "water":
        # Droplet
        pts = [
            (cx, 196),
            (618, 392),
            (724, 540),
            (716, 672),
            (634, 784),
            (cx, 826),
            (390, 784),
            (308, 672),
            (300, 540),
            (406, 392),
        ]
        draw.polygon(pts, fill=fg)
        draw.arc([376, 488, 648, 760], start=110, end=178, fill=(0, 0, 0, 0), width=34)
    elif style == "muyu":
        # Stylized wooden fish (bowl + sound slit)
        draw.ellipse([212, 344, 812, 748], fill=fg)
        draw.rounded_rectangle([240, 520, 620, 566], radius=23, fill=(0, 0, 0, 0))
        draw.ellipse([580, 496, 672, 588], fill=(0, 0, 0, 0))
        draw.arc([328, 224, 696, 384], start=200, end=340, fill=soft, width=26)
    elif style == "book":
        # Open book pages
        draw.rounded_rectangle([212, 272, 496, 748], radius=36, fill=fg)
        draw.rounded_rectangle([528, 272, 812, 748], radius=36, fill=fg)
        for y in (384, 468, 552, 636):
            draw.rounded_rectangle([268, y, 444, y + 26], radius=13, fill=(0, 0, 0, 0))
            draw.rounded_rectangle([580, y, 756, y + 26], radius=13, fill=(0, 0, 0, 0))
    elif style == "food":
        # Steaming bowl
        draw.pieslice([216, 430, 808, 860], start=0, end=180, fill=fg)
        draw.rounded_rectangle([372, 770, 652, 822], radius=24, fill=fg)
        for dx in (-110, 0, 110):
            draw.arc([cx + dx - 30, 232, cx + dx + 30, 392], start=250, end=110, fill=soft, width=30)
    elif style == "calendar":
        draw.rounded_rectangle([228, 272, 796, 788], radius=72, fill=fg)
        draw.rounded_rectangle([228, 272, 796, 412], radius=72, fill=soft)
        draw.rounded_rectangle([332, 196, 396, 324], radius=28, fill=fg)
        draw.rounded_rectangle([628, 196, 692, 324], radius=28, fill=fg)
        for row in range(2):
            for col in range(3):
                gx = 332 + col * 140
                gy = 478 + row * 124
                draw.rounded_rectangle([gx, gy, gx + 80, gy + 72], radius=18, fill=(0, 0, 0, 0))
    elif style == "calc":
        draw.rounded_rectangle([252, 200, 772, 824], radius=72, fill=fg)
        draw.rounded_rectangle([320, 272, 704, 412], radius=28, fill=(0, 0, 0, 0))
        for row in range(3):
            for col in range(3):
                bx = 328 + col * 132
                by = 472 + row * 108
                draw.rounded_rectangle([bx, by, bx + 92, by + 72], radius=20, fill=(0, 0, 0, 0))
    elif style == "fitness":
        # Dumbbell
        draw.rounded_rectangle([308, 476, 716, 548], radius=26, fill=fg)
        draw.rounded_rectangle([204, 344, 300, 680], radius=36, fill=fg)
        draw.rounded_rectangle([724, 344, 820, 680], radius=36, fill=fg)
        draw.rounded_rectangle([144, 404, 212, 620], radius=28, fill=soft)
        draw.rounded_rectangle([812, 404, 880, 620], radius=28, fill=soft)
    elif style == "shield":
        pts = [(cx, 192), (760, 288), (724, 580), (cx, 828), (300, 580), (264, 288)]
        draw.polygon(pts, fill=fg)
        # Keyhole cutout
        draw.ellipse([cx - 56, 406, cx + 56, 518], fill=(0, 0, 0, 0))
        draw.polygon([(cx - 34, 492), (cx + 34, 492), (cx + 50, 640), (cx - 50, 640)], fill=(0, 0, 0, 0))
    elif style == "monogram":
        ch = (title or "A").strip()[:1].upper() or "A"
        font = _load_bold_font(420)
        bbox = draw.textbbox((0, 0), ch, font=font)
        tw = bbox[2] - bbox[0]
        th = bbox[3] - bbox[1]
        draw.text((cx - tw / 2 - bbox[0], cy - th / 2 - bbox[1]), ch, font=font, fill=fg)
    else:
        # Classic sparkle fallback
        pts = [
            (512, 224), (588, 436), (800, 512), (588, 588),
            (512, 800), (436, 588), (224, 512), (436, 436),
        ]
        draw.polygon(pts, fill=fg)


def generate_smart_icon(
    out_png: Path,
    accent_hex: str = "#8B5CF6",
    title: str = "",
    prompt: str = "",
    icon_style: str = "auto",
) -> str:
    """Render a crisp 512x512 rounded squircle PNG icon matched to the wish theme."""
    out_png.parent.mkdir(parents=True, exist_ok=True)
    style = icon_style if icon_style and icon_style != "auto" else detect_icon_style(title, prompt)
    r, g, b = _hex_to_rgb(accent_hex)

    # Supersample at 1024 -> 512 for razor-sharp anti-aliased edges
    s = 1024
    # Build subtle vertical gradient canvas
    bg = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    grad = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grad)
    for y in range(s):
        t = y / (s - 1)
        # Brighter warm top, slightly deeper bottom
        rr = min(255, max(0, int(r * (1.16 - 0.28 * t))))
        gg = min(255, max(0, int(g * (1.16 - 0.28 * t))))
        bb = min(255, max(0, int(b * (1.16 - 0.28 * t))))
        gd.line([(0, y), (s, y)], fill=(rr, gg, bb, 255))

    mask = Image.new("L", (s, s), 0)
    md = ImageDraw.Draw(mask)
    md.rounded_rectangle([48, 48, s - 48, s - 48], radius=224, fill=255)
    bg.paste(grad, (0, 0), mask)

    # Draw subtle diagonal gloss highlight
    gloss = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    gld = ImageDraw.Draw(gloss)
    gld.ellipse([-120, -240, s + 120, 480], fill=(255, 255, 255, 42))
    bg.paste(Image.alpha_composite(bg, gloss), (0, 0), mask)

    # Soft inner rim border
    bd = ImageDraw.Draw(bg)
    bd.rounded_rectangle([62, 62, s - 62, s - 62], radius=210, outline=(255, 255, 255, 92), width=12)

    # Draw emblem on a transparent layer so cutouts punch cleanly to the gradient!
    emblem = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    ed = ImageDraw.Draw(emblem)
    _draw_emblem(ed, style, s, title)
    # Apply slight alpha cutout visibility by compositing directly
    # Note: (0,0,0,0) cutouts inside _draw_emblem erase emblem pixels so gradient shows cleanly through!
    bg = Image.alpha_composite(bg, emblem)

    final_img = bg.resize((512, 512), Image.Resampling.LANCZOS)
    final_img.save(out_png, format="PNG")
    return style
