"""Expanded synthetic civil-exercise snapshot for experience 13, Palafabric (D43).

The exercise is wholly fictional: invented services, offers and desks, no real people,
places or feeds. Standard library only, no files, clock, randomness or network.
Copies repeat one original and are never independent evidence. Only the latest
non-copy version of each original counts at a knowledge cut. Tables are published
without the depth_v1_ prefix.
"""
import functools
import zlib

SERVICES = ("Water", "Power", "Transport", "Shelter", "Medical supplies", "Communications")
OFFERS = ("Water tanker convoy", "Water purification unit", "Generator loan", "Grid repair crew",
          "Minibus pool", "Ferry slot", "Tent set", "Hall use", "Field kit", "Cold chain van",
          "Radio relay", "Satellite phone")
UNAVAILABLE_OFFERS = (1, 6)
CONFLICT_OFFER_A, CONFLICT_ROOT_A = 3, 1   # N0402, corrected at the 10:30 reference time
CONFLICT_OFFER_B, CONFLICT_ROOT_B = 8, 2   # N0903, stays disputed, then withdrawn on day 5
CORRECTION_MINUTE = 3 * 1440 + 630
WITHDRAW_B_MINUTE = 4 * 1440 + 240
CUTS = (("K1", "Day 4 10:00", 3 * 1440 + 600), ("K2", "Day 4 11:00", 3 * 1440 + 660),
        ("K3", "Day 7 end", 7 * 1440))
REVISED = ((0, 0), (1, 1), (2, 0), (4, 1), (5, 2), (6, 0), (7, 3), (9, 1), (10, 2), (11, 0), (0, 3),
           (3, 3), (5, 4), (8, 0))
CORRECTED = ((2, 2), (6, 3), (10, 4))
WITHDRAWN = ((1, 4), (4, 4), (11, 3))
DESKS = ("Harbour desk", "Valley desk", "Ridge desk", "Island desk", "Plains desk", "Reference desk")


def _h(*parts):
    return zlib.crc32("|".join(map(str, parts)).encode())


def _notice(o, k):
    return f"N{o + 1:02d}{k + 1:02d}"


def _offer(o):
    return f"O{o + 1:02d}"


def _claim(o, k):
    if (o, k) == (CONFLICT_OFFER_A, CONFLICT_ROOT_A) or (o, k) == (CONFLICT_OFFER_B, CONFLICT_ROOT_B):
        return "unavailable"
    return "unavailable" if o in UNAVAILABLE_OFFERS else "available"


def _label(minute):
    return f"Day {minute // 1440 + 1} {minute % 1440 // 60:02d}:{minute % 60:02d}"


@functools.lru_cache(maxsize=1)
def _build():
    versions, links, windows = [], [], []

    def add(notice, n, kind, desk, o, root, claim, qty, minute, link_to=None, link_type=None):
        key = f"{notice}-V{n}"
        text = f"{OFFERS[o]}: {claim}, {qty} units (notice {root}, {kind})"
        versions.append((key, notice, n, kind, f"DK{desk + 1}", f"S{o // 2 + 1}", _offer(o), root,
                         claim, qty, minute, text))
        if link_to:
            links.append((f"L{len(links) + 1:03d}", key, link_to, link_type))
        if kind not in ("copy", "withdrawal"):
            windows.append((f"WIN{len(windows) + 1:03d}", key, minute, minute + 1440 * (1 + _h("w", key) % 3)))
        return key

    for o in range(12):
        for k in range(5):
            root = _notice(o, k)
            desk = (o + k) % 5
            claim = _claim(o, k)
            qty = 100 + _h("q", o, k) % 9 * 50
            if (o, k) == (CONFLICT_OFFER_B, CONFLICT_ROOT_B):
                minute = 4800
            else:
                minute = k * 1900 + o * 97 + _h("m", o, k) % 500
            first = add(root, 1, "original", desk, o, root, claim, qty, minute)
            if (o, k) == (CONFLICT_OFFER_B, CONFLICT_ROOT_B):
                offsets, copies = (30, 60, 100), 3
            else:
                copies = 1 + _h("c", o, k) % 2
                offsets = tuple(20 + _h("co", o, k, c) % 380 for c in range(copies))
            for c in range(copies):
                add(f"{root}-C{c + 1}", 1, "copy", (desk + 1 + c) % 5, o, root, claim, qty,
                    minute + offsets[c], first, "copy_of")
            if (o, k) in REVISED:
                add(root, 2, "revision", desk, o, root, claim, qty + 50,
                    minute + 200 + _h("rv", o, k) % 700, first, "revises")
            elif (o, k) in CORRECTED:
                add(root, 2, "correction", 5, o, root, claim, qty + 100,
                    minute + 300 + _h("cr", o, k) % 600, first, "corrects")
            elif (o, k) == (CONFLICT_OFFER_A, CONFLICT_ROOT_A):
                add(root, 2, "correction", 5, o, root, "available", qty, CORRECTION_MINUTE,
                    first, "corrects")
            elif (o, k) in WITHDRAWN:
                add(root, 2, "withdrawal", desk, o, root, claim, qty,
                    min(minute + 1500 + _h("wd", o, k) % 300, 10079), first, "withdraws")
            elif (o, k) == (CONFLICT_OFFER_B, CONFLICT_ROOT_B):
                add(root, 2, "withdrawal", desk, o, root, claim, qty, WITHDRAW_B_MINUTE, first, "withdraws")
    versions.sort(key=lambda v: (v[10], v[0]))
    return versions, links, windows


def _state(versions, cut):
    """Effective claim of each original at the cut, per offer. Copies never count."""
    latest = {}
    for v in versions:
        if v[3] != "copy" and v[10] <= cut and (v[7] not in latest or v[2] > latest[v[7]][2]):
            latest[v[7]] = v
    by_offer = {}
    for root, v in latest.items():
        if v[3] != "withdrawal":
            by_offer.setdefault(v[6], {})[root] = v
    return by_offer


def _reference(claims):
    count = {}
    for c in claims:
        count[c] = count.get(c, 0) + 1
    return max(sorted(count), key=lambda c: (count[c], c == "available"))


def _decision(versions):
    def service_of(offer):
        return int(offer[1:]) - 1

    def disputed(state):
        return {o for o, roots in state.items() if len({v[8] for v in roots.values()}) > 1}

    def project_cut(k_prev, k_cur, cut_key, include_Correction_lead=False):
        period = _label(k_cur)
        s1, s2 = _state(versions, k_prev), _state(versions, k_cur)
        d1, d2 = disputed(s1), disputed(s2)
        rows = []
        b_srv = float(len({service_of(o) // 2 for o in d1}))
        c_srv = float(len({service_of(o) // 2 for o in d2}))
        if include_Correction_lead or b_srv != c_srv:
            rows.append(("All services", "Exercise", "disputed_services", "services", b_srv, c_srv,
                         f"Services with an unresolved disagreement between independent originals at {_label(k_prev)} "
                         f"against {period}. The reference correction at {_label(CORRECTION_MINUTE)} resolved one. "
                         f"Silence is not closure; no confidence score is used.", f"civil_knowledge_cut:{cut_key}"))
        for s in range(6):
            b = float(len({o for o in d1 if service_of(o) // 2 == s}))
            c = float(len({o for o in d2 if service_of(o) // 2 == s}))
            if b != c:
                rows.append((SERVICES[s], f"Service S{s + 1}", "disputed_offers", "offers", b, c,
                             f"Offers disputed at {_label(k_prev)} against {period} in this service.",
                             f"civil_service:S{s + 1}"))
        conflict_rows, mention_rows, source_rows = [], [], []
        for o in range(12):
            offer = _offer(o)
            roots1, roots2 = s1.get(offer, {}), s2.get(offer, {})
            copies = [v for v in versions if v[3] == "copy" and v[6] == offer and v[10] <= k_cur]
            ref = _reference([v[8] for v in roots2.values()]) if roots2 else "available"
            ref1 = _reference([v[8] for v in roots1.values()]) if roots1 else "available"
            indep1 = sum(1 for v in roots1.values() if v[8] != ref1)
            indep2 = [v for v in roots2.values() if v[8] != ref]
            stale = [v for v in copies if v[8] != ref]
            naive = len(indep2) + len(stale)
            service = SERVICES[o // 2]
            if indep1 != len(indep2):
                source_rows.append((service, f"Offer {offer}", "conflicting_independent_sources", "notices",
                                    float(indep1), float(len(indep2)),
                                    f"Independent originals disagreeing with the reference claim at {_label(k_prev)} "
                                    f"against {period}; a correction changed the statement.", f"civil_offer:{offer}"))
            if naive != len(indep2):
                pick = (indep2 or stale)[0]
                mention_rows.append((naive, service, f"Offer {offer}", "conflicting_mentions_vs_sources",
                                     "notices", float(naive), float(len(indep2)),
                                     f"Mentions including {len(stale)} copies against independent originals at "
                                     f"{period}. Copies repeat one origin, so they add no independent evidence.",
                                     f"civil_notice_version:{pick[0]}"))
            total = len(roots2) + len(copies)
            if total != len(roots2):
                conflict_rows.append((total - len(roots2), service, f"Offer {offer}",
                                      "mentions_vs_independent_sources", "notices", float(total),
                                      float(len(roots2)),
                                      f"All mentions known at {period} against distinct current originals; "
                                      f"{len(copies)} copies and withdrawn or superseded text are not extra sources.",
                                      f"civil_offer:{offer}"))
        rows += [r[1:] for r in sorted(mention_rows, key=lambda r: (-r[0], r[2]))]
        rows += source_rows
        rows += [r[1:] for r in sorted(conflict_rows, key=lambda r: (-r[0], r[2]))]
        return [(period,) + r for r in rows]

    k0 = 2 * 1440 + 600
    k1, k2 = CUTS[0][2], CUTS[1][2]
    combined = project_cut(k1, k2, "K2", include_Correction_lead=True) + project_cut(k0, k1, "K1")
    return [(n + 1,) + r for n, r in enumerate(combined)]


def generate():
    versions, links, windows = _build()
    services = [(f"S{i + 1}", name) for i, name in enumerate(SERVICES)]
    offers = [(_offer(o), f"S{o // 2 + 1}", OFFERS[o]) for o in range(12)]
    desks = [(f"DK{i + 1}", name, 1 if i == 5 else 0) for i, name in enumerate(DESKS)]
    return {
        "civil_exercise": ("exercise_key string,title string,days long",
                           [("EX1", "Palafabric tabletop, a wholly fictional civil exercise", 7)]),
        "civil_service": ("service_key string,service_name string", services),
        "civil_offer": ("offer_key string,service_key string,offer_name string", offers),
        "civil_issuing_desk": ("desk_key string,desk_name string,is_reference long", desks),
        "civil_notice_version": ("version_key string,notice_key string,version_no long,kind string,"
                                 "desk_key string,service_key string,offer_key string,"
                                 "origin_notice_key string,claim string,quantity_units long,"
                                 "issued_minute long,statement string", versions),
        "civil_source_link": ("link_key string,from_version_key string,to_version_key string,"
                              "link_type string", links),
        "civil_validity_window": ("window_key string,version_key string,valid_from_minute long,"
                                  "valid_to_minute long", windows),
        "civil_knowledge_cut": ("cut_key string,label string,known_minute long",
                                [(k, label, m) for k, label, m in CUTS]),
        "decision": ("ordinal long,period string,segment string,entity string,metric string,unit string,"
                     "baseline double,scenario double,evidence string,sourcekey string", _decision(versions)),
    }
