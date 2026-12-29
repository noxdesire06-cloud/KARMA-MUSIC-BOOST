#!/usr/bin/env python3
"""Résumé texte du Pilote Autonome KARMA Music Boost (V6).

Lit un export JSON complet de l'application (bouton « Exporter tout l'état »)
et affiche un résumé lisible : plan du jour enregistré, file 7 jours, file de
publication par canal, chiffres saisis, opportunités, idées Suno et économie.
Bibliothèque standard uniquement, aucun réseau, aucun token.

Usage : python3 tools/autopilot_digest.py karma-music-boost-sauvegarde.json
"""
import json
import sys


def money(value):
    return f"{float(value or 0):,.2f} €".replace(",", " ").replace(".", ",")


def digest(state):
    lines = ["KARMA Music Boost V6 — résumé Autopilote", "=" * 44]
    autopilot = state.get("autopilot") or {}
    auto = autopilot.get("autoPublish", True)
    lines.append("Publication automatique : " + ("ACTIVÉE" if auto else "EN PAUSE"))
    plan = autopilot.get("lastPlan") or {}
    if plan:
        lines.append(f"Plan du {plan.get('date', '?')} : « {plan.get('focusTitle', '')} »"
                     f" — {plan.get('artist', '')} · angle {plan.get('angle', '')}")
        for entry in plan.get("journal") or []:
            lines.append("  Décision : " + str(entry))
        queue = plan.get("publicationQueue") or []
        if queue:
            lines.append("File de publication par canal :")
            for item in queue:
                lines.append(f"  - {item.get('label', '')} : {item.get('statusLabel', '')}")
        week = plan.get("queue7") or []
        if week:
            lines.append("File des 7 prochains jours :")
            for item in week:
                lines.append(f"  - {item.get('date', '')} · {item.get('platform', '')} · "
                             f"« {item.get('title', '')} » · angle {item.get('angle', '')}")
    else:
        lines.append("Aucun plan enregistré : ouvre l'écran Autopilote dans l'app, puis réexporte.")
    log = state.get("publicationLog") or []
    lines.append(f"Publications journalisées : {len(log)}")
    for item in log[-5:]:
        lines.append(f"  - {item.get('date', '')} · {item.get('channel', '')} · "
                     f"« {item.get('title', '')} » · {item.get('status', '')}")
    results = state.get("autopilotResults") or []
    experiments = state.get("experiments") or []
    lines.append(f"Chiffres réels saisis : {len(results)} résultat(s) autopilote, "
                 f"{len(experiments)} expérience(s)")
    statuses = state.get("opportunityStatus") or {}
    if statuses:
        lines.append("Opportunités suivies : " + ", ".join(
            f"{key}={value}" for key, value in sorted(statuses.items())))
    ideas = state.get("sunoIdeas") or []
    lines.append(f"Idées Suno dans le pipeline : {len(ideas)}")
    for idea in ideas:
        lines.append(f"  - « {idea.get('title', '')} » ({idea.get('alias', '')}) : {idea.get('status', 'idée')}")
    economy = state.get("economy") or []
    revenue = sum(abs(float(e.get("amount") or 0)) for e in economy if e.get("type") != "coût")
    cost = sum(abs(float(e.get("amount") or 0)) for e in economy if e.get("type") == "coût")
    lines.append(f"Économie musique : revenus {money(revenue)} · coûts {money(cost)} · "
                 f"solde {money(revenue - cost)} ({len(economy)} ligne(s))")
    lines.append("Rappel honnête : la PWA prépare et journalise ; Instagram/Facebook/Threads "
                 "partent via Muse, TikTok/YouTube en 1 tap dans tes applications.")
    return "\n".join(lines) + "\n"


def main(argv):
    if len(argv) != 2:
        print(__doc__.strip(), file=sys.stderr)
        return 2
    with open(argv[1], encoding="utf-8") as handle:
        state = json.load(handle)
    if not isinstance(state, dict):
        print("Export invalide : objet JSON attendu.", file=sys.stderr)
        return 1
    sys.stdout.write(digest(state))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
