import json
from functools import cache
from pathlib import Path

FILE = Path(__file__).parent.parent / "data" / "brands.json"


@cache
def all_brands() -> dict[str, dict]:
    return {b["id"]: b for b in json.loads(FILE.read_text())["brands"]}


def describe(brand: dict) -> str:
    return "\n".join([
        f"브랜드: {brand['name']} ({brand['category']})",
        f"제품: {brand['product']}",
        f"규모: {brand['size']}",
        f"좋아하는 분위기: {brand['tone']}",
        f"원하는 콘텐츠: {brand['wants']}",
        f"협찬 예산: {brand['budget']}",
    ])
