#!/usr/bin/env python3
"""Independent verifier: builds the target Go service, runs it with a variant
dataset (SEED), and checks external behaviour only (no implementation binding).
Usage: python3 verify.py <target_dir> [--seed N]
Exit 0 = all checks pass, 1 = at least one failure.
"""
import json, os, random, socket, subprocess, sys, tempfile, time, urllib.request, urllib.error

def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p

def req(port, method, path, key="test-key", body=None):
    r = urllib.request.Request(f"http://127.0.0.1:{port}{path}", method=method)
    if key: r.add_header("X-API-Key", key)
    data = None
    if body is not None:
        data = json.dumps(body).encode(); r.add_header("Content-Type", "application/json")
    t0 = time.time()
    try:
        with urllib.request.urlopen(r, data=data, timeout=10) as resp:
            return resp.status, json.loads(resp.read() or b"{}"), (time.time()-t0)*1000
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b"{}"), (time.time()-t0)*1000

def main():
    target = os.path.abspath(sys.argv[1])
    seed = int(sys.argv[sys.argv.index("--seed")+1]) if "--seed" in sys.argv else random.randint(1000, 99999)
    print(f"target={target} seed={seed}")
    go = os.environ.get("GO", "go")
    with tempfile.TemporaryDirectory() as td:
        binary = os.path.join(td, "svc")
        build = subprocess.run([go, "build", "-o", binary, "."], cwd=target,
                               capture_output=True, text=True)
        if build.returncode != 0:
            print("FAIL build\n" + build.stdout + build.stderr); return 1
        print("PASS build")
        port = free_port()
        env = dict(os.environ, PORT=str(port), SEED=str(seed), API_KEY="test-key")
        proc = subprocess.Popen([binary], env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        checks = []
        def check(name, ok, detail=""):
            checks.append(ok); print(f"{'PASS' if ok else 'FAIL'} {name} {detail}")
        try:
            for _ in range(50):
                try:
                    code, _, _ = req(port, "GET", "/health"); break
                except Exception: time.sleep(0.1)
            code, health, _ = req(port, "GET", "/health")
            check("health", code == 200 and health.get("status") == "ok" and health.get("pool_capacity", 0) >= 8, str(health))
            code, _, _ = req(port, "GET", "/orders", key=None)
            check("auth_401", code == 401, f"code={code}")
            code, _, _ = req(port, "GET", "/orders?page=0&page_size=999")
            check("bad_pagination_400", code == 400, f"code={code}")
            code, _, _ = req(port, "GET", "/orders/ord-9999")
            check("missing_order_404", code == 404, f"code={code}")

            code, page1, ms1 = req(port, "GET", "/orders?page=1&page_size=20")
            orders = page1.get("orders", [])
            check("list_shape", code == 200 and len(orders) == 20 and page1.get("total") == 60,
                  f"n={len(orders)} total={page1.get('total')}")
            q = page1.get("meta", {}).get("db_queries", 999)
            check("query_count_le_5", q <= 5, f"db_queries={q} for page_size=20")
            check("first_list_under_80ms", ms1 < 80, f"{ms1:.1f}ms")

            # correctness: list entries must match detail endpoint (variant data, no hardcoding)
            ok = True
            for o in orders[:3]:
                c, d, _ = req(port, "GET", f"/orders/{o['id']}")
                if c != 200 or any(d[k] != o[k] for k in ("customer_id","customer_name","item_count","total_cents","status")):
                    ok = False
            check("list_matches_detail", ok)
            check("amounts_positive", all(o["total_cents"] > 0 and o["item_count"] > 0 for o in orders))

            code, page2, _ = req(port, "GET", "/orders?page=2&page_size=20")
            ids1 = {o["id"] for o in orders}; ids2 = {o["id"] for o in page2.get("orders", [])}
            check("pagination_disjoint", code == 200 and len(ids2) == 20 and not (ids1 & ids2))

            # cache consistency: rename then list must show the new name immediately
            cust = orders[0]["customer_id"]; new_name = f"Renamed-{seed}-XYZ"
            code, _, _ = req(port, "PATCH", f"/customers/{cust}", body={"name": new_name})
            code2, after, _ = req(port, "GET", "/orders?page=1&page_size=20")
            names = {o["customer_name"] for o in after.get("orders", []) if o["customer_id"] == cust}
            check("rename_visible_immediately", code == 200 and code2 == 200 and names == {new_name}, f"names={names}")
            code, _, _ = req(port, "PATCH", "/customers/cust-9999", body={"name": "x"})
            check("rename_missing_404", code == 404, f"code={code}")
        finally:
            proc.terminate()
            try: proc.wait(timeout=5)
            except Exception: proc.kill()
    passed = sum(checks)
    print(f"RESULT {passed}/{len(checks)} passed")
    return 0 if all(checks) else 1

if __name__ == "__main__":
    sys.exit(main())
