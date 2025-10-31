"""
Test script to verify MongoDB connection and create test collections
"""
import os
import sys

# ensure we're in the project root
project_root = r'E:\works\Classroom_Project'
os.chdir(project_root)
sys.path.insert(0, project_root)

print(f"Working directory: {os.getcwd()}")
print(f"Config file exists: {os.path.exists('config/app.config.ini')}")

from Database.db import Database, DB_NAME, QBANKS_COLLECTION, SESSIONS_COLLECTION, ANSWERS_COLLECTION
from configparser import ConfigParser

# verify config reading
config = ConfigParser()
config.read('config/app.config.ini')
print("\n=== Config File Contents ===")
for section in config.sections():
    print(f"[{section}]")
    for key, value in config.items(section):
        print(f"  {key} = {value}")

print("\n=== Database Module Variables ===")
print(f"DB_NAME: {DB_NAME}")
print(f"QBANKS_COLLECTION: {QBANKS_COLLECTION}")
print(f"SESSIONS_COLLECTION: {SESSIONS_COLLECTION}")
print(f"ANSWERS_COLLECTION: {ANSWERS_COLLECTION}")

# test connection
print("\n=== Testing MongoDB Connection ===")
try:
    db = Database.from_env()
    print(f"✓ Connected to database: {db.db.name}")
    
    # list existing collections
    existing = db.db.list_collection_names()
    print(f"✓ Existing collections: {existing if existing else '(none yet)'}")
    
    # create a test question bank to force collection creation
    print("\n=== Creating Test Question Bank ===")
    test_qbank = {
        'multiple_choice': [
            {
                'id': 'test_q1',
                'question': 'What is 2+2?',
                'options': ['3', '4', '5', '6'],
                'answer': 'B',
                'explanation': 'Basic arithmetic'
            }
        ],
        'very_short': [],
        'descriptive': []
    }
    
    qbank_id = db.save_normalized_qbank('Test Course', test_qbank)
    print(f"✓ Test question bank created with ID: {qbank_id}")
    
    # verify collections now exist
    updated_collections = db.db.list_collection_names()
    print(f"✓ Collections after test insert: {updated_collections}")
    
    # retrieve the test qbank
    retrieved = db.get_qbank(qbank_id)
    print(f"✓ Retrieved question bank: {retrieved['course']}")
    
    print("\n=== Success! ===")
    print(f"Check MongoDB Compass for database: '{DB_NAME}'")
    print(f"Collection: '{QBANKS_COLLECTION}'")
    
except Exception as e:
    print(f"✗ Error: {e}")
    import traceback
    traceback.print_exc()
