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
