"""Render only the approved aggregate projection as a gallery snapshot on stdout."""
import json

import hr_metrics
import hr_spells


def snapshot():
    seed = hr_spells.generate()
    projection = hr_metrics.project(seed, hr_metrics.demo_overtime(seed), previous=None)
    rows = {p["scopeKey"]: dict(month=p["month"][:7], label=p["label"], path=p["pathId"])
            for p in projection["SafePath"]}
    for cell in projection["Cell"]:
        if cell["bandOrAll"] == "ALL":
            rows[cell["scopeKey"]][cell["metric"]] = (
                cell["amount"] if cell["state"] == "available" else cell["state"])
    return list(rows.values())


if __name__ == "__main__":
    print("export default " + json.dumps(snapshot(), separators=(",", ":")) + ";")
