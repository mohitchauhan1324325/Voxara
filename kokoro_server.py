from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import io
import os
import soundfile as sf
from kokoro import KPipeline

# Initialize Kokoro pipeline
pipeline = KPipeline(lang_code="a")

# Add your actual Vercel frontend URL here
ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "https://voxara-one.vercel.app"
]


class TTSHandler(BaseHTTPRequestHandler):

    def set_cors_headers(self):
        origin = self.headers.get("Origin")

        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)

        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Vary", "Origin")

    def do_OPTIONS(self):
        self.send_response(204)
        self.set_cors_headers()
        self.end_headers()

    def do_POST(self):
        if self.path != "/tts":
            self.send_error(404)
            return

        try:
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length))

            text = body.get("text", "").strip()

            if not text:
                self.send_error(400, "Text is required")
                return

            audio_buffer = io.BytesIO()

            for _, _, audio in pipeline(text, voice="af_heart"):
                sf.write(
                    audio_buffer,
                    audio,
                    24000,
                    format="WAV"
                )
                break

            audio_buffer.seek(0)
            audio_data = audio_buffer.read()

            self.send_response(200)
            self.send_header("Content-Type", "audio/wav")
            self.send_header("Content-Length", str(len(audio_data)))
            self.set_cors_headers()
            self.end_headers()

            self.wfile.write(audio_data)

        except Exception as error:
            print("TTS error:", error)
            self.send_error(500, "Audio generation failed")

    def log_message(self, format, *args):
        print(*args)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5001))

    server = HTTPServer(("0.0.0.0", port), TTSHandler)

    print(f"Kokoro TTS running on port {port}")

    server.serve_forever()