import asyncio
import json
import queue
import threading
import time

import numpy as np
import sounddevice as sd
import torch
import websockets
from openwakeword.model import Model
from silero_vad import load_silero_vad

SAMPLE_RATE = 16000
CHUNK_SIZE = 512
BACKEND_WS = "ws://127.0.0.1:4000"

wake_event_queue = queue.Queue()
stop_event = threading.Event()

assistant_speaking = threading.Event()

wake_model = Model(wakeword_models=["hey_jarvis"])
vad_model = load_silero_vad()


def microphone_loop():

    last_wake_time = 0
    speech_start_count = 0
    last_speech_event = 0

    print("Listening for 'Hey Jarvis' and speech...")

    try:
        with sd.InputStream(
            samplerate=SAMPLE_RATE,
            channels=1,
            dtype="int16",
            blocksize=CHUNK_SIZE,
        ) as stream:
            while not stop_event.is_set():
                audio, _ = stream.read(CHUNK_SIZE)
                audio = np.squeeze(audio)

                predictions = wake_model.predict(audio)

                for name, score in predictions.items():
                    now = time.monotonic()

                    if score > 0.5 and now - last_wake_time > 2:
                        last_wake_time = now
                        print(f"Wake word detected: {name} ({score:.2f})")

                        wake_event_queue.put(
                            {
                                "type": "wake_word_detected",
                                "wakeWord": name,
                                "score": float(score),
                            }
                        )

                audio_float = audio.astype(np.float32) / 32768.0
                audio_tensor = torch.from_numpy(audio_float)
                probability = vad_model(audio_tensor, SAMPLE_RATE).item()

                now = time.monotonic()

                # Only detect interruption while Voxara is speaking.
                if probability > 0.6:
                    speech_start_count += 1
                else:
                    speech_start_count = 0

                # Send one interruption event per continuous speech segment.
                if speech_start_count >= 3 and now - last_speech_event > 1.0:
                    last_speech_event = now
                    speech_start_count = 0

                    wake_event_queue.put(
                        {
                            "type": "speech_started",
                            "probability": float(probability),
                        }
                    )

                    print(f"Interruption speech detected: {probability:.2f}")

    except Exception as error:
        print(f"Microphone error: {error}")
        stop_event.set()


async def receive_backend_events(websocket):
    async for raw in websocket:
        try:
            event = json.loads(raw)

            if event.get("type") == "assistant_speaking":
                if event.get("speaking") is True:
                    assistant_speaking.set()
                    print("Voxara started speaking")
                else:
                    assistant_speaking.clear()
                    print("Voxara stopped speaking")

        except (json.JSONDecodeError, TypeError) as error:
            print(f"Invalid backend event: {error}")


async def websocket_listener():
    while not stop_event.is_set():
        try:
            async with websockets.connect(BACKEND_WS) as websocket:
                print("Connected to Voxara backend")

                receiver = asyncio.create_task(receive_backend_events(websocket))

                try:
                    while not stop_event.is_set():
                        try:
                            event = await asyncio.to_thread(
                                wake_event_queue.get, True, 1
                            )
                        except queue.Empty:
                            continue

                        await websocket.send(json.dumps(event))
                        print(f"Event sent: {event['type']}")

                finally:
                    receiver.cancel()
                    await asyncio.gather(
                        receiver,
                        return_exceptions=True,
                    )

        except Exception as error:
            assistant_speaking.clear()

            if not stop_event.is_set():
                print(f"WebSocket error: {error}. " "Retrying in 2 seconds.")
                await asyncio.sleep(2)


async def main():
    microphone_thread = threading.Thread(
        target=microphone_loop,
        daemon=True,
    )
    microphone_thread.start()

    try:
        await websocket_listener()
    finally:
        stop_event.set()
        microphone_thread.join(timeout=2)


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        stop_event.set()
        print("\nWake-word server stopped.")
