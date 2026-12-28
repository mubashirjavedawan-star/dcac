"""Typed access to grouped settings with defaults merged in; secrets are masked for the browser."""
from __future__ import annotations

import copy

from . import db
from .defaults import DEFAULT_SETTINGS, SECRET_PATHS

MASK = "••••••••"


def _merge(base: dict, override: dict) -> dict:
    out = copy.deepcopy(base)
    for k, v in (override or {}).items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _merge(out[k], v)
        else:
            out[k] = v
    return out


def get(section: str) -> dict:
    return _merge(DEFAULT_SETTINGS.get(section, {}), db.get_setting(section, {}) or {})


def get_all() -> dict:
    return {s: get(s) for s in DEFAULT_SETTINGS}


def masked_all() -> dict:
    data = get_all()
    for path in SECRET_PATHS:
        node = data
        for p in path[:-1]:
            node = node.get(p, {})
        if node.get(path[-1]):
            node[path[-1]] = MASK
    return data


def save(section: str, values: dict) -> dict:
    if section not in DEFAULT_SETTINGS:
        raise KeyError(section)
    current = get(section)
    # keep existing secret if the browser sends back the mask
    for path in SECRET_PATHS:
        if path[0] != section:
            continue
        node_new, node_old = values, current
        for p in path[1:-1]:
            node_new = node_new.get(p, {}) if isinstance(node_new, dict) else {}
            node_old = node_old.get(p, {})
        if isinstance(node_new, dict) and node_new.get(path[-1]) == MASK:
            node_new[path[-1]] = node_old.get(path[-1], "")
    merged = _merge(current, values)
    db.set_setting(section, merged)
    return merged
