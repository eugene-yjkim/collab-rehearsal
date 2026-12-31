"""AI 매니저: 브랜드를 찾고, 브랜드마다 쓰기 → 5명에게 보이기 → 고치기를 스스로 반복한다.

무엇을 할지와 언제 멈출지는 이 코드가 정하고, 찾기·쓰기·판단만 AI가 한다. 보내는 일은 하지 않는다.
"""

import asyncio
import logging

import anthropic

from . import agents, rehearsal, scout

log = logging.getLogger("collab")
MAX_FIX = 2  # 모두 수락하지 않아도 두 번까지만 고친다


async def prepare(client, profile: dict, price: int, pick: dict, tell) -> None:
    """브랜드 한 곳의 제안서를 만든다. 고칠수록 좋아진다는 보장이 없어서 가장 좋은 판을 남긴다."""
    brand = pick["brand"]
    draft = await agents.pitch(client, profile, brand, price, "", pick["angle"])
    if not draft:
        return tell("failed")
    text, made_up, changes, versions = draft["text"], draft["made_up"], [], []
    for turn in range(MAX_FIX + 1):
        tell("reading", turn=turn, pitch=text)
        results = []
        async for r in rehearsal.rehearse(client, brand, profile, price, text, blanks=True):
            tell("reaction", turn=turn, **r)
            if r["ok"]:
                results.append(r)
        if not results:
            break
        yes = sum(r["decision"] == "수락" for r in results)
        versions.append({"turn": turn, "score": sum(rehearsal.SCORE[r["decision"]] for r in results) / len(results), "yes": yes, "all": len(results),
                         "pitch": text, "made_up": made_up, "changes": list(changes)})
        stuck = turn > 0 and versions[-1]["score"] <= versions[-2]["score"]  # 고쳐도 나아지지 않으면 더 돌리지 않는다
        if yes == len(results) or turn == MAX_FIX or stuck:
            break
        tell("fixing", turn=turn)
        fixed = await agents.revise(client, profile, brand, price, text, [r["fix"] for r in results if r["decision"] != "수락"])
        if not fixed:
            break
        text, made_up = fixed["text"], fixed["made_up"]
        changes += fixed["changes"]
    if not versions:
        return tell("failed")
    tell("done", price=price, first=versions[0]["yes"], **max(versions, key=lambda v: (v["score"], v["turn"])))


async def run(client, profile: dict, price: int, skip: list[str]):
    """하는 일을 하나씩 내보낸다. 화면을 닫으면 남은 AI 호출도 멈춘다."""
    picks: list[dict] = []
    try:
        async for step in scout.find(client, profile, skip):
            if step[0] == "query":
                yield {"type": "query", "text": step[1]}
            elif step[0] == "page":
                yield {"type": "page", "url": step[1], "title": step[2]}
            else:
                picks = step[1]
    except (anthropic.APIError, TypeError) as error:
        log.error("웹 찾기 실패: %s %s", type(error).__name__, str(error)[:200])
        yield {"type": "error", "text": "웹에서 찾다가 연결이 끊겼어요. 다시 시도해 주세요."}
        return
    if not picks:
        yield {"type": "error", "text": "어울리는 브랜드를 찾지 못했어요. 계정 소개에 다루는 제품을 더 적고 다시 시도해 주세요."}
        return
    yield {"type": "brands", "picks": picks}

    news: asyncio.Queue = asyncio.Queue()

    async def lane(i: int, pick: dict) -> None:
        def tell(kind: str, **data) -> None:
            news.put_nowait({"type": kind, "lane": i, **data})
        try:
            await prepare(client, profile, price, pick, tell)
        except Exception:  # 한 곳에서 문제가 나도 나머지 브랜드는 끝까지 간다
            log.exception("제안서 준비 실패")
            tell("failed")

    jobs = [asyncio.create_task(lane(i, pick)) for i, pick in enumerate(picks)]
    try:
        left = len(jobs)
        while left:
            event = await news.get()
            left -= event["type"] in ("done", "failed")
            yield event
    finally:
        for job in jobs:
            job.cancel()
    yield {"type": "end"}
