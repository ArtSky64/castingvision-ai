import sys
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "python"))

import face_analyzer  # noqa: E402
import inference_server  # noqa: E402


def test_parse_actions_and_recognition_model():
    assert face_analyzer.parse_actions(None) == ["emotion", "age", "gender"]
    assert face_analyzer.parse_actions("emotion, age, emotion") == ["emotion", "age"]
    assert face_analyzer.resolve_recognition_model("sface") == "SFace"
    assert face_analyzer.resolve_recognition_model("facenet512") == "Facenet512"
    with pytest.raises(ValueError):
        face_analyzer.parse_actions("race")
    with pytest.raises(ValueError):
        face_analyzer.resolve_recognition_model("unknown_model")


def test_normalize_distribution_preserves_order_and_sum():
    raw = {"happy": 80.0, "neutral": 15.0, "sad": 5.0}
    norm = face_analyzer._normalize_distribution(raw)
    assert list(norm.keys()) == ["happy", "neutral", "sad"]
    assert pytest.approx(sum(norm.values()), abs=1e-3) == 1.0
    assert norm["happy"] == 0.8


def test_normalize_region_rescales_and_clamps():
    region = {"x": 50, "y": 40, "w": 100, "h": 120, "left_eye": (90, 80), "right_eye": (70, 82)}
    res = face_analyzer._normalize_region(region, orig_w=1000, orig_h=800, scale=0.5)
    assert res == {
        "x": 100,
        "y": 80,
        "w": 200,
        "h": 240,
        "left_eye": [180, 160],
        "right_eye": [140, 164],
    }


def test_load_image_supports_unicode_path_and_exif_transpose(tmp_path):
    img = Image.new("RGB", (120, 60), color=(20, 40, 60))
    exif = img.getexif()
    exif[274] = 6
    unicode_path = tmp_path / "тест_фото.jpg"
    img.save(unicode_path, exif=exif)

    bgr, orig_w, orig_h, scale = face_analyzer._load_image_bgr(unicode_path)
    assert (orig_w, orig_h) == (60, 120)
    assert scale == 1.0
    assert bgr.shape == (120, 60, 3)
    assert bgr.dtype == np.uint8


def test_invalid_file_raises_analyzer_error(tmp_path):
    bad_file = tmp_path / "corrupt.jpg"
    bad_file.write_bytes(b"not-an-image")
    with pytest.raises(face_analyzer.AnalyzerError):
        face_analyzer.analyze_image(bad_file)


def test_non_face_image_honestly_returns_zero_faces_and_benchmark(tmp_path):
    blank_path = tmp_path / "solid_blue.png"
    Image.new("RGB", (320, 240), color=(0, 0, 255)).save(blank_path)

    result = face_analyzer.analyze_image(
        blank_path,
        detector_backend="yunet",
        actions=["emotion"],
    )
    assert result["success"] is True
    assert result["count"] == 0
    assert result["faces"] == []

    bench = face_analyzer.benchmark_detectors(
        blank_path,
        detectors=["yunet", "opencv"],
        actions=["emotion"],
    )
    assert bench["success"] is True
    assert [b["detector"] for b in bench["benchmarks"]] == ["yunet", "opencv"]
    assert all(b["count"] == 0 for b in bench["benchmarks"])


def test_verify_faces_rejects_blank_images(tmp_path):
    p1 = tmp_path / "b1.png"
    p2 = tmp_path / "b2.png"
    Image.new("RGB", (200, 200), color=(10, 20, 30)).save(p1)
    Image.new("RGB", (200, 200), color=(30, 20, 10)).save(p2)

    with pytest.raises(face_analyzer.AnalyzerError):
        face_analyzer.verify_faces(p1, p2, model_name="SFace", detector_backend="yunet")


def test_runtime_info_includes_cached_detectors_and_recognition():
    info = face_analyzer.get_runtime_info()
    assert "cached_detectors" in info
    assert "cached_recognition_models" in info
    assert info["cached_detectors"]["opencv"] is True
    assert info["cached_detectors"]["mtcnn"] is True


def test_flask_endpoints_validate_bad_payloads():
    client = inference_server.app.test_client()
    assert client.post("/analyze", json={}).status_code == 400
    assert client.post("/benchmark", json={}).status_code == 400
    assert client.post("/verify", json={}).status_code == 400
    assert client.post(
        "/analyze",
        json={"image_path": "missing.jpg", "actions": ["invalid_attr"]},
    ).status_code == 400
