"""
Test script to verify YAML config is working correctly
"""
import os
import sys

# ensure we're in the project root
project_root = r'E:\works\Classroom_Project'
os.chdir(project_root)
sys.path.insert(0, project_root)

print(f"Working directory: {os.getcwd()}")
print(f"YAML config exists: {os.path.exists('config/app.config.yaml')}")

print("\n=== Testing Config Module ===")
from config.config import AppConfig, MongoDBConfig, LLMConfig, get

# Test individual getters
print("\n--- App Config ---")
print(f"process_sec: {AppConfig.process_sec()}")
print(f"yolo_weights: {AppConfig.yolo_weights()}")
print(f"backend_port: {AppConfig.backend_port()}")

print("\n--- MongoDB Config ---")
print(f"uri: {MongoDBConfig.uri()}")
print(f"db_name: {MongoDBConfig.db_name()}")
print(f"question_banks_collection: {MongoDBConfig.question_banks_collection()}")
print(f"sessions_collection: {MongoDBConfig.sessions_collection()}")
print(f"answers_collection: {MongoDBConfig.answers_collection()}")

print("\n--- LLM Config ---")
print(f"model_name: {LLMConfig.model_name()}")
print(f"api_url: {LLMConfig.api_url()}")
print(f"temperature: {LLMConfig.temperature()}")
print(f"max_tokens: {LLMConfig.max_tokens()}")

print("\n--- Using dot notation ---")
print(f"get('app.process_sec'): {get('app.process_sec')}")
print(f"get('mongodb.collections.question_banks'): {get('mongodb.collections.question_banks')}")
print(f"get('llm.model_name'): {get('llm.model_name')}")

print("\n=== Testing Database Module with YAML Config ===")
from Database.db import Database, DB_NAME, QBANKS_COLLECTION, SESSIONS_COLLECTION, ANSWERS_COLLECTION

print(f"DB_NAME: {DB_NAME}")
print(f"QBANKS_COLLECTION: {QBANKS_COLLECTION}")
print(f"SESSIONS_COLLECTION: {SESSIONS_COLLECTION}")
print(f"ANSWERS_COLLECTION: {ANSWERS_COLLECTION}")

# Test MongoDB connection
print("\n=== Testing MongoDB Connection ===")
try:
    db = Database.from_env()
    print(f"✓ Connected to database: {db.db.name}")
    collections = db.db.list_collection_names()
    print(f"✓ Existing collections: {collections}")
    print("\n✅ All config tests passed!")
except Exception as e:
    print(f"✗ Error: {e}")
    import traceback
    traceback.print_exc()
