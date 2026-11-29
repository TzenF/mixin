"""Hook PostToolUse : formate le fichier modifié (ruff pour le Python, Prettier pour le front), dans Docker."""

import json
import os
import subprocess
import sys

ROOT = os.path.realpath(os.environ.get("CLAUDE_PROJECT_DIR", "."))
PRETTIER_EXT = (".ts", ".html", ".scss", ".css", ".json")


def target(path: str) -> list[str] | None:
    """Renvoie la commande de formatage du fichier, ou None s'il n'est pas concerné."""
    rel = os.path.relpath(os.path.realpath(path), ROOT)
    if rel.startswith(("backend/app/", "backend/tests/")) and rel.endswith(".py"):
        return ["docker", "compose", "exec", "-T", "api", "ruff", "format", rel.removeprefix("backend/")]
    if rel.startswith("web/src/") and rel.endswith(PRETTIER_EXT):
        return ["docker", "compose", "exec", "-T", "web", "npx", "prettier", "--write", rel.removeprefix("web/")]
    return None


def main() -> None:
    """Formate le fichier ; si les conteneurs ne tournent pas, ne fait rien (le lint le signalera)."""
    payload = json.load(sys.stdin)
    args = payload.get("tool_input", {})
    path = args.get("file_path") or (payload.get("tool_response") or {}).get("filePath") or ""
    command = target(path) if path else None
    if command:
        subprocess.run(command, cwd=ROOT, capture_output=True, timeout=60)


main()
