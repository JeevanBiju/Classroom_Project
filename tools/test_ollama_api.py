"""
Quick test of fixed Ollama API call
"""
import requests
import json

# Test Ollama API directly
url = "http://localhost:11434/api/generate"
payload = {
    "model": "gemma3:4b",
    "prompt": "Say hello in one sentence.",
    "stream": False
}

print("Testing Ollama API with stream=False...")
try:
    r = requests.post(url, json=payload, timeout=30)
    r.raise_for_status()
    print(f"Status: {r.status_code}")
    print(f"Response type: {type(r.text)}")
    print(f"Response length: {len(r.text)} chars")
    print(f"First 200 chars: {r.text[:200]}")
    
    # Try to parse JSON
    data = r.json()
    print(f"\n✓ JSON parsed successfully!")
    print(f"Keys: {data.keys()}")
    if 'response' in data:
        print(f"Response field: {data['response'][:100]}")
    print(f"\nFull response:")
    print(json.dumps(data, indent=2)[:500])
    
except requests.exceptions.JSONDecodeError as e:
    print(f"\n✗ JSON decode error: {e}")
    print(f"\nRaw response text (first 500 chars):")
    print(r.text[:500])
    print("\nTrying NDJSON parsing...")
    lines = r.text.strip().split('\n')
    print(f"Number of lines: {len(lines)}")
    full_response = []
    for i, line in enumerate(lines[:5]):  # show first 5 lines
        print(f"Line {i}: {line[:100]}")
        try:
            chunk = json.loads(line)
            if 'response' in chunk:
                full_response.append(chunk['response'])
        except:
            pass
    if full_response:
        print(f"\n✓ Successfully parsed {len(full_response)} chunks")
        print(f"Concatenated response: {''.join(full_response)[:200]}")
except Exception as e:
    print(f"\n✗ Error: {e}")
    import traceback
    traceback.print_exc()
