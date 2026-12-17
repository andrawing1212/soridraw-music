#!/usr/bin/env python3
"""One approved #1993 default Firestore Rules transition. Never reads user data."""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener

PROJECT = "soridraw-app-866a5"
RELEASE = f"projects/{PROJECT}/releases/cloud.firestore"
PREFIX = f"projects/{PROJECT}/rulesets/"
OLD = PREFIX + "1dd01880-b15a-40f8-b662-0e2c9093938f"
OLD_SHA = "434e924769e747c16edc30c9d90c25ea9e16431d6ddc03312c9c2756f6ad00b0"
NEW_SHA = "b006b9b2a83e45eaa227dd3988adbceaa040ae96bea9d6d4d9b7823c33eeed2b"
OLD_COMMIT = "70b9c91ed209573c76723cec1fccf70af1dd4787"
NEW_COMMIT = "75ff9f62280c08cdb2b97457cf13f5d7732889c8"
NEW_BLOB = "3a6b5426f812114eb104f8b1ddbc97353e4cb501"
API = "https://firebaserules.googleapis.com/v1/"
IAM = f"https://cloudresourcemanager.googleapis.com/v1/projects/{PROJECT}:testIamPermissions"
REQUIRED = {"firebaserules.releases.get", "firebaserules.releases.update",
            "firebaserules.rulesets.get", "firebaserules.rulesets.create"}


class Hold(Exception):
    pass


def require(condition, code):
    if not condition:
        raise Hold(code)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def valid_id(name):
    return isinstance(name, str) and re.fullmatch(
        re.escape(PREFIX) + r"[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", name
    ) is not None


def rules_hash(call, name):
    require(valid_id(name), "RULESET_ID_HOLD")
    doc = call("GET", API + name)
    require(doc.get("name") == name, "RULESET_NAME_HOLD")
    files = doc.get("source", {}).get("files", [])
    require(isinstance(files, list) and len(files) == 1, "RULESET_FILE_COUNT_HOLD")
    require(isinstance(files[0], dict) and isinstance(files[0].get("content"), str),
            "RULESET_CONTENT_HOLD")
    return sha(files[0]["content"].encode("utf-8"))


def active(call):
    doc = call("GET", API + RELEASE)
    require(doc.get("name") == RELEASE, "RELEASE_NAME_HOLD")
    name = doc.get("rulesetName")
    return name, rules_hash(call, name)


def apply(call, raw, recheck=lambda: None):
    require(sha(raw) == NEW_SHA, "CANDIDATE_HASH_HOLD")
    current = active(call)
    if current[1] == NEW_SHA:
        print("ALREADY_EXACT", current[0], NEW_SHA, flush=True)
        return "ALREADY_EXACT"
    require(current == (OLD, OLD_SHA), "ACTIVE_BASELINE_DRIFT_HOLD")
    require(rules_hash(call, OLD) == OLD_SHA, "ROLLBACK_SOURCE_HOLD")
    permissions = call("POST", IAM, {"permissions": sorted(REQUIRED)})
    require(REQUIRED <= set(permissions.get("permissions", [])), "EXISTING_IAM_HOLD")
    recheck()
    require(active(call) == (OLD, OLD_SHA), "PRE_CREATE_DRIFT_HOLD")
    print("ROLLBACK_RULESET", OLD, OLD_SHA, flush=True)
    # One create call. No automatic retries on transport errors.
    created = call("POST", API + f"projects/{PROJECT}/rulesets",
                   {"source": {"files": [{"name": "firestore.rules",
                                           "content": raw.decode("utf-8")}]}})
    new = created.get("name")
    require(valid_id(new) and new != OLD, "CREATED_ID_HOLD")
    print("CREATED_INACTIVE_RULESET", new, flush=True)
    require(rules_hash(call, new) == NEW_SHA, "CREATED_SOURCE_HOLD")
    recheck()
    require(active(call) == (OLD, OLD_SHA), "PRE_PATCH_DRIFT_HOLD")
    # Firebase Rules Release PATCH has no compare-and-swap field. External
    # writers must have acknowledged handoff; workflow concurrency alone is not
    # a cross-system lock. Never replace a third-party active version.
    try:
        call("PATCH", API + RELEASE, {
            "release": {"name": RELEASE, "rulesetName": new},
            "updateMask": "rulesetName",
        })
    except Hold:
        print("PATCH_RESPONSE_UNCERTAIN_READBACK_ONLY", flush=True)
    observed = active(call)  # authoritative readback, not a PATCH retry
    require(observed == (new, NEW_SHA), "POSTFLIGHT_HOLD_NO_RETRY")
    print("APPLIED_EXACT", new, NEW_SHA, flush=True)
    return "APPLIED_EXACT"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def transport(token):
    opener = build_opener(NoRedirect())

    def call(method, url, payload=None):
        # Fixed hosts and endpoint paths, no redirect or arbitrary URL input.
        if url == IAM:
            require(method == "POST" and payload == {"permissions": sorted(REQUIRED)}, "IAM_SCOPE_HOLD")
        elif url == API + RELEASE:
            require(method in ("GET", "PATCH"), "RELEASE_METHOD_HOLD")
            if method == "PATCH":
                require(payload.get("updateMask") == "rulesetName" and
                        payload.get("release", {}).get("name") == RELEASE and
                        valid_id(payload["release"].get("rulesetName")), "PATCH_SCOPE_HOLD")
        elif url == API + f"projects/{PROJECT}/rulesets":
            require(method == "POST" and sha(payload["source"]["files"][0]["content"].encode()) == NEW_SHA,
                    "CREATE_SCOPE_HOLD")
        else:
            require(method == "GET" and url.startswith(API) and valid_id(url[len(API):]),
                    "ENDPOINT_SCOPE_HOLD")
        req = Request(url, method=method,
                      data=None if payload is None else json.dumps(payload).encode("utf-8"),
                      headers={"Authorization": "Bearer " + token, "Accept": "application/json",
                               "Content-Type": "application/json"})
        try:
            with opener.open(req, timeout=30) as response:
                require(response.status in (200, 201), "HTTP_STATUS_HOLD")
                value = json.load(response)
                require(isinstance(value, dict), "RESPONSE_SHAPE_HOLD")
                return value
        except HTTPError as exc:
            raise Hold(f"{method}_HTTP_{exc.code}_HOLD") from None
        except (URLError, TimeoutError, OSError, ValueError):
            raise Hold(f"{method}_TRANSPORT_OR_RESPONSE_HOLD") from None
    return call


def git(*args):
    return subprocess.check_output(["git", *args], stderr=subprocess.DEVNULL, timeout=20)


def pinned_source():
    raw = git("show", NEW_COMMIT + ":firestore.rules")
    require(sha(raw) == NEW_SHA, "PINNED_SHA256_HOLD")
    require(git("rev-parse", NEW_COMMIT + ":firestore.rules").decode().strip() == NEW_BLOB,
            "PINNED_BLOB_HOLD")
    require(git("rev-parse", "HEAD:firestore.rules").decode().strip() == NEW_BLOB,
            "CURRENT_RULES_BLOB_HOLD")
    require(Path("firestore.rules").read_bytes() == raw, "WORKTREE_RULES_HOLD")
    return raw


def recheck_main():
    expected = os.environ["GITHUB_SHA"]
    require(os.environ.get("GITHUB_REF") == "refs/heads/main" and
            os.environ.get("GITHUB_RUN_ATTEMPT") == "1" and
            git("rev-parse", "HEAD").decode().strip() == expected, "TRUSTED_MAIN_HOLD")
    live = subprocess.check_output(
        ["gh", "api", "repos/andrawing1212/soridraw-music/git/ref/heads/main", "--jq", ".object.sha"],
        stderr=subprocess.DEVNULL, text=True, timeout=20).strip()
    require(live == expected, "MAIN_MOVED_HOLD")
    pinned_source()
    for path in ("scripts/gemini-1993-firestore-once.py",
                 ".github/workflows/gemini-1993-firestore-once.yml"):
        require(git("hash-object", "--no-filters", path) == git("rev-parse", "HEAD:" + path),
                "CONTROLLER_BLOB_HOLD")


def selftest(raw):
    old_raw = git("show", OLD_COMMIT + ":firestore.rules")
    require(sha(old_raw) == OLD_SHA, "OLD_FIXTURE_HASH_HOLD")
    new = PREFIX + "11111111-1111-1111-1111-111111111111"
    other = PREFIX + "22222222-2222-2222-2222-222222222222"

    class Fake:
        def __init__(self, mode):
            self.mode, self.live, self.writes = mode, OLD, []
            self.sources = {OLD: old_raw, new: raw, other: b"other"}
            if mode == "already":
                self.live = new
            if mode == "drift":
                self.live = other

        def __call__(self, method, url, payload=None):
            if url == IAM:
                return {"permissions": [] if self.mode == "denied" else sorted(REQUIRED)}
            if method == "GET" and url == API + RELEASE:
                return {"name": RELEASE, "rulesetName": self.live}
            if method == "GET":
                name = url[len(API):]
                return {"name": name, "source": {"files": [{"content": self.sources[name].decode()}]}}
            self.writes.append(method)
            if method == "POST":
                require(payload["source"]["files"][0]["content"].encode() == raw, "TEST_CREATE")
                if self.mode == "post_create_drift":
                    self.live = other
                if self.mode == "bad_created":
                    self.sources[new] = b"bad"
                if self.mode == "create_unknown":
                    raise Hold("TEST_CREATE_UNKNOWN")
                return {"name": new}
            require(method == "PATCH" and url == API + RELEASE and payload == {
                "release": {"name": RELEASE, "rulesetName": new}, "updateMask": "rulesetName"}, "TEST_PATCH")
            if self.mode == "patch_failed":
                raise Hold("TEST_PATCH_FAILED")
            self.live = new
            if self.mode == "patch_ambiguous_success":
                raise Hold("TEST_PATCH_UNKNOWN")
            return {"name": RELEASE, "rulesetName": new}

    for mode, expected, writes in [
        ("normal", "APPLIED_EXACT", ["POST", "PATCH"]),
        ("already", "ALREADY_EXACT", []),
        ("drift", "ACTIVE_BASELINE_DRIFT_HOLD", []),
        ("denied", "EXISTING_IAM_HOLD", []),
        ("post_create_drift", "PRE_PATCH_DRIFT_HOLD", ["POST"]),
        ("bad_created", "CREATED_SOURCE_HOLD", ["POST"]),
        ("create_unknown", "TEST_CREATE_UNKNOWN", ["POST"]),
        ("patch_failed", "POSTFLIGHT_HOLD_NO_RETRY", ["POST", "PATCH"]),
        ("patch_ambiguous_success", "APPLIED_EXACT", ["POST", "PATCH"]),
    ]:
        fake = Fake(mode)
        try:
            result = apply(fake, raw)
        except Hold as exc:
            result = str(exc)
        require(result == expected and fake.writes == writes, "SELFTEST_" + mode)
    fake = Fake("normal")
    try:
        apply(fake, b"not-approved")
    except Hold as exc:
        require(str(exc) == "CANDIDATE_HASH_HOLD" and not fake.writes, "SELFTEST_UNPINNED")
    else:
        raise Hold("SELFTEST_UNPINNED")
    print("GEMINI_1993_OFFLINE_GUARDS=10/10_PASS")


if __name__ == "__main__":
    try:
        raw = pinned_source()
        if sys.argv[1:] == ["--self-test"]:
            selftest(raw)
        elif sys.argv[1:] == ["--apply"]:
            recheck_main()
            token = subprocess.check_output(["gcloud", "auth", "print-access-token"],
                                            stderr=subprocess.DEVNULL, text=True, timeout=20).strip()
            require(bool(token), "AUTH_HOLD")
            apply(transport(token), raw, recheck_main)
        else:
            raise Hold("EXACT_MODE_REQUIRED")
    except Hold as exc:
        print("HOLD", str(exc), flush=True)
        sys.exit(2)
    except Exception as exc:
        print("HOLD", type(exc).__name__, "NO_BLIND_RETRY", flush=True)
        sys.exit(2)
