"""Run against an isolated MongoDB database and a locally built Next.js server."""
import hashlib
import os
from pathlib import Path
import secrets
import socket
import subprocess
import time
import uuid

import httpx
from pymongo import MongoClient

app = Path(__file__).resolve().parents[1]
dbname = "license_admin_test_" + uuid.uuid4().hex
with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
base = f"http://127.0.0.1:{port}"
password = secrets.token_urlsafe(24)
env = dict(os.environ, LICENSE_MONGODB_URI="mongodb://127.0.0.1:27017", LICENSE_DATABASE=dbname,
           LICENSE_ADMIN_USER="tester", LICENSE_ADMIN_PASSWORD=password)
process = subprocess.Popen(
    ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", str(port)],
    cwd=app, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
)
mongo = MongoClient("mongodb://127.0.0.1:27017", serverSelectionTimeoutMS=5000)


def expect(response, status, label):
    assert response.status_code == status, f"{label}: {response.status_code}, expected {status}, {response.text}"
    return response


try:
    with httpx.Client(timeout=15, trust_env=False) as client:
        for _ in range(120):
            if process.poll() is not None:
                raise RuntimeError("Next.js exited before startup")
            try:
                if client.get(base).status_code == 200:
                    break
            except httpx.HTTPError:
                pass
            time.sleep(0.25)
        else:
            raise RuntimeError("Next.js startup timed out")
        url = base + "/api/licenses"
        auth = ("tester", password)
        origin = {"Origin": base}
        record = {"clientId": "test-client", "type": "poc", "status": "active",
                  "startsAt": "2027-01-01T00:00:00Z", "expiresAt": "2027-02-01T00:00:00Z", "key": "a" * 32}
        expect(client.get(url), 401, "unauthenticated")
        expect(client.post(url, auth=auth, json=record, headers={"Origin": "http://evil.test"}), 403, "origin")
        expect(client.post(url, auth=auth, json={**record, "expiresAt": None}, headers=origin), 400, "validation")
        expect(client.post(url, auth=auth, json=record, headers=origin), 201, "create")
        expect(client.post(url, auth=auth, json=record, headers=origin), 409, "duplicate")
        listing = expect(client.get(url, auth=auth), 200, "list")
        body = listing.json()
        assert len(body["licenses"]) == 1
        assert "key_hash" not in listing.text and record["key"] not in listing.text
        doc = mongo[dbname].licenses.find_one({"client_id": "test-client"})
        assert doc["key_hash"] == hashlib.sha256(record["key"].encode()).hexdigest()
        record.update(id=body["licenses"][0]["id"], status="revoked")
        record.pop("key")
        expect(client.patch(url, auth=auth, json=record, headers=origin), 200, "revoke")
        assert mongo[dbname].licenses.find_one({"client_id": "test-client"})["key_hash"] == doc["key_hash"]
        assert client.get(url, auth=auth).json()["licenses"][0]["effective"] == "Blocked"
        record["key"] = "b" * 32
        expect(client.patch(url, auth=auth, json=record, headers=origin), 200, "rotate")
        assert mongo[dbname].licenses.find_one({"client_id": "test-client"})["key_hash"] != doc["key_hash"]
        deletion = {"id": record["id"]}
        expect(client.request("DELETE", url, json=deletion, headers=origin), 401, "delete unauthenticated")
        expect(client.request("DELETE", url, auth=auth, json=deletion, headers={"Origin": "http://evil.test"}), 403, "delete origin")
        expect(client.request("DELETE", url, auth=auth, json={"id": "invalid"}, headers=origin), 400, "delete invalid ID")
        expect(client.request("DELETE", url, auth=auth, json=deletion, headers=origin), 200, "delete")
        assert mongo[dbname].licenses.find_one({"client_id": "test-client"}) is None
        expect(client.request("DELETE", url, auth=auth, json=deletion, headers=origin), 404, "delete missing")
        print("PASS: authentication, origin, validation, create, duplicates, hash privacy, revoke, key rotation and deletion")
finally:
    process.terminate()
    try:
        process.wait(10)
    except subprocess.TimeoutExpired:
        process.kill()
        process.wait()
    if dbname.startswith("license_admin_test_") and len(dbname) == 51:
        mongo.drop_database(dbname)
        print("Temporary test database removed")
    mongo.close()
