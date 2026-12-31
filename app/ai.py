"""Claude 호출을 한곳에 모은다. 실패하면 None을 돌려주고, 화면은 그 단계를 건너뛰거나 다시 시도하게 한다."""

import base64
import json
import logging

import anthropic

MODEL = "claude-opus-5-5"
log = logging.getLogger("collab")


def image_block(jpeg: bytes) -> dict:
    return {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": base64.b64encode(jpeg).decode()}}


async def ask(client: anthropic.AsyncAnthropic, system: str, content: list | str, schema: dict | None = None,
              max_tokens: int = 6000, effort: str = "low") -> dict | str | None:
    """schema가 있으면 JSON 객체를, 없으면 글을 돌려준다."""
    config: dict = {"effort": effort}
    if schema:
        config["format"] = {"type": "json_schema", "schema": schema}
    try:
        response = await client.beta.messages.create(
            model=MODEL,
            max_tokens=max_tokens,
            system=system,
            messages=[{"role": "user", "content": content}],
            output_config=config,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
    except (anthropic.APIError, TypeError) as error:  # TypeError: 로그인 정보가 없을 때
        log.error("Claude 호출 실패: %s %s", type(error).__name__, str(error)[:200])
        return None
    if response.stop_reason != "end_turn":
        log.warning("Claude가 끝까지 답하지 않음: %s", response.stop_reason)
        return None
    text = "".join(block.text for block in response.content if block.type == "text").strip()
    if not schema:
        return text
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        log.error("JSON이 아님: %s", text[:200])
        return None


# 검색과 읽기 모두 Anthropic 서버에서 실행된다. 읽기 도구는 robots.txt가 막은 페이지를 열지 않는다.
# direct로 부르면 페이지 원문이 응답에 함께 와서, AI가 옮긴 근거 문장을 코드로 대조할 수 있다.
_WEB = [
    {"type": "web_search_20260318", "name": "web_search", "max_uses": 3, "allowed_callers": ["direct"],
     "user_location": {"type": "approximate", "country": "KR", "timezone": "Asia/Seoul"}},
    {"type": "web_fetch_20260318", "name": "web_fetch", "max_uses": 7, "max_content_tokens": 3000, "allowed_callers": ["direct"]},
]


async def browse(client: anthropic.AsyncAnthropic, system: str, content: str):
    """웹을 찾아보며 하는 일을 하나씩 내보낸다: ("query", 검색어), ("page", 주소, 제목, 원문), 마지막에 ("answer", 글)."""
    messages: list = [{"role": "user", "content": content}]
    text = ""
    for _ in range(3):  # 오래 걸리면 서버가 잠깐 멈추고(pause_turn) 이어 달라고 한다
        async with client.beta.messages.stream(
            model=MODEL, max_tokens=8000, system=system, messages=messages, tools=_WEB,
            cache_control={"type": "ephemeral"}, output_config={"effort": "low"}, betas=["server-side-fallback-2026-07-01"], fallbacks="default",
        ) as stream:
            async for event in stream:
                if event.type != "content_block_stop":
                    continue
                block = event.content_block
                if block.type == "server_tool_use" and block.name == "web_search":
                    yield "query", str(block.input.get("query", ""))
                elif block.type == "web_fetch_tool_result" and block.content.type == "web_fetch_result":
                    page = block.content.content
                    if page.source.type == "text":
                        yield "page", block.content.url, page.title or "", page.source.data
            response = await stream.get_final_message()
        text += "".join(b.text for b in response.content if b.type == "text")
        if response.stop_reason != "pause_turn":
            break
        messages.append({"role": "assistant", "content": response.content})
    used = response.usage
    log.info("웹 찾기: %s, 입력 %s (캐시 쓰기 %s, 읽기 %s) 출력 %s", response.stop_reason, used.input_tokens,
             used.cache_creation_input_tokens, used.cache_read_input_tokens, used.output_tokens)
    yield "answer", text
