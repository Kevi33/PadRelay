"""Stick and trigger tuning: deadzones, anti-deadzone, response curve, hair trigger."""

STICK_DEFAULT = {
    'deadzone': 0.05,       # inner deadzone (0..0.5): smaller movements are ignored
    'outer': 1.0,           # outer deadzone (0.5..1): from here the output is already 100 %
    'anti_deadzone': 0.0,   # 0..0.5: output starts at this value (beats big in-game deadzones)
    'curve': 1.0,           # response exponent: <1 = faster/more sensitive, 1 = linear, >1 = finer aiming
    'invert_y': False,
}
TRIGGER_DEFAULT = {
    'deadzone': 0.02,       # 0..0.5 of the travel is ignored
    'full_at': 1.0,         # hair trigger: 100 % output already at this much travel (0.05..1)
}


def _clamp(v, lo, hi):
    return lo if v < lo else hi if v > hi else v


def stick(x, y, cfg):
    """x, y in -1..1 -> tuned x, y in -1..1."""
    if cfg.get('invert_y'):
        y = -y
    m = (x * x + y * y) ** 0.5
    dz = _clamp(float(cfg.get('deadzone', 0.05)), 0.0, 0.9)
    outer = _clamp(float(cfg.get('outer', 1.0)), dz + 0.05, 1.0)
    if m <= dz or m == 0:
        return 0.0, 0.0
    n = _clamp((m - dz) / (outer - dz), 0.0, 1.0)
    n = n ** _clamp(float(cfg.get('curve', 1.0)), 0.2, 5.0)
    anti = _clamp(float(cfg.get('anti_deadzone', 0.0)), 0.0, 0.9)
    n = anti + (1.0 - anti) * n
    f = n / m
    return _clamp(x * f, -1.0, 1.0), _clamp(y * f, -1.0, 1.0)


def trigger(v, cfg):
    """v in 0..255 -> tuned 0..255."""
    t = v / 255.0
    dz = _clamp(float(cfg.get('deadzone', 0.02)), 0.0, 0.9)
    full = _clamp(float(cfg.get('full_at', 1.0)), dz + 0.01, 1.0)
    if t <= dz:
        return 0
    return int(round(255 * _clamp((t - dz) / (full - dz), 0.0, 1.0)))
