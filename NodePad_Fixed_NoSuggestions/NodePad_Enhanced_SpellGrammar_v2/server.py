#!/usr/bin/env python3
"""
Simple HTTP Server for NodePad Spell Checker
Serves the project files with proper CORS headers
"""

import http.server
import socketserver
import os
import sys

PORT = 8080

class CORSRequestHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate')
        super().end_headers()

    def do_OPTIONS(self):
        self.send_response(200)
        self.end_headers()

def main():
    # Change to the directory containing the HTML files
    script_dir = os.path.dirname(os.path.abspath(__file__))
    os.chdir(script_dir)
    
    with socketserver.TCPServer(("", PORT), CORSRequestHandler) as httpd:
        print("=" * 60)
        print("🚀 NodePad Spell Checker Server Started!")
        print("=" * 60)
        print(f"\n📍 Server running at: http://localhost:{PORT}/")
        print(f"\n📝 Available test files:")
        print(f"   • Standalone Test: http://localhost:{PORT}/test_spell_checker_standalone.html")
        print(f"   • Original Test: http://localhost:{PORT}/test_spell_checker.html")
        print(f"   • Main App: http://localhost:{PORT}/index.html")
        print(f"\n⏹️  Press Ctrl+C to stop the server")
        print("=" * 60 + "\n")
        
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n\n🛑 Server stopped.")
            sys.exit(0)

if __name__ == "__main__":
    main()
