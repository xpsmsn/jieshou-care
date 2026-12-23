#!/usr/bin/env python3
"""接手 · PocketBase 集合初始化（幂等）

用法（在部署 PocketBase 的机器上运行）：
  PB_URL=http://127.0.0.1:18090 PB_ADMIN_EMAIL=... PB_ADMIN_PASSWORD=... python3 setup_collections.py
或读取 PocketBase 的 .env：
  python3 setup_collections.py --env-file /opt/pocketbase/.env --url http://127.0.0.1:18090

只创建缺失的业务集合；已存在的集合不覆盖，避免误改线上数据。
"""
import argparse
import json
import os
import sys
import urllib.error
import urllib.request


def load_env_file(path):
    env = {}
    with open(path, "r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def request(base, method, path, data=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = token
    body = json.dumps(data, ensure_ascii=False).encode("utf-8") if data is not None else None
    req = urllib.request.Request(base + path, data=body, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            raw = resp.read().decode("utf-8") or "{}"
            return resp.status, json.loads(raw)
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode("utf-8") or "{}"
        try:
            parsed = json.loads(raw)
        except Exception:
            parsed = {"raw": raw}
        return exc.code, parsed


COLLECTIONS = [
    {
        "name": "families",
        "type": "base",
        "listRule": None, "viewRule": None, "createRule": None, "updateRule": None, "deleteRule": None,
        "fields": [
            {"name": "name", "type": "text", "required": True, "min": 1, "max": 60},
            {"name": "owner", "type": "text", "required": True, "min": 1, "max": 40},
            {"name": "snapshot", "type": "text", "required": False, "max": 2000000},
            {"name": "rev", "type": "number", "required": True, "min": 0, "onlyInt": True},
            {"name": "updated_by", "type": "text", "required": False, "max": 40},
            {"name": "rev_at", "type": "text", "required": False, "max": 40},
        ],
        "indexes": [],
    },
    {
        "name": "family_members",
        "type": "base",
        "listRule": None, "viewRule": None, "createRule": None, "updateRule": None, "deleteRule": None,
        "fields": [
            {"name": "family", "type": "text", "required": True, "min": 1, "max": 40},
            {"name": "user", "type": "text", "required": True, "min": 1, "max": 40},
            {"name": "role", "type": "select", "required": True, "maxSelect": 1,
             "values": ["owner", "co-caregiver", "viewer", "temporary"]},
            {"name": "display_name", "type": "text", "required": False, "max": 30},
            {"name": "joined_at", "type": "text", "required": False, "max": 40},
        ],
        "indexes": [
            "CREATE UNIQUE INDEX `idx_jieshou_members_user` ON `family_members` (`user`)",
            "CREATE INDEX `idx_jieshou_members_family` ON `family_members` (`family`)",
        ],
    },
    {
        "name": "family_invites",
        "type": "base",
        "listRule": None, "viewRule": None, "createRule": None, "updateRule": None, "deleteRule": None,
        "fields": [
            {"name": "family", "type": "text", "required": True, "min": 1, "max": 40},
            {"name": "code", "type": "text", "required": True, "min": 6, "max": 12},
            {"name": "role", "type": "select", "required": True, "maxSelect": 1,
             "values": ["co-caregiver", "viewer", "temporary"]},
            {"name": "created_by", "type": "text", "required": False, "max": 40},
            {"name": "expires_at", "type": "text", "required": False, "max": 40},
            {"name": "used_by", "type": "text", "required": False, "max": 40},
            {"name": "used_at", "type": "text", "required": False, "max": 40},
            {"name": "status", "type": "select", "required": True, "maxSelect": 1,
             "values": ["active", "used", "revoked"]},
            {"name": "note", "type": "text", "required": False, "max": 60},
        ],
        "indexes": [
            "CREATE UNIQUE INDEX `idx_jieshou_invites_code` ON `family_invites` (`code`)",
            "CREATE INDEX `idx_jieshou_invites_family` ON `family_invites` (`family`)",
        ],
    },
]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--env-file", default="")
    parser.add_argument("--url", default=os.environ.get("PB_URL", "http://127.0.0.1:18090"))
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    env = {}
    if args.env_file:
        env.update(load_env_file(args.env_file))
    env.update(os.environ)
    base = args.url.rstrip("/")

    email = env.get("PB_ADMIN_EMAIL", "")
    password = env.get("PB_ADMIN_PASSWORD", "")
    if not email or not password:
        print("缺少 PB_ADMIN_EMAIL / PB_ADMIN_PASSWORD，或 --env-file 未包含这两个值", file=sys.stderr)
        return 2

    st, auth = request(base, "POST", "/api/collections/_superusers/auth-with-password", {"identity": email, "password": password})
    if st != 200 or "token" not in auth:
        print("管理员登录失败：", st, auth.get("message", ""), file=sys.stderr)
        return 1
    token = auth["token"]

    st, cols = request(base, "GET", "/api/collections?perPage=200", token=token)
    if st != 200:
        print("读取集合失败：", st, cols, file=sys.stderr)
        return 1
    existing = {c["name"] for c in cols.get("items", [])}
    print("现有集合：", ", ".join(sorted(existing)))

    failed = 0
    for schema in COLLECTIONS:
        name = schema["name"]
        if name in existing:
            print(f"- 已存在，跳过：{name}")
            continue
        if args.dry_run:
            print(f"- 将创建：{name}")
            continue
        st, res = request(base, "POST", "/api/collections", schema, token=token)
        if st in (200, 201):
            print(f"+ 已创建：{name} (fields={len(res.get('fields', []))})")
        else:
            failed += 1
            print(f"! 创建失败：{name} -> {st} {json.dumps(res, ensure_ascii=False)[:900]}", file=sys.stderr)

    # 内部准入：禁止客户端直连注册/改资料，仅允许已批准（verified=true）的账号走登录/续期；增加 approved_at 记录首次批准时间
    st, users = request(base, "GET", "/api/collections/users", token=token)
    if st == 200:
        names = [f.get("name") for f in users.get("fields", [])]
        print("users：createRule=%r passwordAuth=%s fields=%s" % (
            users.get("createRule"), users.get("passwordAuth", {}).get("enabled"), names))
        fields = users.get("fields", [])
        if "approved_at" not in names:
            fields.append({"name": "approved_at", "type": "text", "required": False, "max": 40})
        patch = {
            "listRule": None,
            "viewRule": "id = @request.auth.id",
            "createRule": None,
            "updateRule": None,
            "deleteRule": None,
            "authRule": "verified = true",
            "fields": fields,
        }
        if not args.dry_run:
            st2, res2 = request(base, "PATCH", "/api/collections/" + users["id"], patch, token=token)
            if st2 in (200, 201, 204):
                print("users 准入策略已更新：仅管理员批准的 verified=true 账号可登录")
            else:
                failed += 1
                print("! users 准入策略更新失败：", st2, json.dumps(res2, ensure_ascii=False)[:900], file=sys.stderr)
    # family_members：身份选择（identity）与家庭管理员（is_owner）
    st, fm = request(base, "GET", "/api/collections/family_members", token=token)
    if st == 200:
        fnames = [f.get("name") for f in fm.get("fields", [])]
        changed = False
        fields = fm.get("fields", [])
        if "identity" not in fnames:
            fields.append({"name": "identity", "type": "select", "required": False, "maxSelect": 1,
                           "values": ["mom", "dad", "viewer", "helper"]})
            changed = True
        if "is_owner" not in fnames:
            fields.append({"name": "is_owner", "type": "bool", "required": False})
            changed = True
        if changed and not args.dry_run:
            st2, res2 = request(base, "PATCH", "/api/collections/" + fm["id"], {"fields": fields}, token=token)
            if st2 in (200, 201, 204):
                print("family_members 身份/管理员字段已补齐")
            else:
                failed += 1
                print("! family_members 字段更新失败：", st2, json.dumps(res2, ensure_ascii=False)[:900], file=sys.stderr)
        elif changed:
            print("family_members 将补齐 identity/is_owner")
        else:
            print("family_members 身份/管理员字段已存在")

    # family_invites：允许邀请“妈妈（数据所有者）”
    st, inv = request(base, "GET", "/api/collections/family_invites", token=token)
    if st == 200:
        fields = inv.get("fields", [])
        role_field = next((f for f in fields if f.get("name") == "role"), None)
        if role_field is not None and "owner" not in role_field.get("values", []):
            role_field["values"] = ["owner"] + list(role_field.get("values", []))
            if not args.dry_run:
                st2, res2 = request(base, "PATCH", "/api/collections/" + inv["id"], {"fields": fields}, token=token)
                if st2 in (200, 201, 204):
                    print("family_invites 已支持邀请妈妈（owner）")
                else:
                    failed += 1
                    print("! family_invites 角色更新失败：", st2, json.dumps(res2, ensure_ascii=False)[:900], file=sys.stderr)
            else:
                print("family_invites 将支持邀请妈妈（owner）")
        else:
            print("family_invites 邀请角色已包含妈妈（owner）")

    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
