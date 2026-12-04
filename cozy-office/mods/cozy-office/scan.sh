#!/bin/sh
# Single-session reader for the Cozy Office mod.
#   scan.sh claude <pid>        session record + transcript tail of one Claude Code session
#   scan.sh codex <pid> <cwd>   rollout tail of one Codex session
# Prints one JSON line {"ok":true,"waitingFor":...,"lastSentence":...} or {"ok":false,"error":...}.
# Reads only that session's files, writes nothing, never opens *.key files. Exit 2 on bad usage.

if ! command -v python3 >/dev/null 2>&1; then
  printf '%s\n' '{"ok":false,"error":"python3 not found"}'
  exit 0
fi

exec python3 -I - "$@" <<'PY'
import json
import os
import re
import stat
import subprocess
import sys
import time
import unicodedata

TAIL_BYTES = 256 * 1024
JSON_MAX_BYTES = 1024 * 1024
HEAD_BYTES = 512 * 1024
SENTENCE_MAX = 400
WAITING_MAX = 100
MAX_ROLLOUTS = 50
PID_RE = re.compile(r"[0-9]{1,10}")
SESSION_ID_RE = re.compile(r"[A-Za-z0-9._-]{1,128}")
ETIME_RE = re.compile(r"^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$")
DAY_DIR_RE = re.compile(r"\d{1,4}")
ROLLOUT_RE = re.compile(r"rollout-.*\.jsonl")
ANSI_RE = re.compile(r"\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)?|\x1b\[[0-?]*[ -/]*[@-~]|\x1b[@-_]")
# Controls, format (bidi, zero-width, tags), surrogates, private-use, unassigned, line/paragraph separators.
HIDDEN_CATEGORIES = {"Cc", "Cf", "Cs", "Co", "Cn", "Zl", "Zp"}


def usage():
    sys.stderr.write("usage: scan.sh claude <pid> | scan.sh codex <pid> <cwd>\n")
    sys.exit(2)


def emit(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=True, separators=(",", ":")) + "\n")
    sys.exit(0)


def fail(message):
    emit({"ok": False, "error": message})


def text(value):
    if not isinstance(value, str):
        return None
    value = value.strip()
    return value or None


def clean(value, limit):
    value = text(value)
    if value is None:
        return None
    value = "".join(ch for ch in ANSI_RE.sub("", value) if unicodedata.category(ch) not in HIDDEN_CATEGORIES).strip()
    return value[:limit] if value else None


def read_regular(path, tail=None, head=None):
    """O_NONBLOCK keeps a FIFO from blocking the open; the S_ISREG check then rejects it."""
    if path.endswith(".key"):
        return None
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    except OSError:
        return None
    try:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode):
            return None
        limit = head or info.st_size
        if tail:
            # One extra byte tells the caller the read starts mid-file.
            limit = min(info.st_size, tail + 1)
            os.lseek(fd, info.st_size - limit, os.SEEK_SET)
        data = b""
        while len(data) < limit:
            chunk = os.read(fd, limit - len(data))
            if not chunk:
                break
            data += chunk
        return data
    except OSError:
        return None
    finally:
        os.close(fd)


def jload(path):
    data = read_regular(path, head=JSON_MAX_BYTES + 1)
    if data is None or len(data) > JSON_MAX_BYTES:
        return None
    try:
        return json.loads(data.decode("utf-8", "replace"))
    except Exception:
        return None


def project_slug(cwd):
    return "".join(ch if (ord(ch) < 128 and ch.isalnum()) else "-" for ch in cwd)


def read_tail(path):
    data = read_regular(path, tail=TAIL_BYTES)
    if data is None:
        return []
    lines = data.decode("utf-8", "replace").split("\n")
    return lines[1:] if len(data) > TAIL_BYTES else lines


def json_records(lines):
    for line in lines:
        if not line.strip():
            continue
        try:
            record = json.loads(line)
        except Exception:
            continue
        if isinstance(record, dict):
            yield record


def strip_fences(value):
    kept = []
    fenced = False
    for line in value.splitlines():
        stripped = line.strip()
        if stripped.startswith("```") or stripped.startswith("~~~"):
            fenced = not fenced
            continue
        if not fenced:
            kept.append(line)
    return "\n".join(kept)


def collapse(value):
    return " ".join(value.split())


def is_fragment(sentence):
    value = sentence.strip()
    if not value:
        return True
    if "|" in value or "```" in value or "~~~" in value:
        return True
    if value[0] in "-*+•·–—":
        return True
    m = re.match(r"^\d+", value)
    return bool(m) and value[m.end():][:1] in (".", ")")


def last_sentence(raw):
    value = collapse(strip_fences(raw))
    if not value:
        return None
    for part in reversed(re.split(r"(?<=[.!?。！？…])\s+", value)):
        part = part.strip()
        if part and not is_fragment(part):
            return part
    return None


def is_tool_result(content):
    """Tool results are the only user records inside a turn; any other user record starts a new one."""
    return isinstance(content, list) and any(isinstance(b, dict) and b.get("type") == "tool_result" for b in content)


def transcript_sentence(path):
    texts = []
    for record in json_records(read_tail(path)):
        message = record.get("message")
        if not isinstance(message, dict):
            continue
        if record.get("type") == "user" and not is_tool_result(message.get("content")):
            texts = []
        elif record.get("type") == "assistant" and isinstance(message.get("content"), list):
            for block in message["content"]:
                if isinstance(block, dict) and block.get("type") == "text" and isinstance(block.get("text"), str):
                    texts.append(block["text"])
    for raw in reversed(texts):
        if strip_fences(raw).strip():
            return last_sentence(raw)
    return None


def transcript_path(root, cwd, session_id):
    """The file is deliberately not resolved: read_regular refuses symlinks."""
    projects = os.path.realpath(os.path.join(root, "projects"))
    directory = os.path.realpath(os.path.join(projects, project_slug(cwd)))
    if os.path.commonpath([projects, directory]) != projects:
        return None
    return os.path.join(directory, session_id + ".jsonl")


def scan_claude(pid):
    root = os.path.expanduser(os.environ.get("CLAUDE_CONFIG_DIR") or "~/.claude")
    record = jload(os.path.join(root, "sessions", pid + ".json"))
    if not isinstance(record, dict):
        return fail("no session record")
    if record.get("entrypoint") != "cli" or (record.get("spare") is True and record.get("status") == "idle"):
        return fail("not a cli session")
    session_id = text(record.get("sessionId"))
    if not session_id or not SESSION_ID_RE.fullmatch(session_id):
        return fail("invalid session id")
    cwd = record.get("cwd") if isinstance(record.get("cwd"), str) else None
    path = transcript_path(root, cwd, session_id) if cwd else None
    sentence = transcript_sentence(path) if path else None
    emit({"ok": True, "waitingFor": clean(record.get("waitingFor"), WAITING_MAX), "lastSentence": clean(sentence, SENTENCE_MAX)})


def elapsed_ms(value):
    match = ETIME_RE.match(value or "")
    if not match:
        return None
    days, hours, minutes, seconds = match.groups()
    total = int(seconds) + int(minutes) * 60 + int(hours or 0) * 3600 + int(days or 0) * 86400
    return total * 1000


def started_at_ms(pid):
    try:
        done = subprocess.run(
            ["ps", "-o", "etime=", "-p", pid],
            capture_output=True, text=True, timeout=3, stdin=subprocess.DEVNULL,
        )
    except Exception:
        return None
    elapsed = elapsed_ms(done.stdout.strip()) if done.returncode == 0 else None
    return None if elapsed is None else int(time.time() * 1000) - elapsed


def codex_day_dirs():
    base = os.path.join(os.path.expanduser("~"), ".codex", "sessions")

    def numbered(path):
        try:
            return [name for name in os.listdir(path) if DAY_DIR_RE.fullmatch(name) and not os.path.islink(os.path.join(path, name))]
        except Exception:
            return []

    found = []
    for year in numbered(base):
        for month in numbered(os.path.join(base, year)):
            for day in numbered(os.path.join(base, year, month)):
                found.append(((int(year), int(month), int(day)), os.path.join(base, year, month, day)))
    found.sort(key=lambda item: item[0], reverse=True)
    return [path for _, path in found[:4]]


# Newest first, and only files written since the process started: a rollout from an earlier
# run in the same folder is not this process's.
def codex_rollout_paths(started_at):
    candidates = []
    for directory in codex_day_dirs():
        try:
            names = os.listdir(directory)
        except Exception:
            continue
        for name in names:
            if not ROLLOUT_RE.fullmatch(name):
                continue
            path = os.path.join(directory, name)
            try:
                info = os.lstat(path)
            except Exception:
                continue
            mtime = int(info.st_mtime * 1000)
            if stat.S_ISREG(info.st_mode) and started_at - 5000 <= mtime:
                candidates.append((mtime, path))
    candidates.sort(key=lambda item: item[0], reverse=True)
    return [path for _, path in candidates[:MAX_ROLLOUTS]]


def codex_meta_cwd(path):
    data = read_regular(path, head=HEAD_BYTES)
    if data is None:
        return None
    for record in json_records(data.decode("utf-8", "replace").split("\n")):
        if record.get("type") == "session_meta":
            payload = record.get("payload") if isinstance(record.get("payload"), dict) else {}
            return text(payload.get("cwd"))
    return None


def codex_sentence(path):
    answer = None
    for record in json_records(read_tail(path)):
        payload = record.get("payload") if isinstance(record.get("payload"), dict) else {}
        if record.get("type") != "event_msg":
            continue
        if payload.get("type") == "task_started":
            answer = None
        elif payload.get("type") == "task_complete":
            answer = text(payload.get("last_agent_message"))
    return last_sentence(answer) if answer else None


def scan_codex(pid, cwd):
    started_at = started_at_ms(pid)
    if started_at is None:
        return fail("process not found")
    wanted = os.path.normpath(cwd)
    sentence = None
    for path in codex_rollout_paths(started_at):
        meta_cwd = codex_meta_cwd(path)
        if meta_cwd and os.path.normpath(meta_cwd) == wanted:
            sentence = codex_sentence(path)
            break
    emit({"ok": True, "waitingFor": None, "lastSentence": clean(sentence, SENTENCE_MAX)})


def main(argv):
    kind = argv[0] if argv else None
    if kind == "claude" and len(argv) == 2 and PID_RE.fullmatch(argv[1]):
        scan_claude(argv[1])
    elif kind == "codex" and len(argv) == 3 and PID_RE.fullmatch(argv[1]) and argv[2]:
        scan_codex(argv[1], argv[2])
    else:
        usage()


try:
    main(sys.argv[1:])
except Exception:
    fail("internal error")
PY
