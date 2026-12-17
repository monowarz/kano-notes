"""Start prebuilt Kano at a stable local origin. Python 3, no dependencies."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import argparse
import sys
import webbrowser

parser = argparse.ArgumentParser(description="Run Kano at http://localhost:8000/")
parser.add_argument("--no-browser", action="store_true")
args = parser.parse_args()
dist = Path(__file__).resolve().parent / "dist"
if not (dist / "index.html").is_file() or not (dist / "sw.js").is_file():
    sys.exit("The prebuilt dist folder is missing. Extract the entire source ZIP or run npm run build.")
class KanoHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".webmanifest":"application/manifest+json", ".js":"text/javascript"}
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        super().end_headers()
try:
    server = ThreadingHTTPServer(("127.0.0.1", 8000), partial(KanoHandler, directory=str(dist)))
except OSError as exc:
    sys.exit(f"Could not start on port 8000 ({exc}). Close the old local server and try again. Do not change the port, because it identifies your local workspace.")
print("Kano is running at http://localhost:8000/ | Press Ctrl+C to stop.", flush=True)
if not args.no_browser:
    webbrowser.open("http://localhost:8000/")
try:
    server.serve_forever()
except KeyboardInterrupt:
    print("Kano local server stopped. Your saved browser notes remain on this device.")
finally:
    server.server_close()
