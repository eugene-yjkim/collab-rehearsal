"""브랜드 자료. scale이 "big"이면 큰 브랜드이고, 없으면 작은 브랜드다."""

import json
from functools import cache
from pathlib import Path

UNKNOWN = "모름"
FILE = Path(__file__).parent.parent / "data" / "brands.json"


@cache
def all_brands() -> dict[str, dict]:
    return {b["id"]: b for b in json.loads(FILE.read_text())["brands"]}


def brands_of(scale: str) -> dict[str, dict]:
    return {k: b for k, b in all_brands().items() if b.get("scale", "small") == scale}


def is_big(brand: dict) -> bool:
    return brand.get("scale") == "big"


def is_real(brand: dict) -> bool:
    """AI가 웹에서 찾았거나 사용자가 자료를 붙여넣은 진짜 브랜드. 모르는 것이 남아 있을 수 있다."""
    return bool(brand.get("real"))


def _describe_real(brand: dict) -> str:
    quotes = [q for key, q in brand["quotes"].items() if key != "contact"]  # 연락처는 글쓰기와 리허설에 필요 없다
    guess = lambda key: brand[key] if brand[key] == UNKNOWN else f"{brand[key]} (추측)"
    return "\n".join([
        f"브랜드: {brand['name']} ({brand['category'] or UNKNOWN})",
        f"제품: {brand['product']}",
        f"규모: {brand['size']}",
        f"광고를 원한다는 신호: {brand['signal']}",
        f"좋아하는 분위기: {guess('tone')}",
        f"원하는 콘텐츠: {guess('wants')}",
        f"협찬 예산: {brand['budget']}",
        *([f"공개 자료에 있던 문장: {' / '.join(quotes)}"] if quotes else []),
    ])


def describe(brand: dict) -> str:
    if is_real(brand):
        return _describe_real(brand)
    return "\n".join([
        f"브랜드: {brand['name']} ({brand['category']})",
        f"제품: {brand['product']}",
        f"규모: {brand['size']}",
        f"좋아하는 분위기: {brand['tone']}",
        f"원하는 콘텐츠: {brand['wants']}",
        f"협찬 예산: {brand['budget']}",
    ])
