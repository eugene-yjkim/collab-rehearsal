"""적정 단가는 AI가 아니라 이 공식으로 계산한다. AI는 결과를 설명만 한다.

아래 기준값은 임시 가정이다. 출처를 확인한 값으로 바꾸기 전까지 화면에 '가정'이라고 표시한다.
"""

from dataclasses import dataclass

ASSUMPTIONS = {
    "instagram_won_per_1k": 10_000,   # 팔로워 1천 명당 게시물 1개 기본 단가
    "instagram_base_engagement": 0.03,  # 이 반응률일 때 기본 단가 그대로
    "instagram_cash_from": 1_000,      # 이보다 적으면 제품 제공 위주로 제안
    "blog_won_per_visitor": 100,       # 하루 방문자 1명당
    "blog_cash_from": 300,             # 하루 방문자가 이보다 적으면 제품 제공 위주
    "floor": 30_000,                   # 원고료를 부를 때 최소 금액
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


def suggest(account: Account, a: dict = ASSUMPTIONS) -> dict:
    """원고료 범위와 근거를 돌려준다. 제품 제공만 권하는 경우 low=high=0."""
    basis: list[str] = []
    if account.platform == "instagram":
        if account.followers <= 0:
            return {"low": 0, "high": 0, "product_only": True, "basis": ["팔로워 수를 알아야 계산할 수 있어요."], "engagement": None}
        reactions = account.avg_likes + account.avg_comments + account.avg_saves
        engagement = reactions / account.followers
        boost = min(2.0, max(0.5, engagement / a["instagram_base_engagement"]))
        base = account.followers / 1_000 * a["instagram_won_per_1k"] * boost
        basis.append(f"팔로워 {account.followers:,}명, 게시물당 반응 {reactions:,}개 (반응률 {engagement:.1%})")
        basis.append(f"반응률이 기준 {a['instagram_base_engagement']:.0%}의 {boost:.1f}배라 단가에 {boost:.1f}배를 곱함")
        product_only = account.followers < a["instagram_cash_from"]
        if product_only:
            basis.append(f"팔로워 {a['instagram_cash_from']:,}명 전에는 제품 제공으로 시작하는 게 현실적이에요")
    elif account.platform == "blog":
        engagement = None
        if account.daily_visitors <= 0:
            return {"low": 0, "high": 0, "product_only": True, "basis": ["하루 방문자 수를 알아야 계산할 수 있어요."], "engagement": None}
        base = account.daily_visitors * a["blog_won_per_visitor"]
        basis.append(f"하루 방문자 {account.daily_visitors:,}명")
        product_only = account.daily_visitors < a["blog_cash_from"]
        if product_only:
            basis.append(f"하루 방문자 {a['blog_cash_from']:,}명 전에는 제품 제공으로 시작하는 게 현실적이에요")
    else:
        raise ValueError(f"알 수 없는 플랫폼: {account.platform}")
    if product_only:
        return {"low": 0, "high": 0, "product_only": True, "basis": basis, "engagement": engagement}
    low = max(a["floor"], _round(base * 0.8))
    high = max(low + 10_000, _round(base * 1.3))
    return {"low": low, "high": high, "product_only": False, "basis": basis, "engagement": engagement}
