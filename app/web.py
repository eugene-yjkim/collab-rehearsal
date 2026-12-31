import base64
import binascii
import json
import logging
from pathlib import Path
from typing import Annotated, Literal

import anthropic
from fastapi import Depends, FastAPI, HTTPException, Response
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import AfterValidator, BaseModel, Field

from . import agents, manager, rehearsal, scout
from .brands import UNKNOWN, all_brands
from .rate import SOURCE, Account, suggest

HERE = Path(__file__).parent
logging.basicConfig(level=logging.INFO)
app = FastAPI(title="작은 계정 협찬 리허설")
Platform = Literal["instagram", "blog"]
Count = Annotated[int, Field(ge=0, le=100_000_000)]
Short = Annotated[str, Field(max_length=200)]
# 붙여넣은 자료에서 온 글은 지시문처럼 꾸미지 못하게 한 줄로 펴고 꺾쇠를 바꾼다
OneLine = Annotated[Short, AfterValidator(lambda t: " ".join(t.replace("<", "〈").replace(">", "〉").split()))]
BUSY = "AI가 잠깐 답하지 못했어요. 다시 눌러 주세요."


@app.middleware("http")
async def headers(request, call_next):
    response: Response = await call_next(request)
    response.headers["Content-Security-Policy"] = "default-src 'self'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


async def get_client():
    async with anthropic.AsyncAnthropic(timeout=90, max_retries=1) as client:
        yield client

Client = Annotated[anthropic.AsyncAnthropic, Depends(get_client)]


class Profile(BaseModel):
    platform: Platform
    followers: Count = 0
    avg_likes: Count = 0
    avg_comments: Count = 0
    avg_saves: Count = 0
    daily_visitors: Count = 0
    mood: Short = ""
    strengths: list[Short] = Field(default=[], max_length=3)
    fits: list[Short] = Field(default=[], max_length=3)
    cautions: list[Short] = Field(default=[], max_length=2)
    facts: list[Short] = Field(default=[], max_length=4)
    searches: list[Short] = Field(default=[], max_length=5)
    summary: Annotated[str, Field(max_length=300)] = ""


class Diagnose(BaseModel):
    platform: Platform
    images: list[Annotated[str, Field(max_length=4_000_000)]] = Field(default=[], max_length=3)
    notes: Annotated[str, Field(max_length=1500)] = ""


class RealBrand(BaseModel):
    """AI나 사용자가 찾은 진짜 브랜드. 서버에 저장하지 않으므로 요청마다 함께 받는다."""
    name: Annotated[OneLine, Field(min_length=1)]
    category: OneLine = ""
    product: OneLine = UNKNOWN
    size: OneLine = UNKNOWN
    budget: OneLine = UNKNOWN
    signal: OneLine = UNKNOWN
    tone: OneLine = UNKNOWN
    wants: OneLine = UNKNOWN
    scale: Literal["small", "big"] = "small"
    quotes: dict[Literal["product", "size", "budget", "signal", "contact", "tone", "wants"], OneLine] = {}


class ReadBrand(BaseModel):
    profile: Profile
    text: Annotated[str, Field(min_length=20, max_length=6000)]


class Deal(BaseModel):
    profile: Profile
    brand_id: Annotated[str, Field(max_length=40)] = ""
    brand: RealBrand | None = None  # 있으면 brand_id 대신 쓴다
    price: Annotated[int, Field(ge=0, le=10_000_000)] = 0


class PitchRequest(Deal):
    notes: Annotated[str, Field(max_length=800)] = ""
    angle: Annotated[str, Field(max_length=300)] = ""


class Rehearse(Deal):
    pitch: Annotated[str, Field(min_length=20, max_length=3000)]


def _brand(deal: Deal) -> dict:
    if deal.brand:
        return {**deal.brand.model_dump(), "real": True}
    brand = all_brands().get(deal.brand_id)
    if not brand:
        raise HTTPException(404, "모르는 브랜드예요.")
    return brand


def _jpeg(text: str) -> bytes:
    try:
        data = base64.b64decode(text, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(422, "사진을 읽지 못했어요.") from None
    if not data.startswith(b"\xff\xd8"):
        raise HTTPException(422, "사진은 JPEG로 바꿔서 보내야 해요.")
    return data


@app.post("/api/diagnose")
async def diagnose(request: Diagnose, client: Client) -> dict:
    if not request.images and len(request.notes.strip()) < 10:
        raise HTTPException(422, "계정 화면 캡처나 계정 소개를 넣어 주세요.")
    out = await agents.diagnose(client, request.platform, [_jpeg(i) for i in request.images], request.notes)
    if out is None:
        raise HTTPException(502, BUSY)
    return out  # 저장하지 않는다. 사진도 이 요청이 끝나면 버린다.


def _rate(profile: Profile) -> dict:
    return suggest(Account(profile.platform, profile.followers, profile.avg_likes, profile.avg_comments, profile.avg_saves, profile.daily_visitors))


@app.post("/api/rate")
def rate(profile: Profile) -> dict:
    return {**_rate(profile), "source": SOURCE}


@app.post("/api/match")
async def match(profile: Profile, client: Client, scale: Literal["small", "big"] = "small") -> dict:
    picks = await agents.match(client, profile.model_dump(), scale)
    if picks is None:
        raise HTTPException(502, BUSY)
    return {"picks": picks}


@app.post("/api/brand")
async def read_brand(request: ReadBrand, client: Client) -> dict:
    """붙여넣은 자료에서 진짜 브랜드를 읽는다. 자료도 결과도 서버에 남기지 않는다."""
    out = await scout.read_brand(client, request.profile.model_dump(), request.text)
    if out is None:
        raise HTTPException(502, BUSY)
    return out


@app.post("/api/pitch")
async def pitch(request: PitchRequest, client: Client) -> dict:
    out = await agents.pitch(client, request.profile.model_dump(), _brand(request), request.price, request.notes, request.angle)
    if out is None:
        raise HTTPException(502, BUSY)
    return out


class Revise(Deal):
    pitch: Annotated[str, Field(min_length=20, max_length=3000)]
    fixes: list[Annotated[str, Field(max_length=200)]] = Field(min_length=1, max_length=5)


@app.post("/api/revise")
async def revise(request: Revise, client: Client) -> dict:
    out = await agents.revise(client, request.profile.model_dump(), _brand(request), request.price, request.pitch, request.fixes)
    if out is None:
        raise HTTPException(502, BUSY)
    return out


@app.get("/api/brands")
def brands() -> dict:
    return {"brands": list(all_brands().values()), "fictional": True}


@app.get("/api/panel")
def panel() -> dict:
    return {"marketers": rehearsal.panel()}


@app.post("/api/rehearse")
async def rehearse(request: Rehearse) -> StreamingResponse:
    brand = _brand(request)

    async def lines():
        async with anthropic.AsyncAnthropic(timeout=90, max_retries=1) as client:
            async for result in rehearsal.rehearse(client, brand, request.profile.model_dump(), request.price, request.pitch):
                yield json.dumps(result, ensure_ascii=False) + "\n"

    return StreamingResponse(lines(), media_type="application/x-ndjson")


class Manage(BaseModel):
    profile: Profile
    skip: list[Annotated[str, Field(max_length=500, pattern=r"^https?://[^\s]+$")]] = Field(default=[], max_length=12)


@app.post("/api/manager")
async def run_manager(request: Manage) -> StreamingResponse:
    """브랜드 찾기부터 제안서 고치기까지 한 번에. 진행 상황을 한 줄에 하나씩 보낸다."""
    profile = request.profile
    if not (profile.daily_visitors if profile.platform == "blog" else profile.followers):
        raise HTTPException(422, "계정 숫자를 먼저 확인해 주세요.")  # 숫자를 모른 채 비싼 일을 시작하지 않는다

    async def lines():
        # 담당자 15명이 한꺼번에 읽을 수 있어서 잠깐 막히면 더 기다렸다가 다시 부른다
        async with anthropic.AsyncAnthropic(timeout=120, max_retries=4) as client:
            async for event in manager.run(client, profile.model_dump(), _rate(profile)["low"], request.skip):
                yield json.dumps(event, ensure_ascii=False) + "\n"

    return StreamingResponse(lines(), media_type="application/x-ndjson")


@app.get("/")
def home() -> FileResponse:
    return FileResponse(HERE / "static" / "index.html")


app.mount("/static", StaticFiles(directory=HERE / "static"), name="static")
