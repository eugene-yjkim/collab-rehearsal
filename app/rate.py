"""적정 원고료는 AI가 아니라 이 공식으로 계산한다. AI는 결과를 설명만 한다.

기본 단가는 태그바이가 공개한 계산식이다. 공식 통계가 아니고, 태그바이도 근거 데이터는 밝히지 않았다.
"""

from dataclasses import dataclass

SOURCE = {"name": "태그바이 블로그, 2026년 4월", "url": "https://blog.tagby.io/influencer-marketing-unit-price/"}

# 태그바이 글에 나온 값
PUBLISHED = {
    "instagram_won_per_1k": 10_000,  # 팔로워 1천 명당 피드 게시물 1개
    "blog_won_per_1k": 20_000,       # 하루 방문자 1천 명당 글 1개
    "instagram_cash_from": 10_000,   # 팔로워가 이보다 적으면 제품 협찬 위주
}
# 출처를 찾지 못해 우리가 정한 값
ASSUMPTIONS = {
    "instagram_base_engagement": 0.03,  # 반응률이 이보다 높으면 더 부르고 낮으면 덜 부른다 (0.5~2배)
    "blog_cash_from": 1_000,            # 하루 방문자가 이보다 적으면 제품 협찬 위주
    "blog_spread": (0.8, 1.3),          # 블로그는 반응률을 모르니 앞뒤로 협상 폭을 둔다
}


@dataclass(frozen=True)
class Account:
    platform: str  # "instagram" 또는 "blog"
    followers: int = 0
    avg_likes: int = 0
    avg_comments: int = 0
    avg_saves: int = 0
    daily_visitors: int = 0


def _round(won: float) -> int:
    return int(round(won / 5_000) * 5_000)


def suggest(account: Account) -> dict:
    """원고료 범위와 근거. 제품 협찬만 권할 때는 low=high=0이고, 공식으로 나온 금액은 reference에 따로 담는다."""
    basis: list[str] = []
    engagement = None
    if account.platform == "instagram":
        size, unit, start = account.followers, PUBLISHED["instagram_won_per_1k"], PUBLISHED["instagram_cash_from"]
        if size <= 0:
            return _unknown("팔로워 수를 알아야 계산할 수 있어요.")
        reactions = account.avg_likes + account.avg_comments + account.avg_saves
        engagement = reactions / size
        boost = min(2.0, max(0.5, engagement / ASSUMPTIONS["instagram_base_engagement"]))
        base = size / 1_000 * unit
        low, high = sorted((base, base * boost))
        basis += [f"팔로워 {size:,}명 × 1천 명당 {unit:,}원 = {base:,.0f}원",
                  f"게시물당 반응 {reactions:,}개 (반응률 {engagement:.1%})라서 {boost:.1f}배까지 조정"]
        name = "팔로워"
    elif account.platform == "blog":
        size, unit, start = account.daily_visitors, PUBLISHED["blog_won_per_1k"], ASSUMPTIONS["blog_cash_from"]
        if size <= 0:
            return _unknown("하루 방문자 수를 알아야 계산할 수 있어요.")
        base = size / 1_000 * unit
        low, high = (base * x for x in ASSUMPTIONS["blog_spread"])
        basis.append(f"하루 방문자 {size:,}명 × 1천 명당 {unit:,}원 = {base:,.0f}원")
        name = "하루 방문자"
    else:
        raise ValueError(f"알 수 없는 플랫폼: {account.platform}")
    low = max(5_000, _round(low))
    high = max(low + 10_000, _round(high))
    product_only = size < start
    if product_only:
        basis.append(f"{name} {start:,}명 전에는 원고료보다 제품 협찬이 보통이에요")
    return {"low": 0 if product_only else low, "high": 0 if product_only else high, "product_only": product_only,
            "reference": {"low": low, "high": high}, "basis": basis, "engagement": engagement}


def _unknown(why: str) -> dict:
    return {"low": 0, "high": 0, "product_only": True, "reference": None, "basis": [why], "engagement": None}
