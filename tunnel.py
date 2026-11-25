#!/usr/bin/env python3
"""Создает ngrok-туннель для удалённого доступа к CastingVision."""

import json
import os
import time
import urllib.request

PORT = int(os.getenv("PORT", "3000"))


def get_public_ip() -> str:
    try:
        response = urllib.request.urlopen("https://api.ipify.org?format=json", timeout=3)
        data = json.loads(response.read().decode())
        return data.get("ip", "unknown")
    except Exception:
        return "unknown"


def main() -> None:
    try:
        from pyngrok import ngrok
    except ImportError:
        print("❌ pyngrok не установлен! Установите: pip install pyngrok")
        return

    print(f"📍 Публичный IP: {get_public_ip()}")
    print(f"⏳ Создаю ngrok-туннель для http://127.0.0.1:{PORT}...")
    url = ngrok.connect(PORT, "http")
    print(f"✅ Туннель активен: {url}")
    print("Нажмите Ctrl+C чтобы закрыть туннель")

    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("\n⏹️ Туннель закрыт")


if __name__ == "__main__":
    main()
