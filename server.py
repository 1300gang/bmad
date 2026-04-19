#!/usr/bin/env python3
"""
Petit serveur statique pour développer BMAD en local.

Usage :
    python3 server.py            # port 3001 par défaut
    python3 server.py 8000       # port custom

Sert le dossier courant en localhost uniquement (sécurité).
La caméra fonctionne via http://localhost (pas besoin de HTTPS).
"""
import sys
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

# Le bug Python 3.9 sandboxé : argparse default os.getcwd() plante.
# On bypasse argparse en instanciant nous-mêmes le serveur.

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 3001
ROOT = os.path.dirname(os.path.abspath(__file__))

handler = partial(SimpleHTTPRequestHandler, directory=ROOT)

# Headers utiles pour le dev (no-cache + COEP/COOP en cas de besoin SAB)
class DevHandler(handler.func if hasattr(handler, "func") else SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        super().end_headers()

# Re-bind la directory (la subclass perd le partial)
DevHandler = partial(DevHandler, directory=ROOT)

with ThreadingHTTPServer(("127.0.0.1", PORT), DevHandler) as httpd:
    print(f"BMAD dev server -> http://127.0.0.1:{PORT}/  (root: {ROOT})")
    print("Ctrl+C pour arrêter.")
    httpd.serve_forever()
