from __future__ import annotations

import io
import re
import shutil
import socket
import subprocess
import sys
import time
from typing import List

import psutil
import qrcode

_TS_CACHE: tuple[float, str] = (0.0, "")
_TS_URL_RE = re.compile(r"https://[a-z0-9.-]+\.ts\.net(?::\d+)?", re.I)


def get_tailscale_serve_url() -> str:
    """Detect an active `tailscale serve` HTTPS URL pointing to local port 9000 (cached 15s)."""
    global _TS_CACHE
    now = time.monotonic()
    if (now - _TS_CACHE[0]) < 15.0:
        return _TS_CACHE[1]

    exe = shutil.which("tailscale")
    if not exe and sys.platform == "win32":
        cand = r"C:\Program Files\Tailscale\tailscale.exe"
        import os
        if os.path.isfile(cand):
            exe = cand
    if not exe:
        _TS_CACHE = (now, "")
        return ""

    url = ""
    try:
        flags = subprocess.CREATE_NO_WINDOW if sys.platform == "win32" else 0
        out = subprocess.check_output(
            [exe, "serve", "status"],
            stderr=subprocess.DEVNULL,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=2.5,
            creationflags=flags,
        )
        m = _TS_URL_RE.search(out)
        if m:
            url = m.group(0).rstrip("/")
    except Exception:
        url = ""

    _TS_CACHE = (now, url)
    return url


def get_lan_ips() -> List[str]:
    """Return sorted list of non-loopback IPv4 addresses, with primary route IP first."""
    candidates: List[str] = []

    # 1. Primary outbound interface via UDP connect trick (no packets sent)
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(0.3)
        s.connect(("8.8.8.8", 80))
        primary = s.getsockname()[0]
        s.close()
        if primary and not primary.startswith("127.") and not primary.startswith("169.254."):
            candidates.append(primary)
    except Exception:
        pass

    # 2. All active IPv4 interfaces via psutil
    try:
        stats = psutil.net_if_stats()
        addrs = psutil.net_if_addrs()
        for iface, iface_addrs in addrs.items():
            st = stats.get(iface)
            if st and not st.isup:
                continue
            for addr in iface_addrs:
                if addr.family == socket.AF_INET:
                    ip = addr.address
                    if (
                        ip
                        and not ip.startswith("127.")
                        and not ip.startswith("169.254.")
                        and ip not in candidates
                    ):
                        candidates.append(ip)
    except Exception:
        pass

    if not candidates:
        candidates.append("127.0.0.1")
    return candidates


def is_hyperv_nat_ip(ip: str) -> bool:
    """Detect common Hyper-V Default Switch NAT subnet (172.16.0.0 - 172.31.255.255)."""
    parts = ip.split(".")
    if len(parts) == 4 and parts[0] == "172":
        try:
            second = int(parts[1])
            return 16 <= second <= 31
        except ValueError:
            return False
    return False


def get_preferred_ip(saved_ip: str = "") -> str:
    if saved_ip and saved_ip.strip():
        return saved_ip.strip()
    ips = get_lan_ips()
    return ips[0] if ips else "127.0.0.1"


def generate_qr_png(text: str, box_size: int = 8, border: int = 2) -> bytes:
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=box_size,
        border=border,
    )
    qr.add_data(text)
    qr.make(fit=True)
    img = qr.make_image(fill_color="#1F1D1A", back_color="#FCFAF6")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()
