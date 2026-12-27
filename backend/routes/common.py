"""Request parsing shared by the quiz blueprints (film themes + series)."""
from __future__ import annotations

import json
from typing import Any, Dict, Optional

from flask import request


def parse_filters() -> Optional[Dict[str, Any]]:
    """Decode the optional ?filters=<json> dice-style pre-filter (None when absent/invalid)."""
    try:
        data = json.loads(request.args.get("filters") or "null")
    except ValueError:
        return None
    return data if isinstance(data, dict) and data else None


def hint_level(body: Dict[str, Any]) -> int:
    """The requested letter-hint level, never negative (1 when absent or not a number)."""
    level = body.get("level", 1)
    is_number = isinstance(level, (int, float)) and not isinstance(level, bool)
    return max(0, int(level)) if is_number else 1
