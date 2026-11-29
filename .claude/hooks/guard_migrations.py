"""Hook PreToolUse : refuse de modifier une migration existante (règle n° 3 du CLAUDE.md)."""

import json
import os
import re
import sys

MIGRATIONS = os.path.join(os.environ.get("CLAUDE_PROJECT_DIR", "."), "db", "migrations")
REASON = "Règle n° 3 : ne jamais modifier une migration existante. Ajouter un nouveau fichier numéroté dans db/migrations/."


def deny() -> None:
    """Refuse l'appel d'outil en donnant la raison."""
    print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny",
                                             "permissionDecisionReason": REASON}}))
    sys.exit(0)


def existing_migration(path: str) -> bool:
    """Indique si le chemin désigne une migration qui existe déjà."""
    full = os.path.realpath(path)
    return full.startswith(os.path.realpath(MIGRATIONS) + os.sep) and os.path.exists(full)


def main() -> None:
    """Lit l'appel d'outil sur l'entrée standard et refuse s'il touche une migration existante."""
    payload = json.load(sys.stdin)
    tool, args = payload.get("tool_name"), payload.get("tool_input", {})
    if tool in ("Edit", "Write", "NotebookEdit"):
        path = args.get("file_path") or args.get("notebook_path") or ""
        if existing_migration(path):
            deny()
    elif tool == "Bash":
        command = args.get("command", "")
        # Redirection (> ou >>) dont la cible est une migration existante.
        for name in re.findall(r">>?\s*['\"]?[^\s'\";|&]*db/migrations/([\w.-]+\.sql)", command):
            if existing_migration(os.path.join(MIGRATIONS, name)):
                deny()
        # Commandes qui modifient en place, déplacent ou suppriment, dans la même commande qu'une migration existante.
        if re.search(r"(sed\s+-i|perl\s+-[a-z]*i|\bmv\b|\brm\b|\btee\b|\btruncate\b)", command):
            for name in re.findall(r"db/migrations/([\w.-]+\.sql)", command):
                if existing_migration(os.path.join(MIGRATIONS, name)):
                    deny()


main()
