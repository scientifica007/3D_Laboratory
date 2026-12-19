"""Offline functional regression suite. Requires installed dependencies and browsers.
Output is always isolated in a fresh directory. Historical checkouts are optional.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
engines = ("firefox", "chromium")


def require(ok, detail):
    if not ok:
        raise RuntimeError(detail)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def summarize(out, runtime_hash, old_count):
    build = read(root / "package.json")["version"]
    require(sha(root / "index.html") == runtime_hash, "Runtime changed during checks")
    counters = {name: int(n) for name, n in re.findall(
        r"\b(tests|pass|fail|skipped|cancelled|todo) (\d+)\b",
        (out / "unit-tests.txt").read_text(encoding="utf-8"))}
    require(counters.get("tests", 0) >= 106 and counters.get("pass") == counters["tests"]
            and all(counters.get(k) == 0 for k in ("fail", "skipped", "cancelled", "todo")), counters)
    matrix = read(out / "regression.json")
    require(matrix["version"] == build and matrix["synthetic"] and matrix["uniqueLevels"] == 91
            and matrix["runs"] == matrix["authorized"] + matrix["blocked"] == 1729
            and matrix["authorized"] == 910 and matrix["checkpoints"] == 2457, matrix)
    ph_matrix = read(out / "ph-regression.json")
    require(ph_matrix["version"] == build and ph_matrix["synthetic"] and ph_matrix["levels"] == 322
            and ph_matrix["runs"] == ph_matrix["restored"] == 3220 and ph_matrix["issued"] == 1288
            and ph_matrix["blocked"] == 1932 and ph_matrix["maxError"] == 0, ph_matrix)
    report = dict(version=build, phMatrix=ph_matrix, synthetic=True, runtimeSha256=runtime_hash, unit=counters,
                  matrix=matrix, browsers={}, historical=None, humanReviewPerformed=False,
                  humanOnly=["comfort during movement", "visual readability", "spatial plausibility",
                             "teaching value and transfer", "independent scientific validation"])
    if old_count:
        history = read(out / "migration.json")
        require(history["version"] == build and len(history["sources"]) == old_count
                and all(v["checks"] >= 40 and v["issued"] == 1 and v["held"] == 3
                        for v in history["sources"].values()), "Migration coverage")
        report["historical"] = history
    report["studySha256"] = sha(root / "REVIEW.html")
    paths = None
    for engine in engines:
        item = report["browsers"][engine] = {}
        for part, count, key in (("", 79, "functional"), ("-round", 68, "review"), ("-ph", 31, "ph")):
            checks = read(out / (engine + part + ".json"))
            require(checks["engine"] == engine and checks["offline"] and not checks["errors"]
                    and not checks["external_requests"] and len(checks["assertions"]) >= count
                    and item.setdefault("version", checks["version"]) == checks["version"], engine + part)
            item[key] = len(checks["assertions"])
        study = read(out / (engine + "-study.json"))
        require(study["engine"] == engine and study["version"] == item["version"]
                and study["synthetic"] and study["offline"] and not study["errors"]
                and study["sha256"] == report["studySha256"]
                and len(study["assertions"]) >= 19, "Study review " + engine)
        item["study"] = len(study["assertions"])
        item.update(offline=True, errors=0, externalRequests=0)
        storage = read(out / (engine + "-storage.json"))
        require(storage["engine"] == engine and storage["version"] == item["version"]
                and storage["successfulVisits"] == 64 and storage["quotaWarning"]
                and storage["latestEditExported"] and storage["previousSaveRecovered"]
                and storage["mainSaveUnchanged"] and not storage["runtimeErrors"]
                and not storage["externalRequests"], "Storage failure test " + engine)
        item["repeatedVisits"] = storage["successfulVisits"]
        item["storageRecovery"] = True
        m = read(out / (engine + "-motion.json"))
        require(all(len(m[k]["ms"]) == 60 and m[k]["fps"] > 0 for k in ("balanced", "low")), "Frame sample")
        item["motionFPS"] = {k: v["fps"] for k, v in m.items()}
        world = read(out / (engine + "-paths.json"))
        require(world["rooms"] == 20 and world["closedEntered"] == 0 and len(world["passes"]) == 28
                and len(world["reached"]) >= 33 and len(world["access"]) >= 61
                and all(v is not None for k in ("reached", "access") for v in world[k].values())
                and all(p["closed"] and p["depth"] >= 1.2 and p["controls"] == [True, True]
                        for p in world["passes"].values()), "Traversal " + engine)
        require(paths is None or paths == world, "Different geometry between browser engines")
        paths = world
    report["geometry"] = dict(rooms=paths["rooms"], doors=len(paths["passes"]),
                              stops=len(paths["reached"]), targets=len(paths["access"]),
                              pitch=paths["pitch"], reachableCells=paths["reachableCells"])
    report["functionalChecksPassed"] = True
    report["allMotionSamplesAt60FPS"] = all(
        fps >= 60 for t in report["browsers"].values() for fps in t["motionFPS"].values())
    report["evidenceSha256"] = {p.name: sha(p) for p in sorted(out.glob("*.json"))
                                if p.name != "acceptance.json"}
    report["evidenceSha256"]["unit-tests.txt"] = sha(out / "unit-tests.txt")
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, help="New output folder outside the source tree")
    parser.add_argument("--previous", nargs="+", type=Path, default=[],
                        help="Trusted source directories of earlier versions, executed locally")
    args = parser.parse_args()
    require(__debug__ and not os.getenv("PYTHONOPTIMIZE"), "Enable Python assertions")
    if args.output:
        out = args.output.resolve()
        require(root not in (out, *out.parents), "Choose a directory outside the project")
        out.mkdir(parents=True, exist_ok=False)
    else:
        out = Path(tempfile.mkdtemp(prefix="virtulab-checks-"))
    print("Evidence", out, flush=True)
    env = {**os.environ, "VLAB_TEST_OUT": str(out), "NO_COLOR": "1"}

    def run(*args, log=None):
        print("Running", *args[:2], flush=True)
        if log:
            with (out / log).open("wb") as f:
                subprocess.run(args, cwd=root, env=env, stdout=f, check=True)
        else:
            subprocess.run(args, cwd=root, env=env, check=True)

    run("npm", "run", "build")
    runtime_hash = sha(root / "index.html")
    run("node", "--test", "--test-reporter=spec",
        *sorted((root / "tests").glob("*.test.mjs")), log="unit-tests.txt")
    run("node", "tests/regression.mjs", log="regression.json")
    run("node", "tests/ph-regression.mjs", log="ph-regression.json")
    if args.previous:
        run("node", "tests/migration.mjs", *(p.resolve() for p in args.previous), log="migration.json")
    for script in ("navigation", "ph", "round", "browser", "resilience", "study", "profile"):
        run(sys.executable, "tests/" + script + ".py", *engines)
    report = summarize(out, runtime_hash, len(args.previous))
    path = out / "acceptance.json"
    path.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
    print("Functional checks passed", path)
    print("Motion samples at 60 fps in every mode", report["allMotionSamplesAt60FPS"])


if __name__ == "__main__":
    main()
