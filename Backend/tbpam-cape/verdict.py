"""Guide §11.4 scoring as `custom_score`; also lifts native malscore/malstatus when the guide score is stronger.

Runs before jsondump (order 10) and mongodb, so report.json, the API and Mongo all carry `custom_score`.
"""

try:
    from lib.cuckoo.common.abstracts import Report
except ImportError:  # standalone self-check
    Report = object

# One hit on a known-bad rule is enough to block (extend with rules you trust)
BLOCK_YARA = {"eicar"}
NOISY_YARA = {"domain", "url", "IP", "ip", "contains_base64", "contains_url", "Big_Numbers1", "Big_Numbers2", "Misc_Suspicious_Strings"}


def _names(items):
    return [i.get("name") if isinstance(i, dict) else i for i in items or []]


def score(results):
    f = results.get("target", {}).get("file", {}) or {}
    cape_yara = [n for n in _names(f.get("cape_yara")) if n not in NOISY_YARA]
    yara = [n for n in _names(f.get("yara")) if n not in NOISY_YARA]
    sigs = [n for n in _names(results.get("signatures")) if n != "binary_yara"]
    total = 5 * len(cape_yara) + 2 * len(yara) + len(sigs)
    if BLOCK_YARA.intersection(cape_yara + yara):
        total = max(total, 8)
    verdict, status = ("block", "Malicious") if total >= 8 else ("review", "Suspicious") if total >= 4 else ("allow", "Clean")
    return {"score": total, "verdict": verdict, "malstatus": status, "cape_yara": cape_yara, "yara": yara, "signatures": sigs}


def _status(s):  # CAPE's generic thresholds
    return "Malicious" if s >= 7 else "Suspicious" if s >= 4 else "Clean"


def merge(results):
    """Native malscore only counts signatures (0.0 for most Linux/script samples): raise it to the guide's score when stronger."""
    cs = score(results)
    malscore, malstatus = results.get("malscore") or 0.0, results.get("malstatus")
    cs.update(native_malscore=malscore, native_malstatus=malstatus)
    if min(cs["score"], 10) > malscore:
        malscore, malstatus = float(min(cs["score"], 10)), cs["malstatus"]
    elif malstatus in (None, "Failed"):  # None: non-exe path sets none; Failed: no Windows-style process tree, never produced on Linux
        malstatus = _status(malscore)
    results.update(custom_score=cs, malscore=malscore, malstatus=malstatus)


class Verdict(Report):
    order = 1

    def run(self, results):
        merge(results)


if __name__ == "__main__":
    webshell = {
        "target": {"file": {"cape_yara": [{"name": "eval_post"}, {"name": "domain"}], "yara": [{"name": "php_obf_malfunctions"}]}},
        "signatures": [{"name": "binary_yara"}, {"name": "a"}],
    }
    r = score(webshell)
    assert (r["score"], r["verdict"], r["cape_yara"]) == (8, "block", ["eval_post"]), r
    assert score({})["verdict"] == "allow"
    assert score({"target": {"file": {"yara": [{"name": "x"}, {"name": "y"}]}}})["verdict"] == "review"
    webshell.update(malscore=0.0, malstatus=None)
    merge(webshell)
    assert (webshell["malscore"], webshell["malstatus"], webshell["custom_score"]["native_malscore"]) == (8.0, "Malicious", 0.0)
    pe = {"malscore": 10.0, "malstatus": "Malicious"}
    merge(pe)
    assert (pe["malscore"], pe["malstatus"]) == (10.0, "Malicious")
    eicar = {"malscore": 2.0, "target": {"file": {"cape_yara": [{"name": "eicar"}]}}}
    merge(eicar)
    assert (eicar["custom_score"]["verdict"], eicar["malscore"], eicar["malstatus"]) == ("block", 8.0, "Malicious"), eicar
    elf = {"malscore": 0.0, "malstatus": "Failed", "target": {"file": {"cape_yara": [{"name": "domain"}]}}}
    merge(elf)
    assert (elf["malscore"], elf["malstatus"], elf["custom_score"]["native_malstatus"]) == (0.0, "Clean", "Failed")
    print("ok")
