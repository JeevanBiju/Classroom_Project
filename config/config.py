"""
Configuration utility module for Classroom Tutor AI
Reads config from YAML file and provides easy access to settings
"""
import os
import yaml
from pathlib import Path

# find project root (where config folder is located)
_current_file = Path(__file__).resolve()
_project_root = _current_file.parent.parent
_config_path = _project_root / 'config' / 'config.yaml'

# load config
_config = {}
if _config_path.exists():
    with open(_config_path, 'r', encoding='utf-8') as f:
        _config = yaml.safe_load(f) or {}
else:
    print(f"Warning: Config file not found at {_config_path}")


def get(key_path: str, default=None):
    """
    Get config value using dot notation.
    Example: get('app.process_sec') or get('mongodb.db_name')
    """
    keys = key_path.split('.')
    value = _config
    for key in keys:
        if isinstance(value, dict):
            value = value.get(key)
        else:
            return default
        if value is None:
            return default
    return value


def get_all():
    """Get the entire config dictionary"""
    return _config


# convenience accessors for commonly used values
class AppConfig:
    @staticmethod
    def yolo_weights():
        return get('app.yolo_weights', 'models/yolov8s.pt')
    
    @staticmethod
    def backend_port():
        return int(get('app.backend_port', 8009))
    
    @staticmethod
    def backend_host():
        return get('app.backend_host', '0.0.0.0')
    
    @staticmethod
    def limit_concurrency():
        return int(get('app.limit_concurrency', 10))
    
    @staticmethod
    def timeout_keep_alive():
        return int(get('app.timeout_keep_alive', 5))


class MongoDBConfig:
    @staticmethod
    def uri():
        return os.getenv('MONGO_URI', get('mongodb.uri', 'mongodb://localhost:27017'))
    
    @staticmethod
    def db_name():
        return os.getenv('MONGO_DB', get('mongodb.db_name', 'classroom_tutor_ai'))
    
    @staticmethod
    def question_banks_collection():
        return get('mongodb.collections.question_banks', 'question_banks')
    
    @staticmethod
    def sessions_collection():
        return get('mongodb.collections.sessions', 'sessions')
    
    @staticmethod
    def answers_collection():
        return get('mongodb.collections.answers', 'answers')
    
    @staticmethod
    def students_collection():
        return get('mongodb.collections.students', 'students')


class LLMConfig:
    @staticmethod
    def model_name():
        return get('llm.model_name', 'gemma3:4b')
    
    @staticmethod
    def api_url():
        return get('llm.api_url', 'http://localhost:11434')
    
    @staticmethod
    def temperature():
        return float(get('llm.temperature', 0.7))
    
    @staticmethod
    def max_tokens():
        return int(get('llm.max_tokens', 2000))
    
    @staticmethod
    def timeout():
        return int(get('llm.timeout', 300))


class CVConfig:
    @staticmethod
    def process_sec():
        """Number of seconds the CV module should process at most"""
        return int(get('cv.process_sec', 5))
    
    @staticmethod
    def detection_class():
        return int(get('cv.detection_class', 0))
    
    @staticmethod
    def snapshot_dir():
        return get('cv.snapshot_dir', 'snapshots')
