"""Looks for a newer release on GitHub. Only runs when the user switched it on or pressed "check now";
it sends nothing but the request itself, downloads nothing and only offers to open the release page."""
import json
import re
import urllib.request

API = 'https://api.github.com/repos/Kevi33/PadRelay/releases/latest'
PAGE = 'https://github.com/Kevi33/PadRelay/releases/latest'


def parse_tag(tag):
    m = re.fullmatch(r'v?(\d{1,4}(?:\.\d{1,4}){1,3})', str(tag or ''))
    return m.group(1) if m else ''


def newer(a, b):
    return [int(x) for x in a.split('.')] > [int(x) for x in b.split('.')]


def latest():
    """Version of the newest release, e.g. '0.6.0'. Raises OSError / ValueError when it cannot be found out."""
    req = urllib.request.Request(API, headers={'User-Agent': 'PadRelay', 'Accept': 'application/vnd.github+json'})
    with urllib.request.urlopen(req, timeout=10) as r:
        data = json.loads(r.read(2_000_000))
    v = parse_tag(data.get('tag_name') if isinstance(data, dict) else '')
    if not v:
        raise ValueError('no version in the answer')
    return v
