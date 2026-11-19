#!/usr/bin/env python3
"""
CastingVision Face Analyzer
Real facial emotion, age, gender analysis, multi-detector benchmarking,
and face verification powered by DeepFace + TensorFlow.
No synthetic fallbacks, no hardcoded score overrides.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import threading
import time
from pathlib import Path
from typing import Any, Sequence

os.environ.setdefault("TF_ENABLE_ONEDNN_OPTS", "0")
os.environ.setdefault("TF_CPP_MIN_LOG_LEVEL", "3")

_PROJECT_ROOT = Path(__file__).resolve().parent.parent
_LOCAL_CACHE = _PROJECT_ROOT / ".cache"

_env_deepface_home = os.getenv("DEEPFACE_HOME")
if _env_deepface_home:
    _resolved_home = Path(_env_deepface_home)
    if not _resolved_home.is_absolute():
        _resolved_home = (_PROJECT_ROOT / _resolved_home).resolve()
    os.environ["DEEPFACE_HOME"] = str(_resolved_home)
elif (_LOCAL_CACHE / ".deepface").exists():
    os.environ["DEEPFACE_HOME"] = str(_LOCAL_CACHE)

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError
from deepface import DeepFace
import tensorflow as tf

Image.MAX_IMAGE_PIXELS = int(os.getenv("MAX_IMAGE_PIXELS", "40000000"))

SUPPORTED_DETECTORS: tuple[str, ...] = (
    "yunet",
    "retinaface",
    "mtcnn",
    "opencv",
    "ssd",
)
SUPPORTED_ACTIONS: tuple[str, ...] = ("emotion", "age", "gender")
SUPPORTED_RECOGNITION_MODELS: tuple[str, ...] = (
    "Facenet512",
    "SFace",
    "ArcFace",
    "VGG-Face",
)
_ATTRIBUTE_MODEL_MAP: dict[str, str] = {
    "emotion": "Emotion",
    "age": "Age",
    "gender": "Gender",
}
_DETECTOR_WEIGHT_FILES: dict[str, str | None] = {
    "yunet": "face_detection_yunet_2023mar.onnx",
    "retinaface": "retinaface.h5",
    "mtcnn": None,
    "opencv": None,
    "ssd": "deploy.prototxt",
}
_RECOGNITION_WEIGHT_FILES: dict[str, str] = {
    "Facenet512": "facenet512_weights.h5",
    "SFace": "face_recognition_sface_2021dec.onnx",
    "ArcFace": "arcface_weights.h5",
    "VGG-Face": "vgg_face_weights.h5",
}

_ENV_DEFAULT_DETECTOR = os.getenv("DEFAULT_DETECTOR", "yunet").lower()
DEFAULT_DETECTOR: str = (
    _ENV_DEFAULT_DETECTOR if _ENV_DEFAULT_DETECTOR in SUPPORTED_DETECTORS else "yunet"
)
DEFAULT_RECOGNITION_MODEL: str = "Facenet512"
MAX_INFERENCE_SIDE: int = int(os.getenv("MAX_INFERENCE_SIDE", "1920"))

_INFERENCE_LOCK = threading.Lock()
_LOADED_DETECTORS: set[str] = set()
_LOADED_ATTRIBUTES: set[str] = set()
_LOADED_RECOGNITION_MODELS: set[str] = set()


class AnalyzerError(Exception):
    """Raised when an input image cannot be opened or processed."""


def parse_actions(actions: Sequence[str] | str | None) -> list[str]:
    """Validate and normalize requested facial analysis actions."""
    if actions is None:
        return list(SUPPORTED_ACTIONS)

    if isinstance(actions, str):
        raw_items = [part.strip().lower() for part in actions.split(",") if part.strip()]
    else:
        raw_items = [str(part).strip().lower() for part in actions if str(part).strip()]

    if not raw_items:
        raise ValueError("Необходимо указать хотя бы один атрибут анализа (emotion, age, gender)")

    unique_actions: list[str] = []
    for item in raw_items:
        if item not in SUPPORTED_ACTIONS:
            raise ValueError(
                f"Неподдерживаемый атрибут '{item}'. Доступны: {', '.join(SUPPORTED_ACTIONS)}"
            )
        if item not in unique_actions:
            unique_actions.append(item)

    return unique_actions


def resolve_recognition_model(model_name: str | None) -> str:
    """Validate face verification model name case-insensitively."""
    if not model_name:
        return DEFAULT_RECOGNITION_MODEL
    cleaned = str(model_name).strip().lower()
    for supported in SUPPORTED_RECOGNITION_MODELS:
        if supported.lower() == cleaned:
            return supported
    raise ValueError(
        f"Неподдерживаемая модель верификации '{model_name}'. "
        f"Доступны: {', '.join(SUPPORTED_RECOGNITION_MODELS)}"
    )


def _get_weights_dir() -> Path:
    return Path(os.getenv("DEEPFACE_HOME", str(Path.home()))) / ".deepface" / "weights"


def _get_cached_detectors() -> dict[str, bool]:
    weights_dir = _get_weights_dir()
    return {
        detector: True if wf is None else (weights_dir / wf).is_file()
        for detector, wf in _DETECTOR_WEIGHT_FILES.items()
    }


def _get_cached_recognition_models() -> dict[str, bool]:
    weights_dir = _get_weights_dir()
    return {
        model: (weights_dir / wf).is_file()
        for model, wf in _RECOGNITION_WEIGHT_FILES.items()
    }


def _load_image_bgr(image_path: str | Path) -> tuple[np.ndarray, int, int, float]:
    """
    Safely load an image with EXIF orientation normalization and convert to BGR.
    Downscales oversized images while returning the scale factor for box rescaling.
    """
    path = Path(image_path)
    if not path.is_file():
        raise AnalyzerError(f"Файл изображения не найден: {path}")

    try:
        with Image.open(path) as pil_img:
            pil_img = ImageOps.exif_transpose(pil_img).convert("RGB")
            orig_w, orig_h = pil_img.size
            if orig_w == 0 or orig_h == 0:
                raise AnalyzerError("Изображение имеет нулевой размер")

            max_side = max(orig_w, orig_h)
            scale = 1.0
            if max_side > MAX_INFERENCE_SIDE:
                scale = MAX_INFERENCE_SIDE / float(max_side)
                new_size = (
                    max(1, int(round(orig_w * scale))),
                    max(1, int(round(orig_h * scale))),
                )
                pil_img = pil_img.resize(new_size, Image.Resampling.LANCZOS)

            rgb_arr = np.asarray(pil_img, dtype=np.uint8)
            bgr_arr = np.ascontiguousarray(rgb_arr[:, :, ::-1])
            return bgr_arr, orig_w, orig_h, scale
    except Image.DecompressionBombError as exc:
        raise AnalyzerError("Изображение превышает максимально допустимое разрешение") from exc
    except UnidentifiedImageError as exc:
        raise AnalyzerError("Неподдерживаемый или повреждённый файл изображения") from exc
    except OSError as exc:
        raise AnalyzerError(f"Не удалось прочитать изображение: {exc}") from exc


def _normalize_distribution(raw_scores: dict[str, Any] | None) -> dict[str, float]:
    """Convert raw DeepFace percentage scores into normalized probabilities summing to 1."""
    if not raw_scores:
        return {}
    cleaned = {str(k): max(0.0, float(v)) for k, v in raw_scores.items()}
    total = sum(cleaned.values())
    if total <= 0.0:
        return {k: 0.0 for k in cleaned}
    normalized = {k: round(v / total, 4) for k, v in cleaned.items()}
    return dict(sorted(normalized.items(), key=lambda item: item[1], reverse=True))


def _normalize_region(
    raw_region: dict[str, Any] | None,
    orig_w: int,
    orig_h: int,
    scale: float,
) -> dict[str, Any]:
    """Rescale bounding box and eye landmarks back to original image coordinates."""
    if not raw_region or raw_region.get("w") is None or raw_region.get("h") is None:
        return {}

    inv_scale = 1.0 / scale if scale > 0 else 1.0
    x = max(0, min(orig_w, int(round(float(raw_region.get("x", 0)) * inv_scale))))
    y = max(0, min(orig_h, int(round(float(raw_region.get("y", 0)) * inv_scale))))
    w = max(0, min(orig_w - x, int(round(float(raw_region.get("w", 0)) * inv_scale))))
    h = max(0, min(orig_h - y, int(round(float(raw_region.get("h", 0)) * inv_scale))))

    region: dict[str, Any] = {"x": x, "y": y, "w": w, "h": h}

    for eye_key in ("left_eye", "right_eye"):
        coords = raw_region.get(eye_key)
        if isinstance(coords, (list, tuple)) and len(coords) == 2:
            ex = max(0, min(orig_w, int(round(float(coords[0]) * inv_scale))))
            ey = max(0, min(orig_h, int(round(float(coords[1]) * inv_scale))))
            region[eye_key] = [ex, ey]

    return region


def warmup_models(
    detector_backend: str = DEFAULT_DETECTOR,
    actions: Sequence[str] | None = None,
) -> None:
    """Preload DeepFace attribute models and the requested face detector."""
    detector = detector_backend.lower()
    if detector not in SUPPORTED_DETECTORS:
        raise ValueError(f"Unsupported detector: {detector_backend}")

    parsed_actions = parse_actions(actions)

    with _INFERENCE_LOCK:
        for action in parsed_actions:
            attr_model = _ATTRIBUTE_MODEL_MAP[action]
            if attr_model not in _LOADED_ATTRIBUTES:
                DeepFace.build_model(model_name=attr_model, task="facial_attribute")
                _LOADED_ATTRIBUTES.add(attr_model)

        if detector not in _LOADED_DETECTORS:
            DeepFace.build_model(model_name=detector, task="face_detector")
            _LOADED_DETECTORS.add(detector)


def get_runtime_info() -> dict[str, Any]:
    """Return runtime metadata about loaded models, cache status, and library versions."""
    return {
        "deepface_version": getattr(DeepFace, "__version__", "unknown"),
        "tensorflow_version": getattr(tf, "__version__", "unknown"),
        "deepface_home": os.getenv("DEEPFACE_HOME", str(Path.home())),
        "default_detector": DEFAULT_DETECTOR,
        "default_recognition_model": DEFAULT_RECOGNITION_MODEL,
        "supported_detectors": list(SUPPORTED_DETECTORS),
        "supported_actions": list(SUPPORTED_ACTIONS),
        "supported_recognition_models": list(SUPPORTED_RECOGNITION_MODELS),
        "cached_detectors": _get_cached_detectors(),
        "cached_recognition_models": _get_cached_recognition_models(),
        "loaded_attributes": sorted(_LOADED_ATTRIBUTES),
        "loaded_detectors": sorted(_LOADED_DETECTORS),
        "loaded_recognition_models": sorted(_LOADED_RECOGNITION_MODELS),
    }


def _analyze_loaded_bgr(
    img_bgr: np.ndarray,
    orig_w: int,
    orig_h: int,
    scale: float,
    detector: str,
    parsed_actions: list[str],
) -> dict[str, Any]:
    started_at = time.perf_counter()

    try:
        with _INFERENCE_LOCK:
            raw_results = DeepFace.analyze(
                img_path=img_bgr,
                actions=parsed_actions,
                detector_backend=detector,
                enforce_detection=True,
                align=True,
                silent=True,
            )
            for action in parsed_actions:
                _LOADED_ATTRIBUTES.add(_ATTRIBUTE_MODEL_MAP[action])
            _LOADED_DETECTORS.add(detector)
    except ValueError as exc:
        if "face could not be detected" in str(exc).lower():
            elapsed_ms = int(round((time.perf_counter() - started_at) * 1000))
            return {
                "success": True,
                "faces": [],
                "count": 0,
                "detector": detector,
                "actions": parsed_actions,
                "image": {"width": orig_w, "height": orig_h},
                "inference_ms": elapsed_ms,
                "message": "Лица на изображении не обнаружены",
            }
        raise AnalyzerError(f"Ошибка анализа изображения: {exc}") from exc

    if isinstance(raw_results, dict):
        raw_results = [raw_results]

    faces: list[dict[str, Any]] = []
    for item in raw_results:
        raw_face_conf = item.get("face_confidence", 0.0)
        face_confidence = round(max(0.0, min(1.0, float(raw_face_conf))), 4)
        region = _normalize_region(item.get("region"), orig_w, orig_h, scale)

        face_payload: dict[str, Any] = {
            "face_confidence": face_confidence,
            "region": region,
        }

        if "emotion" in parsed_actions:
            emotion_probs = _normalize_distribution(item.get("emotion"))
            dominant_emotion = (
                max(emotion_probs, key=emotion_probs.get)
                if emotion_probs
                else str(item.get("dominant_emotion", "unknown"))
            )
            emotion_confidence = emotion_probs.get(dominant_emotion, 0.0) if emotion_probs else 0.0
            face_payload["dominant_emotion"] = dominant_emotion
            face_payload["emotion"] = emotion_probs
            face_payload["confidence"] = round(float(emotion_confidence), 4)
        else:
            face_payload["dominant_emotion"] = None
            face_payload["emotion"] = {}
            face_payload["confidence"] = face_confidence

        if "age" in parsed_actions:
            age_val = item.get("age")
            face_payload["age"] = int(round(float(age_val))) if age_val is not None else None
        else:
            face_payload["age"] = None

        if "gender" in parsed_actions:
            gender_probs = _normalize_distribution(item.get("gender"))
            dominant_gender = (
                max(gender_probs, key=gender_probs.get)
                if gender_probs
                else str(item.get("dominant_gender", "Unknown"))
            )
            face_payload["gender"] = dominant_gender
            face_payload["gender_scores"] = gender_probs
        else:
            face_payload["gender"] = None
            face_payload["gender_scores"] = {}

        faces.append(face_payload)

    faces.sort(key=lambda f: (f["region"].get("x", 0), f["region"].get("y", 0)))

    elapsed_ms = int(round((time.perf_counter() - started_at) * 1000))
    return {
        "success": True,
        "faces": faces,
        "count": len(faces),
        "detector": detector,
        "actions": parsed_actions,
        "image": {"width": orig_w, "height": orig_h},
        "inference_ms": elapsed_ms,
    }


def analyze_image(
    image_path: str | Path,
    detector_backend: str | None = None,
    actions: Sequence[str] | str | None = None,
) -> dict[str, Any]:
    """
    Analyze faces in an image using DeepFace.
    Honestly returns 0 faces when no face is detected instead of fabricating output.
    """
    detector = (detector_backend or DEFAULT_DETECTOR).strip().lower()
    if detector not in SUPPORTED_DETECTORS:
        raise ValueError(
            f"Неизвестный детектор '{detector}'. Доступны: {', '.join(SUPPORTED_DETECTORS)}"
        )

    parsed_actions = parse_actions(actions)
    img_bgr, orig_w, orig_h, scale = _load_image_bgr(image_path)
    return _analyze_loaded_bgr(img_bgr, orig_w, orig_h, scale, detector, parsed_actions)


def benchmark_detectors(
    image_path: str | Path,
    detectors: Sequence[str] | str | None = None,
    actions: Sequence[str] | str | None = None,
) -> dict[str, Any]:
    """Run the same image through multiple face detectors for side-by-side comparison."""
    if detectors is None:
        detector_list = ["yunet", "mtcnn", "opencv"]
    elif isinstance(detectors, str):
        detector_list = [d.strip().lower() for d in detectors.split(",") if d.strip()]
    else:
        detector_list = [str(d).strip().lower() for d in detectors if str(d).strip()]

    if not detector_list:
        raise ValueError("Необходимо указать хотя бы один детектор для сравнения")

    unique_detectors: list[str] = []
    for det in detector_list:
        if det not in SUPPORTED_DETECTORS:
            raise ValueError(
                f"Неизвестный детектор '{det}'. Доступны: {', '.join(SUPPORTED_DETECTORS)}"
            )
        if det not in unique_detectors:
            unique_detectors.append(det)

    parsed_actions = parse_actions(actions)
    img_bgr, orig_w, orig_h, scale = _load_image_bgr(image_path)

    results: list[dict[str, Any]] = []
    for det in unique_detectors:
        res = _analyze_loaded_bgr(img_bgr, orig_w, orig_h, scale, det, parsed_actions)
        primary_face = res["faces"][0] if res["faces"] else None
        results.append(
            {
                "detector": det,
                "count": res["count"],
                "inference_ms": res["inference_ms"],
                "face_confidence": primary_face["face_confidence"] if primary_face else None,
                "dominant_emotion": primary_face["dominant_emotion"] if primary_face else None,
                "emotion_confidence": primary_face["confidence"] if primary_face else None,
                "age": primary_face["age"] if primary_face else None,
                "gender": primary_face["gender"] if primary_face else None,
                "faces": res["faces"],
            }
        )

    return {
        "success": True,
        "image": {"width": orig_w, "height": orig_h},
        "actions": parsed_actions,
        "benchmarks": results,
    }


def verify_faces(
    img1_path: str | Path,
    img2_path: str | Path,
    model_name: str | None = None,
    detector_backend: str | None = None,
) -> dict[str, Any]:
    """
    Compare two portrait photos using DeepFace facial recognition embeddings
    (for actor identity verification or stunt-double similarity scoring).
    """
    detector = (detector_backend or DEFAULT_DETECTOR).strip().lower()
    if detector not in SUPPORTED_DETECTORS:
        raise ValueError(
            f"Неизвестный детектор '{detector}'. Доступны: {', '.join(SUPPORTED_DETECTORS)}"
        )

    rec_model = resolve_recognition_model(model_name)
    bgr1, w1, h1, s1 = _load_image_bgr(img1_path)
    bgr2, w2, h2, s2 = _load_image_bgr(img2_path)
    started_at = time.perf_counter()

    try:
        with _INFERENCE_LOCK:
            raw = DeepFace.verify(
                img1_path=bgr1,
                img2_path=bgr2,
                model_name=rec_model,
                detector_backend=detector,
                distance_metric="cosine",
                enforce_detection=True,
                align=True,
                silent=True,
            )
            _LOADED_RECOGNITION_MODELS.add(rec_model)
            _LOADED_DETECTORS.add(detector)
    except ValueError as exc:
        if "face could not be detected" in str(exc).lower():
            raise AnalyzerError(
                "Не удалось обнаружить лицо на одном или обоих изображениях для сверки"
            ) from exc
        raise AnalyzerError(f"Ошибка сверки лиц: {exc}") from exc

    elapsed_ms = int(round((time.perf_counter() - started_at) * 1000))
    areas = raw.get("facial_areas") or {}

    return {
        "success": True,
        "verified": bool(raw.get("verified", False)),
        "distance": round(float(raw.get("distance", 0.0)), 4),
        "threshold": round(float(raw.get("threshold", 0.0)), 4),
        "similarity_pct": round(float(raw.get("confidence", 0.0)), 2),
        "model": str(raw.get("model", rec_model)),
        "detector": detector,
        "similarity_metric": str(raw.get("similarity_metric", "cosine")),
        "facial_areas": {
            "img1": _normalize_region(areas.get("img1"), w1, h1, s1),
            "img2": _normalize_region(areas.get("img2"), w2, h2, s2),
        },
        "images": {
            "img1": {"width": w1, "height": h1},
            "img2": {"width": w2, "height": h2},
        },
        "inference_ms": elapsed_ms,
    }


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Analyze facial emotions, age, and gender via DeepFace."
    )
    parser.add_argument("image_path", help="Path to the input image file")
    parser.add_argument(
        "--detector",
        default=DEFAULT_DETECTOR,
        choices=SUPPORTED_DETECTORS,
        help=f"Face detector backend (default: {DEFAULT_DETECTOR})",
    )
    parser.add_argument(
        "--actions",
        default=",".join(SUPPORTED_ACTIONS),
        help="Comma-separated actions: emotion,age,gender",
    )
    args = parser.parse_args()

    try:
        result = analyze_image(
            args.image_path,
            detector_backend=args.detector,
            actions=args.actions,
        )
        print(json.dumps(result, ensure_ascii=False, indent=2))
    except (AnalyzerError, ValueError) as exc:
        print(json.dumps({"success": False, "error": str(exc)}, ensure_ascii=False, indent=2))
        sys.exit(1)
    except Exception as exc:  # noqa: BLE001
        print(
            json.dumps(
                {"success": False, "error": f"Внутренняя ошибка анализатора: {exc}"},
                ensure_ascii=False,
                indent=2,
            )
        )
        sys.exit(1)


if __name__ == "__main__":
    main()
