"""
Test script to diagnose LLM question bank generation issues
"""
import os
import sys

project_root = r'E:\works\Classroom_Project'
os.chdir(project_root)
sys.path.insert(0, project_root)

print("=== Testing LLM Question Bank Generation ===\n")

# Test 1: Check if Ollama is running
print("1. Testing Ollama connection...")
try:
    import requests
    from config.config import LLMConfig
    
    ollama_url = LLMConfig.api_url()
    model_name = LLMConfig.model_name()
    
    print(f"   Ollama URL: {ollama_url}")
    print(f"   Model name: {model_name}")
    
    # Try to list models
    resp = requests.get(f"{ollama_url}/api/tags", timeout=5)
    if resp.status_code == 200:
        models = resp.json().get('models', [])
        model_names = [m.get('name', '') for m in models]
        print(f"   ✓ Ollama is running")
        print(f"   Available models: {model_names}")
        if model_name in model_names or any(model_name in m for m in model_names):
            print(f"   ✓ Model '{model_name}' is available")
        else:
            print(f"   ✗ Model '{model_name}' NOT found in available models")
            print(f"   You may need to run: ollama pull {model_name}")
    else:
        print(f"   ✗ Ollama responded with status {resp.status_code}")
except Exception as e:
    print(f"   ✗ Error connecting to Ollama: {e}")
    print("   Make sure Ollama is running: ollama serve")

# Test 2: Check LLM Manager import
print("\n2. Testing LLM Manager import...")
try:
    from LLM.llm_manager import LLMManager
    llm = LLMManager.from_env()
    print(f"   ✓ LLMManager imported successfully")
    print(f"   Model: {llm.model}")
    print(f"   Base URL: {llm.base}")
except Exception as e:
    print(f"   ✗ Error importing LLM Manager: {e}")
    import traceback
    traceback.print_exc()

# Test 3: Check Database connection
print("\n3. Testing Database connection...")
try:
    from Database.db import Database
    db = Database.from_env()
    print(f"   ✓ Connected to database: {db.db.name}")
    collections = db.db.list_collection_names()
    print(f"   Collections: {collections}")
except Exception as e:
    print(f"   ✗ Database error: {e}")
    import traceback
    traceback.print_exc()

# Test 4: Test with a sample text file
print("\n4. Testing question bank generation with sample text...")
try:
    # Create a small sample file
    sample_file = 'uploads/test_sample.txt'
    os.makedirs('uploads', exist_ok=True)
    with open(sample_file, 'w', encoding='utf-8') as f:
        f.write("""
Python Programming Basics

Variables and Data Types:
Python supports multiple data types including integers, floats, strings, and booleans.
Variables are created using simple assignment: x = 10

Control Flow:
Python uses if-else statements for conditional execution.
For loops and while loops are used for iteration.

Functions:
Functions are defined using the def keyword.
Functions can accept parameters and return values.
        """)
    
    print(f"   Created sample file: {sample_file}")
    
    from LLM.llm_manager import LLMManager
    from Database.db import Database
    
    print("   Generating question bank... (this may take 30-60 seconds)")
    llm = LLMManager.from_env()
    
    try:
        qbank = llm.generate_question_bank_from_file(sample_file, "Python Programming")
        print(f"   ✓ Question bank generated!")
        print(f"   Structure keys: {qbank.keys()}")
        print(f"   Multiple choice: {len(qbank.get('multiple_choice', []))} questions")
        print(f"   Very short: {len(qbank.get('very_short', []))} questions")
        print(f"   Descriptive: {len(qbank.get('descriptive', []))} questions")
        
        # Check if raw LLM response is present
        if '_raw_llm' in qbank:
            print(f"   Raw LLM response (first 200 chars): {qbank['_raw_llm'][:200]}")
        
        # Try to save to MongoDB
        print("\n   Saving to MongoDB...")
        db = Database.from_env()
        qbank_id = db.save_normalized_qbank("Python Programming", qbank)
        print(f"   ✓ Saved to MongoDB with ID: {qbank_id}")
        
        # Verify retrieval
        retrieved = db.get_qbank(qbank_id)
        if retrieved:
            print(f"   ✓ Successfully retrieved question bank from MongoDB")
            print(f"   Course: {retrieved.get('course')}")
        else:
            print(f"   ✗ Could not retrieve question bank from MongoDB")
            
    except requests.exceptions.Timeout:
        print("   ✗ Timeout waiting for Ollama response")
        print("   The model may be downloading or taking too long to respond")
    except requests.exceptions.ConnectionError:
        print("   ✗ Could not connect to Ollama")
        print("   Make sure Ollama is running: ollama serve")
    except Exception as e:
        print(f"   ✗ Error during generation: {e}")
        import traceback
        traceback.print_exc()
        
except Exception as e:
    print(f"   ✗ Test failed: {e}")
    import traceback
    traceback.print_exc()

print("\n=== Diagnostic Complete ===")
