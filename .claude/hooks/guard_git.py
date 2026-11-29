"""Hook PreToolUse : refuse les commandes git qui réécrivent ou détruisent (règle n° 1 du CLAUDE.md)."""

import json
import re
import sys

# Motif → raison. Commit et push simples restent soumis à l'accord explicite, pas à ce hook.
FORBIDDEN = [
    (r"git\s+push\b[^|;&]*(\s--force\b|\s-f\b|\s--force-with-lease\b|\s\+\S)", "push forcé"),
    (r"git\s+push\b[^|;&]*(\s--delete\b|\s-d\b|\s:\S)", "suppression d'une branche distante"),
    (r"git\s+reset\b[^|;&]*--hard\b", "reset --hard"),
    (r"git\s+rebase\b", "rebase"),
    (r"git\s+checkout\b[^|;&]*\s--\s", "checkout -- (efface des modifications)"),
    (r"git\s+checkout\s+\.(\s|$)", "checkout . (efface des modifications)"),
    (r"git\s+restore\b(?![^|;&]*--staged)", "restore (efface des modifications)"),
    (r"git\s+clean\b[^|;&]*-[a-z]*f", "clean -f (supprime des fichiers)"),
    (r"git\s+branch\b[^|;&]*\s-(d|D|-delete)\b", "suppression de branche"),
    (r"git\s+stash\s+(drop|clear)\b", "suppression de stash"),
    (r"git\s+commit\b[^|;&]*--amend\b", "commit --amend (réécrit l'historique)"),
]


def main() -> None:
    """Lit la commande sur l'entrée standard et la refuse si elle correspond à un motif interdit."""
    command = json.load(sys.stdin).get("tool_input", {}).get("command", "")
    for pattern, label in FORBIDDEN:
        if re.search(pattern, command):
            reason = (f"Règle n° 1 : « {label} » demande l'autorisation explicite de l'autrice. "
                      "Expliquer ce qu'on veut faire et la laisser lancer la commande elle-même (préfixe !).")
            print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "deny",
                                                     "permissionDecisionReason": reason}}))
            return


main()
