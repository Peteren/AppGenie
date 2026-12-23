from __future__ import annotations

import httpx
from fastapi import Request
from fastapi.responses import Response, StreamingResponse

HOP_BY_HOP = {
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailers",
    "transfer-encoding",
    "upgrade",
    "host",
    "date",
    "server",
}

# Shared persistent async client for fast proxying
_client: httpx.AsyncClient | None = None


def get_proxy_client() -> httpx.AsyncClient:
    global _client
    if _client is None or _client.is_closed:
        _client = httpx.AsyncClient(
            timeout=httpx.Timeout(connect=5.0, read=None, write=30.0, pool=10.0),
            follow_redirects=False,
        )
    return _client


async def close_proxy_client() -> None:
    global _client
    if _client is not None and not _client.is_closed:
        await _client.aclose()
        _client = None


async def proxy_http_request(request: Request, target_port: int, override_path: str | None = None) -> Response:
    client = get_proxy_client()
    path = override_path if override_path is not None else request.url.path
    query = request.url.query
    target_url = f"http://127.0.0.1:{target_port}{path}"
    if query:
        target_url = f"{target_url}?{query}"

    headers = {
        k: v
        for k, v in request.headers.items()
        if k.lower() not in HOP_BY_HOP
    }
    headers["host"] = f"127.0.0.1:{target_port}"

    body = await request.body()

    try:
        req = client.build_request(
            method=request.method,
            url=target_url,
            headers=headers,
            content=body if body else None,
        )
        upstream = await client.send(req, stream=True)
    except Exception as e:
        return Response(
            content=f"目标工具服务（端口 {target_port}）未响应：{e}".encode("utf-8"),
            status_code=502,
            media_type="text/plain; charset=utf-8",
        )

    resp_headers = {
        k: v
        for k, v in upstream.headers.items()
        if k.lower() not in HOP_BY_HOP and k.lower() != "content-length"
    }
    # Preserve content-length for non-streaming responses (especially audio range requests!)
    if "content-length" in upstream.headers and "text/event-stream" not in upstream.headers.get("content-type", ""):
        resp_headers["content-length"] = upstream.headers["content-length"]

    async def _iter_bytes():
        try:
            async for chunk in upstream.aiter_raw():
                yield chunk
        finally:
            await upstream.aclose()

    return StreamingResponse(
        _iter_bytes(),
        status_code=upstream.status_code,
        headers=resp_headers,
    )
