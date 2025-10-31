import os
import random
from typing import Optional
import cv2
import threading

# Fix OpenMP duplicate library issue BEFORE importing torch/ultralytics
os.environ['KMP_DUPLICATE_LIB_OK'] = 'TRUE'

# module-level cached model
_YOLO_MODEL = None
_MODEL_LOCK = threading.Lock()


def _load_yolo_model(weights_path: str = 'yolov8s.pt'):
    """Lazily import ultralytics.YOLO and load the model from models/yolov8s.pt when available.

    Raises RuntimeError if ultralytics is not installed.
    """
    global _YOLO_MODEL
    if _YOLO_MODEL is not None:
        return _YOLO_MODEL

    try:
        from ultralytics import YOLO as _YOLOCLASS
    except Exception:
        raise RuntimeError('ultralytics is required for YOLOv8. Install with pip install ultralytics')

    with _MODEL_LOCK:
        if _YOLO_MODEL is not None:
            return _YOLO_MODEL

        # prefer weights in models/ for offline setups
        models_dir_path = os.path.join(os.getcwd(), 'models')
        local_model_path = os.path.join(models_dir_path, 'yolov8s.pt')
        if os.path.exists(local_model_path):
            _YOLO_MODEL = _YOLOCLASS(local_model_path)
        elif os.path.exists(weights_path):
            _YOLO_MODEL = _YOLOCLASS(weights_path)
        else:
            # fall back to named model (may attempt download if allowed)
            _YOLO_MODEL = _YOLOCLASS('yolov8s.pt')

    return _YOLO_MODEL


def select_random_person_from_video(source: str, out_path: Optional[str] = None, max_frames: int = 300, duration_seconds: int = None, conf_thresh: float = 0.3, retry_attempts: int = 0, retry_seconds: int = 2) -> Optional[dict]:
    """Detect persons in the first `duration_seconds` seconds of `source` and return a cropped snapshot.

    Returns None if no person is detected within the allowed frames/duration.
    """
    # Use config value if not provided
    if duration_seconds is None:
        from config.config import CVConfig
        duration_seconds = CVConfig.process_sec()
    
    model = _load_yolo_model()

    # open video capture (allow numeric string indices)
    def _open_cap(src):
        try:
            if isinstance(src, str) and src.isdigit():
                return cv2.VideoCapture(int(src))
        except Exception:
            pass
        return cv2.VideoCapture(src)

    detections = []
    attempts = max(1, retry_attempts + 1)
    for attempt in range(attempts):
        dur = duration_seconds if attempt == 0 else retry_seconds
        cap = _open_cap(source)
        if not cap.isOpened():
            try:
                cap.release()
            except Exception:
                pass
            continue

        frame_count = 0
        fps = cap.get(cv2.CAP_PROP_FPS) or 0
        try:
            fps = float(fps)
        except Exception:
            fps = 0

        if fps and fps > 0:
            frames_limit = int(min(max_frames, max(1, int(fps * dur))))
        else:
            frames_limit = int(min(max_frames, dur * 30))

        while frame_count < frames_limit:
            ret, frame = cap.read()
            if not ret:
                break
            frame_count += 1

            # perform person-only detection with confidence threshold
            # Get detection class from config (default: 0 = person)
            from config.config import CVConfig
            detection_class = CVConfig.detection_class()
            
            try:
                try:
                    results = model(frame, classes=[detection_class], conf=conf_thresh)
                except TypeError:
                    # some ultralytics versions don't accept conf in call
                    results = model(frame, classes=[detection_class])

                for r in results:
                    boxes = getattr(r, 'boxes', [])
                    for box in boxes:
                        conf = float(box.conf[0]) if hasattr(box, 'conf') else 0.0
                        if conf >= conf_thresh:
                            x1, y1, x2, y2 = map(int, box.xyxy[0].tolist())
                            w = x2 - x1
                            h = y2 - y1
                            detections.append({'frame': frame.copy(), 'box': {'x': x1, 'y': y1, 'w': w, 'h': h, 'conf': conf}})
            except Exception:
                # don't crash the loop on single-frame errors; continue
                pass

        try:
            cap.release()
        except Exception:
            pass

        if detections:
            break

    if not detections:
        return None

    sel = random.choice(detections)
    box = sel['box']
    frame = sel['frame']
    # ensure coordinates are within bounds
    h_img, w_img = frame.shape[:2]
    x1 = max(0, box['x'])
    y1 = max(0, box['y'])
    x2 = min(w_img, x1 + box['w'])
    y2 = min(h_img, y1 + box['h'])
    crop = frame[y1:y2, x1:x2]

    if out_path is None:
        from config.config import CVConfig
        snapshots_dir = os.path.join(os.getcwd(), CVConfig.snapshot_dir())
        os.makedirs(snapshots_dir, exist_ok=True)
        out_path = os.path.join(snapshots_dir, f"snapshot_{random.randint(1000,9999)}.jpg")
    else:
        # ensure parent dir exists
        os.makedirs(os.path.dirname(out_path) or '.', exist_ok=True)

    cv2.imwrite(out_path, crop)
    return {'snapshot_path': out_path, 'box': box}


def get_random_person_from_camera(cam_index=0, save_snapshot: Optional[str] = None):
    return select_random_person_from_video(int(cam_index), out_path=save_snapshot, max_frames=30)

