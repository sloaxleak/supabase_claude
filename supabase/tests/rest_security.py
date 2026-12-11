"""Direct REST/Auth checks. Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY."""

import argparse
from concurrent.futures import ThreadPoolExecutor
import json
import os
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--exercise-writes", action="store_true", help="Requires a freshly reset local database")
    args = parser.parse_args()
    url = os.environ["SUPABASE_URL"].rstrip("/")
    key = os.environ["SUPABASE_PUBLISHABLE_KEY"]
    if args.exercise_writes and urlsplit(url).hostname not in {"127.0.0.1", "localhost"}:
        parser.error("fixture reports are allowed only on localhost")

    def request(path, expected, *, body=None, token=None, headers=None):
        request_headers = {"apikey": key, "Content-Type": "application/json", **(headers or {})}
        if token:
            request_headers["Authorization"] = f"Bearer {token}"
        data = json.dumps(body).encode() if body is not None else None
        try:
            with urlopen(Request(url + path, data=data, headers=request_headers), timeout=20) as response:
                status, payload = response.status, response.read()
        except HTTPError as error:
            status, payload = error.code, error.read()
        assert status in expected, f"{path}: HTTP {status}, expected {expected}"
        return json.loads(payload) if payload else None

    def rpc(name, body=None, expected=(200,), token=None):
        return request(f"/rest/v1/rpc/{name}", expected, body=body, token=token)

    def sign_in():
        session = request("/auth/v1/signup", (200,), body={})
        assert session["user"]["is_anonymous"] is True
        return session["access_token"]

    a, b = sign_in(), sign_in()
    electricity = {"p_zone_id": "horizonte", "p_service_id": "electricity"}
    internet = {"p_zone_id": "mirador", "p_service_id": "internet"}
    for token in (None, a):
        assert len(request("/rest/v1/zones?select=id", (200,), token=token)) == 5
        assert len(request("/rest/v1/services?select=id", (200,), token=token)) == 8
        signals = request("/rest/v1/zone_updates", (200,), token=token)
        assert len(signals) == 40 and all(set(row) == {"zone_id", "service_id", "revision"} for row in signals)
        status = rpc("get_zone_status", token=token)
        assert len(status) == 40 and all(
            set(row) == {"zone_id", "service_id", "reporter_count", "status"} for row in status
        )
        dashboard = rpc("get_dashboard", token=token)
        assert set(dashboard) == {
            "total_active_contributions", "monitored_zones_count", "zones_with_multiple_count", "per_service_counts"
        }
        assert len(dashboard["per_service_counts"]) == 8
        assert all(set(row) == {"service_id", "reporter_count"} for row in dashboard["per_service_counts"])
        for table, schema in (("reports", "private"), ("users", "auth"), ("submission_limits", "private")):
            request(f"/rest/v1/{table}", (406,), headers={"Accept-Profile": schema}, token=token)
            request(f"/rest/v1/{table}", (406,), headers={"Content-Profile": schema}, body={}, token=token)
            request(f"/rest/v1/{table}", (404,), token=token)
        for table in ("zones", "services", "zone_updates"):
            request(f"/rest/v1/{table}", (401, 403), body={}, token=token)

    for name, body in (
        ("submit_report", electricity), ("resolve_report", electricity), ("get_my_active_reports", {})
    ):
        rpc(name, body, (401, 403), None)
    for invalid in (
        {**electricity, "p_zone_id": "unknown"},
        {**electricity, "p_service_id": "unknown"},
        {**electricity, "p_zone_id": "x" * 33},
        {**electricity, "p_zone_id": None},
    ):
        assert rpc("submit_report", invalid, (400,), a)["code"] == "22023"
    for forbidden in ("latitude", "reporter_id", "created_at"):
        rpc("submit_report", {**electricity, forbidden: "not accepted"}, (404,), a)
    assert rpc("get_my_active_reports", token=a) == []
    print("REST: public/authenticated privacy, grants, anonymous Auth and RPC validation OK")

    if not args.exercise_writes:
        return

    def pair_count(zone_id, service_id):
        return next(
            (row["reporter_count"], row["status"]) for row in rpc("get_zone_status")
            if (row["zone_id"], row["service_id"]) == (zone_id, service_id)
        )

    assert pair_count("horizonte", "electricity") == (0, "none")
    with ThreadPoolExecutor(max_workers=2) as pool:
        outcomes = list(pool.map(lambda _: rpc("submit_report", electricity, token=a)["status"], range(2)))
    assert sorted(outcomes) == ["accepted", "already_active"]
    assert pair_count("horizonte", "electricity") == (1, "isolated")
    assert rpc("get_my_active_reports", token=a) == [{"zone_id": "horizonte", "service_id": "electricity"}]
    assert rpc("get_my_active_reports", token=b) == []
    assert rpc("resolve_report", electricity, token=b) == {"resolved": False}
    assert pair_count("horizonte", "electricity") == (1, "isolated")
    assert rpc("submit_report", electricity, token=b) == {"status": "accepted"}
    assert rpc("submit_report", internet, token=b) == {"status": "accepted"}
    assert pair_count("horizonte", "electricity") == (2, "multiple")
    assert pair_count("mirador", "internet") == (1, "isolated")
    dashboard = rpc("get_dashboard")
    assert dashboard["total_active_contributions"] == 3 and dashboard["zones_with_multiple_count"] == 1

    for _ in range(9):
        assert rpc("resolve_report", electricity, token=a) == {"resolved": True}
        assert rpc("submit_report", electricity, token=a) == {"status": "accepted"}
    assert rpc("submit_report", electricity, token=a) == {"status": "already_active"}
    rpc("resolve_report", electricity, token=a)
    assert rpc("submit_report", electricity, (429,), a)["code"] == "PT429"
    assert pair_count("horizonte", "electricity") == (1, "isolated")
    signals = request("/rest/v1/zone_updates?zone_id=eq.horizonte&service_id=eq.electricity", (200,))
    assert signals[0]["revision"] == 21, "rejected and duplicate writes must not increment revision"
    print("REST: concurrent deduplication, separate services, aggregates, own resolution and rate limit OK")


if __name__ == "__main__":
    main()
