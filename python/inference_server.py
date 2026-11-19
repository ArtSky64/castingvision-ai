#!/usr/bin/env python3
"""
Persistent HTTP inference microservice for CastingVision.
Keeps TensorFlow & DeepFace models warm in memory so requests execute in milliseconds
instead of paying cold-start import latency on every photo upload.
"""

from __future__ import annotations

import os
import sys
import tempfile
import threading
from pathlib import Path

from flask import Flask, jsonify, request
from werkzeug.serving import make_server

_THIS_DIR = Path(__file__).resolve().parent
if str(_THIS_DIR) not in sys.path:
    sys.path.insert(0, str(_THIS_DIR))

from face_analyzer import (  # noqa: E402
    DEFAULT_DETECTOR,
    AnalyzerError,
    analyze_image,
    benchmark_detectors,
    get_runtime_info,
    verify_faces,
    warmup_models,
)

app = Flask(__name__)

_state_lock = threading.Lock()
_warmup_status = "warming"  # "warming" | "ready" | "error"
_warmup_error: str | None = None


def _run_warmup() -> None:
    global _warmup_status, _warmup_error
    try:
        warmup_models(DEFAULT_DETECTOR)
        with _state_lock:
            _warmup_status = "ready"
            _warmup_error = None
        print(
            f"[py-ai] DeepFace models warmed up (detector={DEFAULT_DETECTOR})",
            flush=True,
        )
    except Exception as exc:  # noqa: BLE001
        with _state_lock:
            _warmup_status = "error"
            _warmup_error = str(exc)
        print(f"[py-ai] Model warmup failed: {exc}", file=sys.stderr, flush=True)


def _save_temp_upload(file_storage) -> Path:
    suffix = Path(file_storage.filename or "upload.jpg").suffix or ".jpg"
    fd, raw_name = tempfile.mkstemp(prefix="cv_", suffix=suffix)
    os.close(fd)
    temp_path = Path(raw_name)
    file_storage.save(temp_path)
    return temp_path


def _cleanup_paths(paths: list[Path]) -> None:
    for path in paths:
        if path and path.exists():
            try:
                path.unlink()
            except OSError:
                pass


@app.get("/health")
def health():
    with _state_lock:
        status = _warmup_status
        error = _warmup_error
    payload = {
        "status": status,
        "error": error,
        **get_runtime_info(),
    }
    code = 200 if status != "error" else 503
    return jsonify(payload), code


@app.post("/analyze")
def analyze():
    temp_paths: list[Path] = []
    try:
        if request.is_json:
            body = request.get_json(silent=True) or {}
            image_path = body.get("image_path")
            if not image_path:
                return jsonify({"success": False, "error": "Поле image_path обязательно"}), 400
            result = analyze_image(
                image_path,
                detector_backend=body.get("detector"),
                actions=body.get("actions"),
            )
            return jsonify(result), 200

        if "photo" in request.files:
            temp_path = _save_temp_upload(request.files["photo"])
            temp_paths.append(temp_path)
            detector = request.form.get("detector") or request.args.get("detector")
            actions = request.form.get("actions") or request.args.get("actions")
            result = analyze_image(temp_path, detector_backend=detector, actions=actions)
            return jsonify(result), 200

        return jsonify({"success": False, "error": "Ожидается JSON image_path или файл photo"}), 400

    except ValueError as exc:
        return jsonify({"success": False, "error": str(exc)}), 400
    except AnalyzerError as exc:
        return jsonify({"success": False, "error": str(exc)}), 422
    except Exception as exc:  # noqa: BLE001
        return jsonify({"success": False, "error": f"Ошибка инференса: {exc}"}), 500
    finally:
        _cleanup_paths(temp_paths)


@app.post("/benchmark")
def benchmark():
    temp_paths: list[Path] = []
    try:
        if request.is_json:
            body = request.get_json(silent=True) or {}
            image_path = body.get("image_path")
            if not image_path:
                return jsonify({"success": False, "error": "Поле image_path обязательно"}), 400
            result = benchmark_detectors(
                image_path,
                detectors=body.get("detectors"),
                actions=body.get("actions"),
            )
            return jsonify(result), 200

        if "photo" in request.files:
            temp_path = _save_temp_upload(request.files["photo"])
            temp_paths.append(temp_path)
            detectors = request.form.get("detectors") or request.args.get("detectors")
            actions = request.form.get("actions") or request.args.get("actions")
            result = benchmark_detectors(temp_path, detectors=detectors, actions=actions)
            return jsonify(result), 200

        return jsonify({"success": False, "error": "Ожидается JSON image_path или файл photo"}), 400

    except ValueError as exc:
        return jsonify({"success": False, "error": str(exc)}), 400
    except AnalyzerError as exc:
        return jsonify({"success": False, "error": str(exc)}), 422
    except Exception as exc:  # noqa: BLE001
        return jsonify({"success": False, "error": f"Ошибка бенчмарка: {exc}"}), 500
    finally:
        _cleanup_paths(temp_paths)


@app.post("/verify")
def verify():
    temp_paths: list[Path] = []
    try:
        if request.is_json:
            body = request.get_json(silent=True) or {}
            img1_path = body.get("img1_path")
            img2_path = body.get("img2_path")
            if not img1_path or not img2_path:
                return jsonify({"success": False, "error": "Поля img1_path и img2_path обязательны"}), 400
            result = verify_faces(
                img1_path,
                img2_path,
                model_name=body.get("model"),
                detector_backend=body.get("detector"),
            )
            return jsonify(result), 200

        if "photo1" in request.files and "photo2" in request.files:
            p1 = _save_temp_upload(request.files["photo1"])
            p2 = _save_temp_upload(request.files["photo2"])
            temp_paths.extend([p1, p2])
            model = request.form.get("model") or request.args.get("model")
            detector = request.form.get("detector") or request.args.get("detector")
            result = verify_faces(p1, p2, model_name=model, detector_backend=detector)
            return jsonify(result), 200

        return jsonify({"success": False, "error": "Ожидаются фото photo1 и photo2"}), 400

    except ValueError as exc:
        return jsonify({"success": False, "error": str(exc)}), 400
    except AnalyzerError as exc:
        return jsonify({"success": False, "error": str(exc)}), 422
    except Exception as exc:  # noqa: BLE001
        return jsonify({"success": False, "error": f"Ошибка верификации: {exc}"}), 500
    finally:
        _cleanup_paths(temp_paths)


def main() -> None:
    host = os.getenv("PY_HOST", "127.0.0.1")
    port = int(os.getenv("PY_PORT", "5001"))

    threading.Thread(target=_run_warmup, daemon=True).start()

    server = make_server(host, port, app, threaded=True)
    print(f"[py-ai] Inference server listening on http://{host}:{port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
