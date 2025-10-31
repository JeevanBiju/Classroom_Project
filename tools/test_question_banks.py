"""
Test script to verify question bank API endpoints
"""
import requests
import json

BASE_URL = "http://localhost:8009"

print("=" * 60)
print("Testing Question Bank API Endpoints")
print("=" * 60)

# Test 1: List question banks
print("\n1. Testing /list_question_banks endpoint...")
try:
    response = requests.get(f"{BASE_URL}/list_question_banks")
    print(f"   Status Code: {response.status_code}")
    
    if response.status_code == 200:
        data = response.json()
        print(f"   Response keys: {data.keys()}")
        
        if 'qbanks' in data:
            qbanks = data['qbanks']
            print(f"   Number of question banks: {len(qbanks)}")
            
            if len(qbanks) > 0:
                print("\n   Question Banks Found:")
                for i, qb in enumerate(qbanks):
                    print(f"\n   [{i+1}] ID: {qb.get('_id')}")
                    print(f"       Course: {qb.get('course')}")
                    print(f"       Created: {qb.get('created_at')}")
                    
                    # Check if qbank data exists
                    if 'qbank' in qb:
                        qbank_data = qb['qbank']
                        print(f"       MCQ: {len(qbank_data.get('multiple_choice', []))}")
                        print(f"       Short: {len(qbank_data.get('very_short', []))}")
                        print(f"       Descriptive: {len(qbank_data.get('descriptive', []))}")
                    else:
                        print(f"       WARNING: No 'qbank' field in document!")
                        print(f"       Document keys: {qb.keys()}")
                
                # Test loading first question bank
                if len(qbanks) > 0:
                    first_qb_id = qbanks[0]['_id']
                    print(f"\n2. Testing /get_question_bank/{first_qb_id} endpoint...")
                    
                    response2 = requests.get(f"{BASE_URL}/get_question_bank/{first_qb_id}")
                    print(f"   Status Code: {response2.status_code}")
                    
                    if response2.status_code == 200:
                        qb_data = response2.json()
                        print(f"   Response keys: {qb_data.keys()}")
                        print(f"   MCQ count: {len(qb_data.get('multiple_choice', []))}")
                        print(f"   Short count: {len(qb_data.get('very_short', []))}")
                        print(f"   Descriptive count: {len(qb_data.get('descriptive', []))}")
                    else:
                        print(f"   ERROR: {response2.text}")
            else:
                print("\n   ⚠️  No question banks found in database!")
                print("   Please generate a question bank in the LLM tab first.")
        else:
            print(f"   ERROR: No 'qbanks' key in response")
            print(f"   Full response: {json.dumps(data, indent=2)}")
    else:
        print(f"   ERROR: {response.text}")
        
except requests.exceptions.ConnectionError:
    print("   ❌ ERROR: Cannot connect to backend at", BASE_URL)
    print("   Make sure the backend is running:")
    print("   uvicorn Backend.main:app --host 0.0.0.0 --port 8009 --reload")
except Exception as e:
    print(f"   ❌ ERROR: {e}")

print("\n" + "=" * 60)
print("Test Complete")
print("=" * 60)
