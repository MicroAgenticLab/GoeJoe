"""Normalize query rows and deduplicate only on exact feature identity."""

import collections


def normalize(rows):
    places = {}
    missing = collections.Counter()
    duplicates = 0
    rejected = 0
    for (
        ident,
        x,
        y,
        name,
        cat,
        basic,
        hierarchy,
        alts,
        address,
        phone,
        web,
        socials,
        confidence,
        status,
        sources,
    ) in rows:
        if (
            not ident
            or x is None
            or y is None
            or not (-180 <= x <= 180 and -90 <= y <= 90)
        ):
            rejected += 1
            continue
        if ident in places:
            duplicates += 1
            continue
        record = dict(
            id=ident,
            x=round(x, 6),
            y=round(y, 6),
            name=name,
            category=cat,
            basic=basic,
            tags=list(dict.fromkeys((hierarchy or []) + (alts or []))),
            address=address,
            phone=phone,
            website=web,
            socials=socials,
            confidence=confidence,
            status=status,
            sources=sorted(set(t["dataset"] for t in sources or [] if t["dataset"])),
        )
        missing.update(k for k, v in record.items() if v is None)
        places[ident] = {k: v for k, v in record.items() if v is not None}
    return places, missing, duplicates, rejected
