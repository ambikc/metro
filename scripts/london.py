"""Create typical-day inputs using local OGL files described in LONDON.md."""
import csv
import hashlib
import json
import statistics
from pathlib import Path

import xlrd

ROOT = Path(__file__).resolve().parents[1] / "private/london"
# NaPTAN 9400ZZLU suffixes in geographical service order.
# Each branch or closing link is a path. Consecutive codes describe
# station adjacency, not a promise of through trains or stop patterns.
ROUTES = [
    ("Bakerloo", "", "#a85a22", "HAW KEN SKT NWY WYC SGP HSN WJN KSL QPS KPK MVL WKA PAC ERB MYB BST RGP OXC PCC CHX EMB WLO LBN EAC"),
    ("Jubilee", "", "#697686", "STM CPK QBY KBY WYP NDN DOH WIG KBN WHP FYR SWC SJW BST BND GPK WSM WLO SWK LNB BMY CWR CYF NGW CGT WHM STD"),
    ("Victoria", "", "#0089cb", "WWL BLR TMH SVS FPK HAI KSX EUS WRR OXC GPK VIC PCO VXL SKW BXN"),
    ("Central", "", "#dc3529", "WRP RSG SRP NHT GFD PVL HGR NAN EAN WCY SBC HPK NHG QWY LGT MBA BND OXC TCR HBN CHL SPU BNK LVT BLG MED STD LYN LYS SNB SWF WOF BKH LGN DBN THB EPG"),
    ("Central", "Ealing", "#dc3529", "EBY WTA NAN"),
    ("Central", "Hainault", "#dc3529", "LYS WSD RBG GTH NBP BKE FLP HLT GGH CWL RVY WOF"),
    ("District", "", "#0e8649", "UPM UPB HCH EPK DGE DGY BEC UPY BKG EHM UPK PLW WHM BBB BWR MED SGN WPL ADE TWH MMT CST MSH BKF TMP EMB WSM SJP VIC SSQ SKS GTR ECT WKN BSC HSD RVP SFB TNG CWP ACT ECM EBY"),
    ("District", "Richmond", "#0e8649", "RMD KWG GBY TNG"),
    ("District", "Wimbledon", "#0e8649", "WIM WIP SFS EPY PYB PSG FBY WBN ECT HSK NHG BWT PAC ERC"),
    ("District", "Olympia", "#0e8649", "ECT KOY"),
    ("Circle", "", "#dfb717", "HSC GHK SBM WLA LRD LAD WSP RYO PAH ERC BST GPS ESQ KSX FCN BBN MGT LVT ALD TWH MMT CST MSH BKF TMP EMB WSM SJP VIC SSQ SKS GTR HSK NHG BWT PAC"),
    ("Circle", "Return", "#dfb717", "PAC ERC"),
    ("Hammersmith & City", "", "#d97997", "HSC GHK SBM WLA LRD LAD WSP RYO PAH ERC BST GPS ESQ KSX FCN BBN MGT LVT ADE WPL SGN MED BWR BBB WHM PLW UPK EHM BKG"),
    ("Metropolitan", "", "#92145b", "ALD LVT MGT BBN FCN KSX ESQ GPS BST FYR WYP PRD NKP HOH NHA PNR NWH NOW MPK RKW CYD CAL AMS"),
    ("Metropolitan", "Chesham", "#92145b", "CAL CSM"),
    ("Metropolitan", "Watford", "#92145b", "MPK CXY WAF"),
    ("Metropolitan", "Uxbridge", "#92145b", "HOH WHW RYL EAE RSM RSP ICK HGD UXB"),
    ("Northern", "", "#313644", "HBT TAW WOP WFN FYC EFY HGT ACY TFP KSH CTN EUS KSX AGL ODS MGT BNK LNB BOR EAC KNG OVL SKW CPN CPC CPS BLM TBC TBY CSD SWN MDN"),
    ("Northern", "West End", "#313644", "EGW BTK CND HCL BTX GGN HTD BZP CFM CTN MTC EUS WRR GDG TCR LSQ CHX EMB WLO KNG NEL BPS"),
    ("Northern", "Mill Hill", "#313644", "FYC MHL"),
    ("Piccadilly", "", "#3142ad", "CKS OAK SGT ASG BDS WOG TPN MRH FPK ASL HWY CAR KSX RSQ HBN CGN LSQ PCC GPK HPC KNB SKS GTR ECT BSC HSD TNG ACT SEA NFD BOS OSY HWE HWC HWT HNX HRC HR5"),
    ("Piccadilly", "Uxbridge", "#3142ad", "ACT ECM NEN PKR ALP SUT SUH SHH RYL EAE RSM RSP ICK HGD UXB"),
    ("Piccadilly", "T4", "#3142ad", "HNX HR4 HRC"),
    ("Waterloo & City", "", "#53b6a0", "WLO BNK"),
]

# A corridor's year is when the stop belonged to that service or its
# precursor. See LONDON.md for coarse baseline and later extension notes.
ALIASES = {
    "ERB": "Edgware Road (Bak)", "ERC": "Edgware Road (Cir)",
    "BNK": "Bank & Monument", "HSD": "Hammersmith (Dis)", "HSC": "Hammersmith (H&C)",
    "SBC": "Shepherd's Bush (Cen)", "SBM": "Shepherd's Bush (H&C)",
    "HRC": "Heathrow Terminals 123",
}
LATER = {"9400ZZBPSUST": "BPS", "9400ZZNEUGST": "NEL"}

def verified(name, digest):
    path = ROOT / name
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Review changed source {name} before use")
    return path



def milestones(group, codes):
    # 1960 baseline for existing corridors. New line designations
    # on older track use the date of the current named service.
    if group == "Jubilee":
        return [1979]*16 + [1999]*11
    if group == "Victoria":
        return [1968]*9 + [1969]*3 + [1972] + [1971]*3
    baseline = 1990 if group == "Hammersmith & City" else 1960
    newer = {"HNX": 1975, "HRC": 1977, "HR4": 1986, "HR5": 2008,
             "WLA": 2008, "BPS": 2021, "NEL": 2021}
    if group == "Circle":
        newer.update({k: 2009 for k in "HSC GHK SBM WLA LRD LAD WSP RYO PAH".split()})
    return [newer.get(k, baseline) for k in codes]


def build_network(stops):
    with stops.open(encoding="utf-8-sig") as f:
        points = {LATER.get(r["ATCOCode"], r["ATCOCode"][8:]): r for r in csv.DictReader(f)
                  if (r["ATCOCode"].startswith("9400ZZLU") or r["ATCOCode"] in LATER)
                  and r["StopType"] == "MET" and r["Status"] == "active"}
    codes = list(dict.fromkeys(k for _, _, _, seq in ROUTES for k in seq.split()))
    assert len(codes) == 272 and set(codes) == points.keys()
    lines = []
    edges = [set() for k in codes]
    for group, branch, color, seq in ROUTES:
        keys = seq.split()
        ids = [codes.index(k) for k in keys]
        assert len(ids) == len(set(ids)) >= 2
        key = "lon" + "".join(c for c in group + branch if c.isalnum())
        title = group + (" · " + branch if branch else "")
        lines.append(dict(key=key, title=title, group=group, color=color,
                          ids=ids, years=milestones(group, keys)))
        for a, b in zip(ids, ids[1:]):
            edges[a].add(b)
            edges[b].add(a)
    assert len({line["group"] for line in lines}) == 11
    assert len({line["key"] for line in lines}) == len(lines)
    connected = {0}
    queue = [0]
    for i in queue:
        queue.extend(edges[i] - connected)
        connected.update(edges[i])
    assert len(connected) == len(codes)
    coords = [[round(float(points[k][field]), 6) for field in ["Longitude", "Latitude"]] for k in codes]
    names = [points[k]["CommonName"].removesuffix(" Underground Station") for k in codes]
    names[codes.index("PAH")] = "Paddington (H&C)"
    assert len(set(names)) == len(set(map(tuple, coords))) == len(codes)
    assert all(-0.7 < x < 0.3 and 51.35 < y < 51.8 for x, y in coords)
    return codes, dict(names=names, coords=coords, lines=lines)


def historical_samples(counts, codes, names):
    sheet = xlrd.open_workbook(str(counts)).sheet_by_name("2017 Entry & Exit")
    assert sheet.row_values(5)[4:10] == ["Entry"] * 3 + ["Exit"] * 3
    labels = ["Weekday", "Saturday", "Sunday"]
    assert sheet.row_values(6)[4:10] == labels * 2
    rows = {sheet.cell_value(i, 1): sheet.row_values(i)[4:10] for i in range(7, sheet.nrows)}
    # The primary carries the whole reported area total only once.
    combined = [[codes.index(k) for k in pair] for pair in [("BNK","MMT"), ("PAC","PAH")]]
    missing = [codes.index(k) for k in ("BPS","NEL")]
    placeholders = set(missing + [b for _, b in combined])
    labels_by_id = [ALIASES.get(k, name) for k, name in zip(codes, names)]
    used = [label for i,label in enumerate(labels_by_id) if i not in placeholders]
    assert len(set(used)) == len(used) == 268 and set(used) == rows.keys() - {"", "Total"}
    columns = []
    for j in range(6):
        column = [0 if i in placeholders else rows[label][j] for i,label in enumerate(labels_by_id)]
        assert all(n == int(n) and (n > 0 or i in placeholders) for i,n in enumerate(column))
        assert sum(column) == rows["Total"][j]
        columns.append(list(map(int, column)))
    return [dict(id=label.lower()+"-2017", label=label+" 2017", entries=columns[i],
                 exits=columns[i+3], missing=missing, combined=combined)
            for i,label in enumerate(labels)]


def estimated_day(traffic, samples):
    with traffic.open(encoding="utf-8-sig") as f:
        row = list(csv.DictReader(f))[-1]
    assert (row["Period beginning"], row["Period ending"]) == ("18-Oct-26", "14-Nov-26")
    assert row["Days in period"] == "28" and row["Underground journeys (m)"] == "98.9"
    daily = round(98_900_000 / 28)

    def allocate(field):
        # Represent the weekly mixture in doubled units to split each
        # reported combined area evenly without intermediate rounding.
        weights = [2*(5*w+a+b) for w,a,b in zip(*(s[field] for s in samples))]
        for a,b in samples[0]["combined"]:
            weights[a] = weights[b] = weights[a] // 2
        median = int(statistics.median(w for w in weights if w))
        for i in samples[0]["missing"]:
            weights[i] = median
        total = sum(weights)
        floor = [daily*w//total for w in weights]
        order = sorted(range(len(weights)), key=lambda i: -(daily*weights[i] % total))
        for i in order[:daily-sum(floor)]:
            floor[i] += 1
        assert min(floor) > 0 and sum(floor) == daily
        return floor

    return dict(id="avg-2026", label="Nov 2026 avg", modeled=True,
                entries=allocate("entries"), exits=allocate("exits"))


def build():
    counts = verified("counts.xls", "3b8cf828567f22a3d46b199cf79a0aa1175d976d4fc709261960d484b288bb6d")
    stops = verified("stops.csv", "9d0c5e5e6a7bc088e7e194a3f71cc20396f39a734aabf34dce96d9badc94b4ca")
    traffic = verified("system.csv", "72075166661279076929dbe59c61b5403005a81d7b6a21f6f3d94861c9bcc191")
    codes, data = build_network(stops)
    samples = historical_samples(counts, codes, data["names"])
    data["samples"] = [estimated_day(traffic, samples), *samples]
    return data


if __name__ == "__main__":
    result = build()
    for sample in result["samples"]:
        print(sample["label"], sum(sample["entries"]), sum(sample["exits"]))
    (ROOT / "input.json").write_text(json.dumps(result, separators=(",", ":")) + "\n")
