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
import subprocess
import sys
import time
from datetime import datetime, timedelta, timezone

TAIL_BYTES = 256 * 1024
STATE_LIMIT = 1024 * 1024
HEAD_BYTES = 512 * 1024
SENTENCE_MAX = 400
PID_RE = re.compile(r"^[0-9]{1,10}$")
SESSION_ID_RE = re.compile(r"^[A-Za-z0-9._-]{1,128}$")
ISO_RE = re.compile(
    r"^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:?\d{2})?$"
)
ETIME_RE = re.compile(r"^(?:(\d+)-)?(?:(\d+):)?(\d+):(\d+)$")
DAY_DIR_RE = re.compile(r"^\d{1,4}$")
ROLLOUT_RE = re.compile(r"^rollout-.*\.jsonl$")
ANSI_RE = re.compile(r"\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)?|\x1b\[[0-?]*[ -/]*[@-~]|\x1b[@-_]")
CONTROL_RE = re.compile(r"[\x00-\x1f\x7f-\x9f]")


def usage():
    sys.stderr.write("usage: scan.sh claude <pid> | scan.sh codex <pid> <cwd>\n")
    sys.exit(2)


def emit(obj):
    sys.stdout.write(json.dumps(obj, ensure_ascii=False, separators=(",", ":")) + "\n")
    sys.exit(0)


def fail(message):
    emit({"ok": False, "error": message})


def iso_ms(value):
    if not isinstance(value, str):
        return None
    m = ISO_RE.match(value.strip())
    if not m:
        return None
    try:
        parts = [int(m.group(i)) for i in range(1, 7)]
        micro = int(((m.group(7) or "") + "000000")[:6])
        tz = m.group(8)
        if tz in (None, "Z"):
            zone = timezone.utc
        else:
            sign = 1 if tz[0] == "+" else -1
            digits = tz[1:].replace(":", "")
            zone = timezone(sign * timedelta(hours=int(digits[:2]), minutes=int(digits[2:4])))
        return int(datetime(*parts, micro, zone).timestamp() * 1000)
    except Exception:
        return None


def text(value):
    if not isinstance(value, str):
        return None
    value = value.strip()
    return value or None


def clean(value, limit):
    value = text(value)
    if value is None:
        return None
    value = CONTROL_RE.sub("", ANSI_RE.sub("", value)).strip()
    return value[:limit] if value else None


def jload(path, limit=STATE_LIMIT):
    try:
        if os.path.getsize(path) > limit:
            return None
        with open(path, "r", encoding="utf-8", errors="replace") as f:
            return json.load(f)
    except Exception:
        return None


def project_slug(cwd):
    return "".join(ch if (ord(ch) < 128 and ch.isalnum()) else "-" for ch in cwd)


def read_tail(path):
    """Last TAIL_BYTES of a regular file opened without following a final symlink."""
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    except OSError:
        return []
    try:
        size = os.fstat(fd).st_size
        offset = max(0, size - TAIL_BYTES)
        if offset:
            os.lseek(fd, offset, os.SEEK_SET)
        data = b""
        while len(data) < TAIL_BYTES:
            chunk = os.read(fd, TAIL_BYTES - len(data))
            if not chunk:
                break
            data += chunk
    except OSError:
        return []
    finally:
        os.close(fd)
    lines = data.decode("utf-8", "replace").split("\n")
    return lines[1:] if offset > 0 else lines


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


def transcript_sentence(path):
    texts = []
    for record in json_records(read_tail(path)):
        if record.get("type") != "assistant":
            continue
        message = record.get("message")
        blocks = message.get("content") if isinstance(message, dict) else None
        if not isinstance(blocks, list):
            continue
        for block in blocks:
            if isinstance(block, dict) and block.get("type") == "text" and isinstance(block.get("text"), str):
                texts.append(block["text"])
    for raw in reversed(texts):
        if strip_fences(raw).strip():
            return last_sentence(raw)
    return None


def transcript_path(root, cwd, session_id):
    """<root>/projects/<slug>/<id>.jsonl; its directory must resolve under <root>/projects.

    The file itself is not resolved here: read_tail refuses to follow it if it is a symlink.
    """
    projects = os.path.realpath(os.path.join(root, "projects"))
    directory = os.path.realpath(os.path.join(projects, project_slug(cwd)))
    if os.path.commonpath([projects, directory]) != projects:
        return None
    return os.path.join(directory, session_id + ".jsonl")


def scan_claude(pid):
    root = os.path.expanduser(os.environ.get("CLAUDE_CONFIG_DIR") or os.path.join(os.path.expanduser("~"), ".claude"))
    record = jload(os.path.join(root, "sessions", pid + ".json"))
    if not isinstance(record, dict):
        fail("no session record")
    if record.get("entrypoint") != "cli" or (record.get("spare") is True and record.get("status") == "idle"):
        fail("not a cli session")
    session_id = text(record.get("sessionId"))
    if not session_id or not SESSION_ID_RE.match(session_id):
        fail("invalid session id")
    cwd = record.get("cwd") if isinstance(record.get("cwd"), str) else None
    sentence = None
    path = transcript_path(root, cwd, session_id) if cwd else None
    if path:
        sentence = transcript_sentence(path)
    emit({"ok": True, "waitingFor": clean(record.get("waitingFor"), 100), "lastSentence": clean(sentence, SENTENCE_MAX)})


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
            return [name for name in os.listdir(path) if DAY_DIR_RE.match(name)]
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
            if not ROLLOUT_RE.match(name):
                continue
            path = os.path.join(directory, name)
            try:
                mtime = int(os.stat(path).st_mtime * 1000)
            except Exception:
                continue
            if started_at - 5000 <= mtime:
                candidates.append((mtime, path))
    candidates.sort(key=lambda item: item[0], reverse=True)
    return [path for _, path in candidates]


def codex_meta_cwd(path):
    try:
        with open(path, "rb") as f:
            head = f.read(HEAD_BYTES).decode("utf-8", "replace").split("\n")
    except Exception:
        return None
    for record in json_records(head):
        if record.get("type") == "session_meta":
            payload = record.get("payload") if isinstance(record.get("payload"), dict) else {}
            return text(payload.get("cwd"))
    return None


def codex_sentence(path):
    answer = None
    for record in json_records(read_tail(path)):
        payload = record.get("payload") if isinstance(record.get("payload"), dict) else {}
        if record.get("type") == "event_msg" and payload.get("type") == "task_complete":
            message = text(payload.get("last_agent_message"))
            error = payload.get("error")
            if message:
                answer = message
            elif isinstance(error, dict) and text(error.get("message")):
                answer = "Error: " + text(error.get("message"))
    return last_sentence(answer) if answer else None


def scan_codex(pid, cwd):
    started_at = started_at_ms(pid)
    if started_at is None:
        fail("process not found")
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
    if kind == "claude" and len(argv) == 2 and PID_RE.match(argv[1]):
        scan_claude(argv[1])
    elif kind == "codex" and len(argv) == 3 and PID_RE.match(argv[1]) and argv[2] and "\x00" not in argv[2]:
        scan_codex(argv[1], argv[2])
    else:
        usage()


main(sys.argv[1:])
PY
