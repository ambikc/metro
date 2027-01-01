"""Current London Underground station geography only, NaPTAN area 940 under OGL 3.0."""
import csv
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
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

LATER = {"9400ZZBPSUST": "BPS", "9400ZZNEUGST": "NEL"}

def verified(name, digest):
    path = ROOT / name
    if not path.exists():
        from urllib.request import urlopen
        with urlopen('https://naptan.api.dft.gov.uk/v1/access-nodes?dataFormat=csv&atcoAreaCodes=940', timeout=60) as response:
            data = response.read()
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError('Review changed NaPTAN snapshot')
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Review changed source {name} before use")
    return path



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
                          ids=ids))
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


def build():
    stops = verified("private/london/stops.csv", "9d0c5e5e6a7bc088e7e194a3f71cc20396f39a734aabf34dce96d9badc94b4ca")
    return build_network(stops)[1]


if __name__ == "__main__":
    output = ROOT / "data/current/london.json"
    old = json.loads(output.read_text())
    network = build()
    if network["names"] != old["names"]:
        raise ValueError("Review Time Tunnel station matches")
    for line, history in zip(network["lines"], old["lines"], strict=True):
        if line["ids"] != history["ids"] or line["key"] != history["key"]:
            raise ValueError("Review Time Tunnel line matches")
        line["years"] = history["years"]
    output.write_text(json.dumps(network, ensure_ascii=False, separators=(",", ":")) + "\n")
