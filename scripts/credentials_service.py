"""
Credentials Service and Gmail Client for Personal Assistant.
Handles:
- Documenting Firebase Service Account & Gmail OAuth Client configurations
- Testing Firebase Realtime Database connectivity and Gmail OAuth configurations
- Authorizing and fetching the top 10 emails via Gmail API using gmail_oauth_client.json
"""

import os
import sys
import json
import time
import urllib.request
import urllib.parse
import urllib.error
import webbrowser
from http.server import HTTPServer, BaseHTTPRequestHandler
import threading
from typing import Dict, Any, List, Optional

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
CREDENTIALS_DIR = os.path.join(REPO_ROOT, "credentials")
EMAIL_CREDENTIALS_DIR = os.path.join(REPO_ROOT, "tauri-email", "credentials")

def get_token_file_path() -> str:
    env_token = os.getenv("GMAIL_TOKEN_FILE")
    if env_token:
        return env_token if os.path.isabs(env_token) else os.path.join(REPO_ROOT, env_token)
    for candidate in [
        os.path.join(EMAIL_CREDENTIALS_DIR, "gmail_token.json"),
        os.path.join(CREDENTIALS_DIR, "gmail_token.json"),
    ]:
        if os.path.exists(candidate):
            return candidate
    return os.path.join(EMAIL_CREDENTIALS_DIR, "gmail_token.json")

TOKEN_FILE = get_token_file_path()
GMAIL_CLIENT_FILES = [
    os.path.join(EMAIL_CREDENTIALS_DIR, "gmail_oauth_client.json"),
    os.path.join(CREDENTIALS_DIR, "gmail_oauth_client.json"),
]
FIREBASE_PROD_FILE = os.path.join(CREDENTIALS_DIR, "fogcitymarathoner-2a35f802a83d.json")
FIREBASE_DEV_FILE = os.path.join(CREDENTIALS_DIR, "fogcitymarathoner-dev-b59f564b7b1b.json")
DATABASE_URL_PROD = os.getenv("DATABASE_URL", "https://fogcitymarathoner-default-rtdb.firebaseio.com")
DATABASE_URL_DEV = os.getenv("DATABASE_URL_DEV", "https://fogcitymarathoner-dev-default-rtdb.firebaseio.com")
DEFAULT_GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.modify"


def get_gmail_client_path() -> Optional[str]:
    env_file = os.getenv("GMAIL_CLIENT_SECRET_FILE")
    if env_file:
        resolved = env_file if os.path.isabs(env_file) else os.path.join(REPO_ROOT, env_file)
        if os.path.exists(resolved):
            return resolved
    for path in GMAIL_CLIENT_FILES:
        if os.path.exists(path):
            return path
    return None


def inspect_service_account(path: str, default_db_url: str) -> Dict[str, Any]:
    info = {
        "exists": os.path.exists(path),
        "file_name": os.path.basename(path),
        "file_path": path,
        "database_url": default_db_url,
        "type": "Unknown",
        "project_id": "Unknown",
        "client_email": "Unknown",
        "private_key_id": "",
    }
    if info["exists"]:
        try:
            with open(path, "r", encoding="utf-8") as f:
                data = json.load(f)
                info["type"] = data.get("type", "service_account")
                info["project_id"] = data.get("project_id", "Unknown")
                info["client_email"] = data.get("client_email", "Unknown")
                pk_id = data.get("private_key_id", "")
                info["private_key_id"] = (pk_id[:12] + "...") if pk_id else ""
        except Exception as e:
            info["error"] = str(e)
    return info


def get_credentials_documentation() -> Dict[str, Any]:
    prod_info = inspect_service_account(FIREBASE_PROD_FILE, DATABASE_URL_PROD)
    dev_info = inspect_service_account(FIREBASE_DEV_FILE, DATABASE_URL_DEV)

    gmail_path = get_gmail_client_path()
    has_token = os.path.exists(TOKEN_FILE)
    gmail_info = {
        "exists": False,
        "file_name": os.path.basename(gmail_path) if gmail_path else "gmail_oauth_client.json",
        "file_path": gmail_path or os.path.join(CREDENTIALS_DIR, "gmail_oauth_client.json"),
        "client_id": "Unknown",
        "project_id": "Unknown",
        "auth_uri": "Unknown",
        "token_uri": "Unknown",
        "redirect_uris": [],
        "scopes": [DEFAULT_GMAIL_SCOPE],
        "token_file": TOKEN_FILE,
        "has_token": has_token,
    }
    if gmail_path and os.path.exists(gmail_path):
        try:
            with open(gmail_path, "r", encoding="utf-8") as f:
                data = json.load(f)
                installed = data.get("installed") or data.get("web") or {}
                gmail_info["exists"] = True
                gmail_info["client_id"] = installed.get("client_id", "Unknown")
                gmail_info["project_id"] = installed.get("project_id", "Unknown")
                gmail_info["auth_uri"] = installed.get("auth_uri", "https://accounts.google.com/o/oauth2/auth")
                gmail_info["token_uri"] = installed.get("token_uri", "https://oauth2.googleapis.com/token")
                gmail_info["redirect_uris"] = installed.get("redirect_uris", [])
        except Exception as e:
            gmail_info["error"] = str(e)

    return {
        "credentials_dir": CREDENTIALS_DIR,
        "firebase": prod_info,
        "firebase_prod": prod_info,
        "firebase_dev": dev_info,
        "gmail": gmail_info,
    }


def _test_single_firebase_account(label: str, info: Dict[str, Any]) -> Dict[str, Any]:
    if not info.get("exists"):
        return {
            "success": False,
            "message": f"{label} service account file not found: {info.get('file_path')}",
            "file_name": info.get("file_name"),
        }
    try:
        import firebase_admin
        from firebase_admin import credentials, db

        test_app_name = f"test_{label}_{int(time.time() * 1000)}"
        cred = credentials.Certificate(info["file_path"])
        app = firebase_admin.initialize_app(
            cred,
            {"databaseURL": info["database_url"]},
            name=test_app_name,
        )
        try:
            root_ref = db.reference("/", app=app)
            data = root_ref.get(shallow=True)
            keys = list(data.keys()) if isinstance(data, dict) else []
            return {
                "success": True,
                "message": f"Successfully authenticated and queried {label} RTDB. Root keys: {keys}",
                "project_id": info["project_id"],
                "client_email": info["client_email"],
                "file_name": info["file_name"],
                "root_keys": keys,
            }
        finally:
            firebase_admin.delete_app(app)
    except Exception as e:
        return {
            "success": False,
            "message": f"{label} test failed: {e}",
            "file_name": info.get("file_name"),
        }


def test_credentials() -> Dict[str, Any]:
    doc = get_credentials_documentation()
    results: Dict[str, Any] = {
        "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
        "firebase": {},
        "firebase_prod": {},
        "firebase_dev": {},
        "gmail": {},
        "overall_success": True,
    }

    # 1. Test Firebase Prod Credentials
    results["firebase_prod"] = _test_single_firebase_account("Firebase Prod", doc["firebase_prod"])
    results["firebase"] = results["firebase_prod"]
    if not results["firebase_prod"]["success"]:
        results["overall_success"] = False

    # 2. Test Firebase Dev Credentials (fogcitymarathoner-dev-b59f564b7b1b.json)
    results["firebase_dev"] = _test_single_firebase_account("Firebase Dev", doc["firebase_dev"])
    if not results["firebase_dev"]["success"]:
        results["overall_success"] = False

    # 3. Test Gmail Client Configuration
    gmail_path = doc["gmail"]["file_path"]
    if not doc["gmail"]["exists"]:
        results["gmail"] = {
            "success": False,
            "message": f"Gmail client secret file not found: {gmail_path}",
        }
        results["overall_success"] = False
    else:
        client_id = doc["gmail"]["client_id"]
        if client_id and client_id != "Unknown":
            token_status = "Token file present" if doc["gmail"]["has_token"] else "No active token (authorization required to list emails)"
            results["gmail"] = {
                "success": True,
                "message": f"Gmail OAuth client config valid for project '{doc['gmail']['project_id']}'. {token_status}",
                "client_id": client_id,
                "has_token": doc["gmail"]["has_token"],
            }
        else:
            results["gmail"] = {
                "success": False,
                "message": "Gmail client config missing client_id.",
            }
            results["overall_success"] = False

    return results


class OAuthCallbackHandler(BaseHTTPRequestHandler):
    auth_code: Optional[str] = None
    auth_error: Optional[str] = None
    callback_done = threading.Event()

    def do_GET(self):
        query = urllib.parse.urlparse(self.path).query
        params = urllib.parse.parse_qs(query)

        if "code" in params:
            OAuthCallbackHandler.auth_code = params["code"][0]
            html = """
            <html>
            <body style="font-family: sans-serif; background: #1a1d24; color: #e8eaed; padding: 2rem; text-align: center;">
                <h1 style="color: #81c995;">Authorization Successful!</h1>
                <p>Gmail OAuth token obtained. You may close this tab and return to Personal Assistant.</p>
            </body>
            </html>
            """
            body = html.encode("utf-8")
            self.close_connection = True
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Connection", "close")
            self.end_headers()
            self.wfile.write(body)
            self.wfile.flush()
            OAuthCallbackHandler.callback_done.set()
        elif "error" in params:
            OAuthCallbackHandler.auth_error = params["error"][0]
            body = b"Authorization failed or was denied."
            self.close_connection = True
            self.send_response(400)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Connection", "close")
            self.end_headers()
            self.wfile.write(body)
            self.wfile.flush()
            OAuthCallbackHandler.callback_done.set()
        else:
            self.close_connection = True
            self.send_response(404)
            self.send_header("Connection", "close")
            self.end_headers()

    def log_message(self, format, *args):
        pass


def _refresh_access_token(client_info: Dict[str, Any], refresh_token: str) -> Optional[Dict[str, Any]]:
    token_uri = client_info.get("token_uri", "https://oauth2.googleapis.com/token")
    data = urllib.parse.urlencode({
        "client_id": client_info["client_id"],
        "client_secret": client_info["client_secret"],
        "refresh_token": refresh_token,
        "grant_type": "refresh_token",
    }).encode("utf-8")

    req = urllib.request.Request(token_uri, data=data, method="POST")
    req.add_header("Content-Type", "application/x-www-form-urlencoded")
    try:
        with urllib.request.urlopen(req) as resp:
            token_data = json.loads(resp.read().decode("utf-8"))
            token_data["expires_at"] = time.time() + token_data.get("expires_in", 3600)
            if "refresh_token" not in token_data:
                token_data["refresh_token"] = refresh_token
            with open(TOKEN_FILE, "w", encoding="utf-8") as f:
                json.dump(token_data, f, indent=2)
            return token_data
    except Exception as e:
        print(f"Token refresh failed: {e}", file=sys.stderr)
        return None


def _get_valid_token(client_info: Dict[str, Any], interactive: bool = True, required_scope: Optional[str] = None) -> Optional[str]:
    needed_scope = required_scope or DEFAULT_GMAIL_SCOPE
    if os.path.exists(TOKEN_FILE):
        try:
            with open(TOKEN_FILE, "r", encoding="utf-8") as f:
                tokens = json.load(f)
            expires_at = tokens.get("expires_at", 0)
            granted_scopes = tokens.get("scope", "")
            has_scope = (needed_scope in granted_scopes) or ("https://mail.google.com/" in granted_scopes)
            if has_scope and expires_at > time.time() + 60 and "access_token" in tokens:
                return tokens["access_token"]
            if has_scope and "refresh_token" in tokens:
                refreshed = _refresh_access_token(client_info, tokens["refresh_token"])
                if refreshed and "access_token" in refreshed:
                    return refreshed["access_token"]
        except Exception:
            pass

    if not interactive:
        return None

    # Perform loopback OAuth flow
    port = 8085
    redirect_uri = f"http://localhost:{port}"
    OAuthCallbackHandler.auth_code = None
    OAuthCallbackHandler.auth_error = None
    OAuthCallbackHandler.callback_done.clear()

    try:
        server = HTTPServer(("localhost", port), OAuthCallbackHandler)
    except Exception:
        port = 8086
        redirect_uri = f"http://localhost:{port}"
        server = HTTPServer(("localhost", port), OAuthCallbackHandler)

    server_thread = threading.Thread(target=server.serve_forever)
    server_thread.daemon = True
    server_thread.start()

    auth_params = {
        "client_id": client_info["client_id"],
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": needed_scope,
        "access_type": "offline",
        "prompt": "consent",
    }
    auth_url = f"{client_info.get('auth_uri', 'https://accounts.google.com/o/oauth2/auth')}?{urllib.parse.urlencode(auth_params)}"
    webbrowser.open(auth_url)

    # Wait up to 120 seconds for callback
    OAuthCallbackHandler.callback_done.wait(timeout=120)

    server.shutdown()
    server.server_close()

    code = OAuthCallbackHandler.auth_code
    if not code:
        return None

    # Exchange code for token
    token_uri = client_info.get("token_uri", "https://oauth2.googleapis.com/token")
    token_payload = urllib.parse.urlencode({
        "code": code,
        "client_id": client_info["client_id"],
        "client_secret": client_info["client_secret"],
        "redirect_uri": redirect_uri,
        "grant_type": "authorization_code",
    }).encode("utf-8")

    req = urllib.request.Request(token_uri, data=token_payload, method="POST")
    req.add_header("Content-Type", "application/x-www-form-urlencoded")
    try:
        with urllib.request.urlopen(req) as resp:
            tokens = json.loads(resp.read().decode("utf-8"))
            tokens["expires_at"] = time.time() + tokens.get("expires_in", 3600)
            os.makedirs(os.path.dirname(TOKEN_FILE), exist_ok=True)
            with open(TOKEN_FILE, "w", encoding="utf-8") as f:
                json.dump(tokens, f, indent=2)
            return tokens.get("access_token")
    except urllib.error.HTTPError as e:
        err_msg = e.read().decode("utf-8", errors="replace")
        print(f"Token exchange HTTP error {e.code}: {err_msg}", file=sys.stderr)
        return None
    except Exception as e:
        print(f"Token exchange error: {e}", file=sys.stderr)
        return None

def list_gmail_messages(max_results: int = 10, label_id: Optional[str] = "INBOX", interactive: bool = True) -> Dict[str, Any]:
    client_path = get_gmail_client_path()
    if not client_path or not os.path.exists(client_path):
        return {
            "success": False,
            "error": "Gmail client secret file (gmail_oauth_client.json) not found in credentials folder.",
        }

    with open(client_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    client_info = data.get("installed") or data.get("web") or {}

    access_token = _get_valid_token(client_info, interactive=interactive, required_scope=DEFAULT_GMAIL_SCOPE)
    if not access_token:
        auth_params = {
            "client_id": client_info.get("client_id", ""),
            "redirect_uri": "http://localhost:8085",
            "response_type": "code",
            "scope": DEFAULT_GMAIL_SCOPE,
            "access_type": "offline",
            "prompt": "consent",
        }
        auth_url = f"{client_info.get('auth_uri', 'https://accounts.google.com/o/oauth2/auth')}?{urllib.parse.urlencode(auth_params)}"
        return {
            "success": False,
            "auth_required": True,
            "auth_url": auth_url,
            "error": "Gmail authorization required. A browser window was launched to complete login.",
        }

    # Fetch messages from Gmail API with limit and label
    query_params: Dict[str, Any] = {"maxResults": max(1, min(int(max_results), 500))}
    if label_id and label_id.strip().upper() != "ALL":
        query_params["labelIds"] = label_id.strip()

    list_url = f"https://gmail.googleapis.com/gmail/v1/users/me/messages?{urllib.parse.urlencode(query_params)}"
    req = urllib.request.Request(list_url)
    req.add_header("Authorization", f"Bearer {access_token}")

    try:
        with urllib.request.urlopen(req) as resp:
            list_res = json.loads(resp.read().decode("utf-8"))
    except Exception as e:
        return {
            "success": False,
            "error": f"Failed to list messages from Gmail API: {e}",
        }

    messages_meta = list_res.get("messages", [])
    emails: List[Dict[str, Any]] = []

    # Fetch user labels map to convert IDs to friendly names
    labels_map: Dict[str, str] = {}
    try:
        lbl_req = urllib.request.Request("https://gmail.googleapis.com/gmail/v1/users/me/labels")
        lbl_req.add_header("Authorization", f"Bearer {access_token}")
        with urllib.request.urlopen(lbl_req) as l_resp:
            l_data = json.loads(l_resp.read().decode("utf-8"))
            labels_map = {l["id"]: l.get("name", l["id"]) for l in l_data.get("labels", [])}
    except Exception:
        pass

    for item in messages_meta:
        msg_id = item.get("id")
        if not msg_id:
            continue
        msg_url = f"https://gmail.googleapis.com/gmail/v1/users/me/messages/{msg_id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Date"
        msg_req = urllib.request.Request(msg_url)
        msg_req.add_header("Authorization", f"Bearer {access_token}")
        try:
            with urllib.request.urlopen(msg_req) as m_resp:
                m_data = json.loads(m_resp.read().decode("utf-8"))
                headers = {h.get("name", "").lower(): h.get("value", "") for h in m_data.get("payload", {}).get("headers", [])}
                raw_labels = m_data.get("labelIds", [])
                readable_labels = [labels_map.get(lbl, lbl) for lbl in raw_labels]
                emails.append({
                    "id": msg_id,
                    "subject": headers.get("subject", "(No Subject)"),
                    "from": headers.get("from", "Unknown Sender"),
                    "to": headers.get("to", ""),
                    "date": headers.get("date", ""),
                    "snippet": m_data.get("snippet", ""),
                    "labels": readable_labels,
                })
        except Exception:
            continue

    return {
        "success": True,
        "count": len(emails),
        "label": label_id or "ALL",
        "emails": emails,
    }


def list_top_10_emails(interactive: bool = True) -> Dict[str, Any]:
    return list_gmail_messages(max_results=10, label_id="INBOX", interactive=interactive)

def delete_gmail_message(message_id: str, interactive: bool = False) -> Dict[str, Any]:
    if not message_id:
        return {"success": False, "error": "Message ID required"}

    client_path = get_gmail_client_path()
    if not client_path or not os.path.exists(client_path):
        return {
            "success": False,
            "error": "Gmail client secret file (gmail_oauth_client.json) not found in credentials folder.",
        }

    with open(client_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    client_info = data.get("installed") or data.get("web") or {}

    access_token = _get_valid_token(client_info, interactive=interactive, required_scope=DEFAULT_GMAIL_SCOPE)
    if not access_token:
        auth_params = {
            "client_id": client_info.get("client_id", ""),
            "redirect_uri": "http://localhost:8085",
            "response_type": "code",
            "scope": DEFAULT_GMAIL_SCOPE,
            "access_type": "offline",
            "prompt": "consent",
        }
        auth_url = f"{client_info.get('auth_uri', 'https://accounts.google.com/o/oauth2/auth')}?{urllib.parse.urlencode(auth_params)}"
        return {
            "success": False,
            "auth_required": True,
            "auth_url": auth_url,
            "error": "Gmail modify authorization required to trash emails. Please grant permissions in your browser.",
        }

    # Move message to trash: POST https://gmail.googleapis.com/gmail/v1/users/me/messages/{id}/trash
    trash_url = f"https://gmail.googleapis.com/gmail/v1/users/me/messages/{message_id}/trash"
    req = urllib.request.Request(trash_url, method="POST", data=b"")
    req.add_header("Authorization", f"Bearer {access_token}")
    try:
        with urllib.request.urlopen(req) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return {
                "success": True,
                "id": message_id,
                "action": "trashed",
                "labelIds": data.get("labelIds", []),
            }
    except Exception as trash_err:
        del_url = f"https://gmail.googleapis.com/gmail/v1/users/me/messages/{message_id}"
        del_req = urllib.request.Request(del_url, method="DELETE")
        del_req.add_header("Authorization", f"Bearer {access_token}")
        try:
            with urllib.request.urlopen(del_req) as resp:
                return {
                    "success": True,
                    "id": message_id,
                    "action": "deleted",
                }
        except Exception as del_err:
            return {
                "success": False,
                "id": message_id,
                "error": f"Failed to trash message ({trash_err}) or delete ({del_err}).",
            }

def main():
    action = sys.argv[1] if len(sys.argv) > 1 else "doc"
    if action == "doc":
        print(json.dumps(get_credentials_documentation(), indent=2))
    elif action == "test":
        print(json.dumps(test_credentials(), indent=2))
    elif action == "auth":
        client_path = get_gmail_client_path()
        with open(client_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        client_info = data.get("installed") or data.get("web") or {}
        token = _get_valid_token(client_info, interactive=True, required_scope=DEFAULT_GMAIL_SCOPE)
        print(json.dumps({"success": bool(token), "has_token": bool(token)}, indent=2))
    elif action == "emails":
        interactive = "--non-interactive" not in sys.argv
        limit = 10
        label = "INBOX"
        for i, arg in enumerate(sys.argv):
            if arg == "--limit" and i + 1 < len(sys.argv):
                try:
                    limit = int(sys.argv[i + 1])
                except ValueError:
                    pass
            elif arg == "--label" and i + 1 < len(sys.argv):
                label = sys.argv[i + 1]
        print(json.dumps(list_gmail_messages(max_results=limit, label_id=label, interactive=interactive), indent=2))
    elif action == "delete_email":
        msg_id = sys.argv[2] if len(sys.argv) > 2 else ""
        interactive = "--non-interactive" not in sys.argv
        print(json.dumps(delete_gmail_message(msg_id, interactive=interactive), indent=2))
    else:
        print(f"Unknown action: {action}. Use 'doc', 'test', 'emails', or 'delete_email'.", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
