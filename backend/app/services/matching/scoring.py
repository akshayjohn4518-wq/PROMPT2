"""Deterministic, explainable compatibility scoring for a lost/found report pair.

Every component returns a 0-100 score plus human-readable evidence. The final score is a
compatibility heuristic, NOT a calibrated probability:

    final = visual*0.35 + description*0.30 + location*0.20 + time*0.15
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass, field
from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal

from app.schemas.analysis import Confidence, ImageAnalysis, ImageQuality

ALGORITHM_VERSION = "match-v1"
WEIGHTS = {"visual": 0.35, "description": 0.30, "location": 0.20, "time": 0.15}
# Share of the description score taken from Gemini's semantic comparison when available.
AI_DESCRIPTION_SHARE = 0.6


@dataclass
class Component:
    score: float
    reasons: list[str] = field(default_factory=list)
    conflicts: list[str] = field(default_factory=list)
    notes: list[str] = field(default_factory=list)
    details: dict = field(default_factory=dict)


def r1(x: float) -> float:
    return round(max(0.0, min(100.0, x)), 1)


def final_score(visual: float, description: float, location: float, time: float) -> float:
    """Exact weighted sum (decimal arithmetic), rounded half-up to one decimal."""
    parts = {"visual": visual, "description": description, "location": location, "time": time}
    total = sum(Decimal(str(parts[k])) * Decimal(str(w)) for k, w in WEIGHTS.items())
    return float(total.quantize(Decimal("0.1"), rounding=ROUND_HALF_UP))


def classify(score: float, strong: float = 80, possible: float = 60) -> str:
    if score >= strong:
        return "strong"
    if score >= possible:
        return "possible"
    return "low"


# ======================================================================= text helpers
STOPWORDS = set(
    """a an the and or but of in on at to for with without from by near is was were it its
    this that these those my our your his her their i we you he she they me us them be been
    has have had do does did not no very some any all one two three small large big little
    lost found left item thing color colour coloured colored also just which who what when where
    there here about around inside outside into onto over under then than like looks look
    appears appear seems seem has have side front back top bottom piece""".split()
)

SYNONYMS = {
    "rucksack": "backpack", "bagpack": "backpack", "knapsack": "backpack", "daypack": "backpack",
    "cellphone": "phone", "smartphone": "phone", "mobile": "phone", "iphone": "phone",
    "earbud": "earphone", "earbuds": "earphone", "earpods": "earphone", "airpods": "earphone",
    "headphone": "headphones", "headset": "headphones",
    "spectacles": "glasses", "eyeglasses": "glasses", "sunglasses": "glasses",
    "flask": "bottle", "tumbler": "bottle", "thermos": "bottle",
    "billfold": "wallet", "notecase": "wallet", "bifold": "wallet", "trifold": "wallet",
    "keyring": "keychain", "keytag": "keychain", "fob": "keychain",
    "laptop": "laptop", "notebook": "notebook", "jacket": "jacket", "coat": "jacket",
    "hoodie": "sweatshirt", "sweater": "sweatshirt", "jumper": "sweatshirt",
    "tote": "bag", "handbag": "bag", "purse": "bag", "satchel": "bag",
    "torn": "tear", "ripped": "tear", "rip": "tear", "tears": "tear",
    "scratched": "scratch", "scratches": "scratch", "dented": "dent", "dents": "dent",
    "scuffed": "scuff", "scuffs": "scuff", "cracked": "crack", "cracks": "crack",
    "carabiner": "carabiner", "karabiner": "carabiner", "clip": "clip",
    "zip": "zipper", "zips": "zipper", "zippers": "zipper",
    "patch": "patch", "logo": "logo", "sticker": "sticker", "stickers": "sticker",
    "leather": "leather", "nylon": "nylon", "polyester": "polyester",
    "steel": "metal", "stainless": "metal", "aluminium": "metal", "aluminum": "metal", "metallic": "metal",
}

COLOR_FAMILIES = {
    "black": "black", "jet": "black", "charcoal": "grey",
    "white": "white", "ivory": "white", "cream": "beige", "offwhite": "white",
    "grey": "grey", "gray": "grey", "silver": "grey", "graphite": "grey", "slate": "grey",
    "blue": "blue", "navy": "blue", "cobalt": "blue", "azure": "blue", "royal": "blue",
    "sky": "blue", "teal": "green", "turquoise": "blue", "cyan": "blue", "indigo": "blue",
    "red": "red", "maroon": "red", "burgundy": "red", "crimson": "red", "scarlet": "red", "wine": "red",
    "green": "green", "olive": "green", "lime": "green", "emerald": "green", "mint": "green", "khaki": "beige",
    "yellow": "yellow", "gold": "yellow", "golden": "yellow", "mustard": "yellow",
    "orange": "orange", "amber": "orange", "coral": "orange",
    "brown": "brown", "tan": "brown", "chocolate": "brown", "camel": "brown", "cognac": "brown", "beige": "beige",
    "pink": "pink", "magenta": "pink", "rose": "pink", "fuchsia": "pink",
    "purple": "purple", "violet": "purple", "lavender": "purple", "lilac": "purple", "plum": "purple",
}
COLOR_WORDS = set(COLOR_FAMILIES)

_WORD = re.compile(r"[a-z0-9]+")


def _stem(word: str) -> str:
    if word in SYNONYMS:
        return SYNONYMS[word]
    if len(word) > 4 and word.endswith("ies"):
        word = word[:-3] + "y"
    elif len(word) > 3 and word.endswith("es") and word[-3] in "sxz":
        word = word[:-2]
    elif len(word) > 3 and word.endswith("s") and not word.endswith("ss"):
        word = word[:-1]
    return SYNONYMS.get(word, word)


def tokens(text: str | None, *, keep_colors: bool = True) -> set[str]:
    if not text:
        return set()
    out = set()
    for w in _WORD.findall(text.lower()):
        if w in STOPWORDS or len(w) < 2:
            continue
        if not keep_colors and w in COLOR_WORDS:
            continue
        out.add(_stem(w))
    return out


def overlap(a: set[str], b: set[str]) -> float:
    """Containment of the smaller set in the larger (0-1). Good for short phrases."""
    if not a or not b:
        return 0.0
    return len(a & b) / min(len(a), len(b))


def dice(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    return 2 * len(a & b) / (len(a) + len(b))


def color_families(text: str | None) -> set[str]:
    return {COLOR_FAMILIES[w] for w in _WORD.findall((text or "").lower()) if w in COLOR_FAMILIES}


def norm(text: str | None) -> str:
    return " ".join(_WORD.findall((text or "").lower()))


# ======================================================================= category
# Pairs of categories that legitimately describe the same physical item.
RELATED_CATEGORIES = {
    frozenset({"Electronics", "Accessories"}),  # smartwatch, earphones, chargers
    frozenset({"Bags", "Accessories"}),  # wallets, pouches, small cases
    frozenset({"Clothing", "Accessories"}),  # scarves, caps, gloves, belts
    frozenset({"Documents", "Accessories"}),  # card holders, ID wallets
    frozenset({"Documents", "Books"}),  # notebooks, diaries
}


def category_relation(
    lost_cat: str, found_cat: str, lost_ai: ImageAnalysis | None, found_ai: ImageAnalysis | None
) -> str | None:
    """How the two categories relate; None means incompatible (the pair is not compared)."""
    if lost_cat == found_cat:
        return "same"
    if frozenset({lost_cat, found_cat}) in RELATED_CATEGORIES:
        return "related"
    ai_cats = {
        "lost": lost_ai.category.value if lost_ai and lost_ai.category else None,
        "found": found_ai.category.value if found_ai and found_ai.category else None,
    }
    if ai_cats["found"] == lost_cat or ai_cats["lost"] == found_cat:
        return "photo_category"
    if "Other" in (lost_cat, found_cat):
        return "other"
    return None


# ======================================================================= visual
def _trusted(a: ImageAnalysis) -> bool:
    return a.item_clearly_visible and a.confidence != Confidence.low and a.image_quality != ImageQuality.poor


def _feature_matches(fa: list[str], fb: list[str]) -> list[tuple[str, str, float]]:
    out = []
    used = set()
    for x in fa:
        tx = tokens(x, keep_colors=True)
        best, best_y = 0.0, None
        for y in fb:
            if y in used:
                continue
            s = overlap(tx, tokens(y, keep_colors=True))
            if s > best:
                best, best_y = s, y
        if best_y is not None and best >= 0.5:
            used.add(best_y)
            out.append((x, best_y, best))
    return out


def visual_compatibility(
    lost_ai: ImageAnalysis | None,
    found_ai: ImageAnalysis | None,
    lost_text: str,
    found_text: str,
) -> Component:
    if lost_ai and found_ai:
        return _visual_both(lost_ai, found_ai)
    if lost_ai or found_ai:
        ai = lost_ai or found_ai
        other_text = found_text if lost_ai else lost_text
        side = "lost" if lost_ai else "found"
        return _visual_cross(ai, other_text, side)
    return Component(
        0.0,
        notes=["Neither report has an analysed photo, so visual compatibility could not be assessed."],
        details={"mode": "none"},
    )


def _visual_both(a: ImageAnalysis, b: ImageAnalysis) -> Component:
    c = Component(0.0, details={"mode": "photo_vs_photo"})
    pts: dict[str, float] = {}
    penalty = 0.0

    # Object type (25)
    ta, tb = tokens(a.object_type, keep_colors=False), tokens(b.object_type, keep_colors=False)
    obj = overlap(ta, tb)
    object_mismatch = bool(ta and tb and obj == 0)
    pts["object_type"] = 25 * obj
    if obj >= 0.5:
        c.reasons.append(f"Both photos show a {b.object_type or a.object_type}.")
    elif object_mismatch:
        c.conflicts.append(f"Photos show different kinds of object: '{a.object_type}' vs '{b.object_type}'.")

    # Colors (15 primary + 5 secondary)
    fa, fb = color_families(a.primary_color), color_families(b.primary_color)
    if a.primary_color and b.primary_color:
        if norm(a.primary_color) == norm(b.primary_color):
            pts["primary_color"] = 15
            c.reasons.append(f"Same main color in both photos ({a.primary_color}).")
        elif fa & fb:
            pts["primary_color"] = 12
            c.reasons.append(f"Similar main colors ({a.primary_color} / {b.primary_color}).")
        elif fa and fb:
            pts["primary_color"] = 0
            penalty += 15
            c.conflicts.append(f"Different main colors: {a.primary_color} vs {b.primary_color}.")
    sa = set().union(*(color_families(x) for x in a.secondary_colors)) if a.secondary_colors else set()
    sb = set().union(*(color_families(x) for x in b.secondary_colors)) if b.secondary_colors else set()
    if sa and sb:
        shared = sa & sb
        pts["secondary_colors"] = 5 * len(shared) / min(len(sa), len(sb))
        if shared:
            c.reasons.append(f"Shared secondary colors: {', '.join(sorted(shared))}.")

    # Brand (15 / conflict -25)
    ba, bb = norm(a.brand_if_visibly_identifiable), norm(b.brand_if_visibly_identifiable)
    if ba and bb:
        if ba == bb or ba in bb or bb in ba:
            pts["brand"] = 15
            c.reasons.append(f"Same visible brand: {b.brand_if_visibly_identifiable}.")
        else:
            penalty += 25
            c.conflicts.append(
                f"Different visible brands: {a.brand_if_visibly_identifiable} vs {b.brand_if_visibly_identifiable}."
            )
    elif ba or bb:
        c.notes.append("A brand is visible in only one photo.")

    # Visible text (10)
    texts_a = {norm(t) for t in a.visible_text if len(norm(t)) >= 3}
    texts_b = {norm(t) for t in b.visible_text if len(norm(t)) >= 3}
    shared_text = {t for t in texts_a if any(t == u or t in u or u in t for u in texts_b)}
    if shared_text:
        pts["visible_text"] = 10
        c.reasons.append(f"Same legible text in both photos: {', '.join(sorted(shared_text))}.")

    # Material (8 / conflict -5)
    ma, mb = tokens(a.material, keep_colors=False), tokens(b.material, keep_colors=False)
    if ma and mb:
        if overlap(ma, mb) >= 0.5:
            pts["material"] = 8
            c.reasons.append(f"Same apparent material ({b.material}).")
        else:
            penalty += 5
            c.conflicts.append(f"Materials look different: {a.material} vs {b.material}.")

    # Shape and design (7)
    pts["shape_and_design"] = 7 * dice(tokens(a.shape_and_design), tokens(b.shape_and_design)) * 2
    pts["shape_and_design"] = min(7.0, pts["shape_and_design"])

    # Distinctive features (up to 20) — weighted most because they set items apart.
    feats = _feature_matches(a.distinctive_visible_features, b.distinctive_visible_features)
    if feats:
        pts["distinctive_features"] = min(20.0, sum(12 * s for _, _, s in feats))
        for x, y, _ in feats[:4]:
            c.reasons.append(f"Shared distinctive feature: '{x}' ~ '{y}'.")

    # Damage / condition (10)
    dmg = _feature_matches(a.visible_damage_or_condition, b.visible_damage_or_condition)
    if dmg:
        pts["damage"] = min(10.0, sum(8 * s for _, _, s in dmg))
        for x, y, _ in dmg[:2]:
            c.reasons.append(f"Similar visible damage/condition: '{x}' ~ '{y}'.")

    raw = sum(pts.values())
    non_color = raw - pts.get("primary_color", 0) - pts.get("secondary_colors", 0)
    score = raw - penalty
    if object_mismatch:
        score = min(score, 15)
    # A shared color alone must never produce a high visual score.
    if non_color < 10:
        score = min(score, 30)
        if raw > 0:
            c.notes.append("Visual overlap is mostly color, which is weak evidence on its own.")
    factor = 1.0 if (_trusted(a) and _trusted(b)) else 0.75
    if factor < 1:
        c.notes.append("At least one photo is unclear or low-confidence; visual evidence weighted down.")
    c.score = r1(score * factor)
    c.details.update(points={k: round(v, 1) for k, v in pts.items()}, penalty=penalty, trust_factor=factor)
    return c


def _visual_cross(ai: ImageAnalysis, other_text: str, side: str) -> Component:
    """Only one report has an analysed photo: compare its visible traits to the other's text."""
    other = "found" if side == "lost" else "lost"
    c = Component(0.0, details={"mode": f"{side}_photo_vs_{other}_description"})
    t = tokens(other_text)
    text_colors = color_families(other_text)
    pts: dict[str, float] = {}
    penalty = 0.0

    obj = overlap(tokens(ai.object_type, keep_colors=False), t)
    pts["object_type"] = 30 * obj
    if obj >= 0.5:
        c.reasons.append(f"The {other} report's description matches the {ai.object_type} in the {side} photo.")

    photo_colors = color_families(ai.primary_color).union(*(color_families(x) for x in ai.secondary_colors))
    if color_families(ai.primary_color) & text_colors:
        pts["primary_color"] = 15
        c.reasons.append(f"The description mentions the photo's main color ({ai.primary_color}).")
    elif text_colors and photo_colors and not (text_colors & photo_colors):
        penalty += 15
        c.conflicts.append(
            f"The {other} description's colors ({', '.join(sorted(text_colors))}) do not appear in the {side} photo."
        )

    brand = norm(ai.brand_if_visibly_identifiable)
    if brand and brand in norm(other_text):
        pts["brand"] = 15
        c.reasons.append(f"The description names the brand visible in the photo ({ai.brand_if_visibly_identifiable}).")

    if ai.material and overlap(tokens(ai.material, keep_colors=False), t) >= 0.5:
        pts["material"] = 10
        c.reasons.append(f"The description mentions the photo's material ({ai.material}).")

    feat_hits = [f for f in ai.distinctive_visible_features if overlap(tokens(f), t) >= 0.5]
    if feat_hits:
        pts["distinctive_features"] = min(20.0, 12.0 * len(feat_hits))
        for f in feat_hits[:3]:
            c.reasons.append(f"The description mentions a feature visible in the photo: '{f}'.")
    dmg_hits = [d for d in ai.visible_damage_or_condition if overlap(tokens(d), t) >= 0.5]
    if dmg_hits:
        pts["damage"] = 10
        c.reasons.append(f"The description mentions visible damage/condition: '{dmg_hits[0]}'.")

    raw = sum(pts.values())
    non_color = raw - pts.get("primary_color", 0)
    score = raw - penalty
    if non_color < 10:
        score = min(score, 30)
    factor = 0.8 * (1.0 if _trusted(ai) else 0.75)
    c.notes.append(f"Only the {side} report has an analysed photo; it was compared with the {other} report's text.")
    c.score = r1(score * factor)
    c.details.update(points={k: round(v, 1) for k, v in pts.items()}, penalty=penalty, trust_factor=factor)
    return c


# ======================================================================= description
def description_compatibility(lost: dict, found: dict, relation: str) -> Component:
    c = Component(0.0, details={"method": "deterministic"})
    ta = tokens(f"{lost['item_name']} {lost['description']}")
    tb = tokens(f"{found['item_name']} {found['description']}")
    d = dice(ta, tb)
    name = overlap(tokens(lost["item_name"], keep_colors=False), tokens(found["item_name"], keep_colors=False))
    shared = sorted((ta & tb) - COLOR_WORDS - set(COLOR_FAMILIES.values()))
    score = 15 + 130 * d + 25 * name
    if shared:
        c.reasons.append(f"Descriptions share key terms: {', '.join(shared[:8])}.")
    if name >= 0.5:
        c.reasons.append(f"Item names are compatible ('{lost['item_name']}' / '{found['item_name']}').")

    ca, cb = color_families(lost["description"] + " " + lost["item_name"]), color_families(
        found["description"] + " " + found["item_name"]
    )
    if ca and cb:
        if ca & cb:
            c.reasons.append(f"Both descriptions mention {', '.join(sorted(ca & cb))}.")
        else:
            score -= 15
            c.conflicts.append(
                f"Descriptions mention different colors ({', '.join(sorted(ca))} vs {', '.join(sorted(cb))})."
            )
    if relation == "same":
        c.reasons.append(f"Same category ({lost['category']}).")
    elif relation == "related":
        c.notes.append(f"Related categories ({lost['category']} / {found['category']}).")
        score -= 5
    elif relation == "photo_category":
        c.notes.append("Categories differ, but the photo analysis places one item in the other's category.")
        score -= 5
    elif relation == "other":
        c.notes.append("One report uses the 'Other' category.")
        score -= 5
    c.score = r1(score)
    c.details.update(dice=round(d, 3), name_overlap=round(name, 3), category_relation=relation)
    return c


def blend_description(det: Component, ai_score: float | None) -> Component:
    if ai_score is None:
        det.notes.append("Semantic AI comparison unavailable; description score is deterministic only.")
        return det
    blended = (1 - AI_DESCRIPTION_SHARE) * det.score + AI_DESCRIPTION_SHARE * ai_score
    det.details.update(
        method="blended",
        deterministic_score=det.score,
        ai_semantic_score=r1(ai_score),
        ai_share=AI_DESCRIPTION_SHARE,
    )
    det.score = r1(blended)
    return det


# ======================================================================= location
def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * 6371.0088 * math.asin(math.sqrt(h))


LOCATION_STOP = {"floor", "level", "room", "area", "near", "road", "street", "st", "rd", "the", "of", "gate", "block"}


def location_compatibility(lost: dict, found: dict) -> Component:
    c = Component(0.0)
    if None not in (lost.get("latitude"), lost.get("longitude"), found.get("latitude"), found.get("longitude")):
        km = haversine_km(lost["latitude"], lost["longitude"], found["latitude"], found["longitude"])
        # Halves every 2 km; small floor up to 25 km because items travel (buses, taxis).
        score = 100.0 if km <= 0.2 else 100 * 0.5 ** ((km - 0.2) / 2)
        if km <= 25:
            score = max(score, 10)
        else:
            score = max(score, 3)
        c.details = {"method": "coordinates", "distance_km": round(km, 3)}
        dist = f"{km * 1000:.0f} m" if km < 1 else f"{km:.1f} km"
        if score >= 60:
            c.reasons.append(f"Reported locations are {dist} apart.")
        elif km > 10:
            c.conflicts.append(f"Reported locations are far apart ({dist}).")
        else:
            c.notes.append(f"Reported locations are {dist} apart.")
        c.score = r1(score)
        return c

    na, nb = norm(lost["location_name"]), norm(found["location_name"])
    ta = tokens(lost["location_name"]) - LOCATION_STOP
    tb = tokens(found["location_name"]) - LOCATION_STOP
    if na == nb:
        score = 85
        c.reasons.append(f"Same location name ('{lost['location_name']}').")
    elif na in nb or nb in na or (ta and tb and overlap(ta, tb) == 1):
        score = 75
        c.reasons.append(f"Location names overlap ('{lost['location_name']}' / '{found['location_name']}').")
    elif ta & tb:
        score = 40 + 30 * overlap(ta, tb)
        c.reasons.append(f"Location names share: {', '.join(sorted(ta & tb))}.")
    else:
        # Different names do not rule a match out: the same place has many names.
        score = 25
        c.notes.append("Location names differ and no coordinates are available to compare distance.")
    c.details = {"method": "names", "name_overlap": round(overlap(ta, tb), 3)}
    c.score = r1(score)
    return c


# ======================================================================= time
def time_compatibility(lost_date: datetime, found_date: datetime) -> Component:
    hours = (found_date - lost_date).total_seconds() / 3600
    days = hours / 24
    c = Component(0.0, details={"hours_found_after_lost": round(hours, 1)})
    if hours >= -1:
        # Found after it was lost: half-life of 7 days, small floor (items can sit unclaimed).
        score = 100 * 0.5 ** (max(days, 0) / 7)
        score = max(score, 5 if days <= 90 else 0)
        span = f"{hours:.0f} hours" if abs(hours) < 48 else f"{days:.0f} days"
        if score >= 60:
            c.reasons.append(f"Found {span} after it was reported lost.")
        else:
            c.notes.append(f"Found {span} after it was lost; long gaps make a match less likely.")
        c.details["method"] = "found_after_lost"
    else:
        # Found BEFORE the reported loss: owners often notice late, so allow it with a penalty.
        score = 70 * 0.5 ** (abs(days) / 2)
        span = f"{abs(hours):.0f} hours" if abs(hours) < 48 else f"{abs(days):.0f} days"
        c.conflicts.append(f"Found {span} before the reported loss time (possible if the owner noticed late).")
        c.details["method"] = "found_before_lost"
    c.score = r1(score)
    return c
