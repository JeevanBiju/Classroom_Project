import os
import json
import requests
import re
import hashlib
import uuid
from typing import List, Dict
from config.config import LLMConfig

# Use config instead of hardcoded values
OLLAMA_URL = LLMConfig.api_url()
MODEL_NAME = LLMConfig.model_name()


def extract_text_from_pdf(path: str) -> str:
    try:
        import fitz  # PyMuPDF
    except Exception as e:
        raise RuntimeError("PyMuPDF (fitz) is required to extract text from PDFs. Please install with `pip install PyMuPDF`") from e

    doc = fitz.open(path)
    texts = []
    for page in doc:
        texts.append(page.get_text())
    return "\n".join(texts)


def extract_text_from_ppt(path: str) -> str:
    """Extract text from PowerPoint files (.ppt, .pptx)"""
    try:
        from pptx import Presentation
    except Exception as e:
        raise RuntimeError("python-pptx is required to extract text from PowerPoint files. Please install with `pip install python-pptx`") from e
    
    prs = Presentation(path)
    texts = []
    for slide in prs.slides:
        for shape in slide.shapes:
            if hasattr(shape, "text"):
                texts.append(shape.text)
    return "\n".join(texts)


class LLMManager:
    def __init__(self, model: str = MODEL_NAME, base_url: str = OLLAMA_URL):
        self.model = model
        self.base = base_url

    @classmethod
    def from_env(cls):
        return cls()

    def _call_ollama(self, prompt: str, params: Dict = None) -> str:
        """Call Ollama API and handle streaming NDJSON response"""
        url = f"{self.base}/api/generate"
        payload = {
            "model": self.model,
            "prompt": prompt,
            "stream": False  # Request non-streaming response
        }
        if params:
            payload.update(params)
        
        try:
            # Get timeout from config
            timeout = LLMConfig.timeout()
            r = requests.post(url, json=payload, timeout=timeout)
            r.raise_for_status()
            data = r.json()
            # Ollama returns 'response' field for non-streaming
            return data.get('response', '')
        except requests.exceptions.Timeout:
            timeout = LLMConfig.timeout()
            raise RuntimeError(f"⏱️ Ollama request timed out after {timeout} seconds. The document might be too large or Ollama is not responding. Please check if Ollama is running: 'ollama serve'")
        except requests.exceptions.ConnectionError:
            raise RuntimeError(f"🔌 Cannot connect to Ollama at {self.base}. Please ensure Ollama is running: 'ollama serve'")
        except requests.exceptions.JSONDecodeError:
            # If stream was still enabled, fall back to parsing NDJSON
            lines = r.text.strip().split('\n')
            full_response = []
            for line in lines:
                if line.strip():
                    try:
                        chunk = json.loads(line)
                        if 'response' in chunk:
                            full_response.append(chunk['response'])
                    except json.JSONDecodeError:
                        continue
            return ''.join(full_response)

    def generate_question_bank_from_file(self, filepath: str, course: str) -> Dict:
        # read text (support pdf and txt)
        if filepath.lower().endswith('.pdf'):
            text = extract_text_from_pdf(filepath)
        elif filepath.lower().endswith(('.ppt', '.pptx')):
            text = extract_text_from_ppt(filepath)
        else:
            # Handle .txt and other text files
            with open(filepath, 'r', encoding='utf-8', errors='ignore') as f:
                text = f.read()

        system_prompt = f"You are an exam question generator for the course: {course}. "
        system_prompt += "From the provided lecture notes, create three sections of questions: multiple choice, very short answer, and descriptive answers. "
        system_prompt += "Return JSON with keys: multiple_choice (list of {question, options, answer}), very_short (list of {question, answer}), descriptive (list of {question, answer}). "
        system_prompt += "For multiple choice questions: 'options' should be an array of option texts, and 'answer' should be the letter (A, B, C, or D) of the correct option. "
        system_prompt += "Aim for 200 multiple choice, 100 very short, and 50 descriptive, but if length is insufficient, generate proportionally."

        prompt = system_prompt + "\n\nNotes:\n" + text[:20000]

        resp = self._call_ollama(prompt)
        parsed = self.extract_json_from_text(resp)
        norm = self.normalize_qbank(parsed)
        # also keep raw response for debugging
        norm['_raw_llm'] = resp
        return norm

    def normalize_qbank(self, raw: dict) -> dict:
        # Ensure structure with keys: multiple_choice, very_short, descriptive
        out = {'multiple_choice': [], 'very_short': [], 'descriptive': []}

        def make_stable_id(text: str) -> str:
            # normalize whitespace, lower, remove punctuation
            s = re.sub(r"\s+", ' ', text.strip().lower())
            s = re.sub(r"[^a-z0-9 ]+", '', s)
            # use uuid5 with a namespace for determinism
            return str(uuid.uuid5(uuid.NAMESPACE_URL, s))

        for k in ['multiple_choice', 'very_short', 'descriptive']:
            items = raw.get(k) or []
            for i, it in enumerate(items):
                qtext = it.get('question') or it.get('q') or ''
                qid = it.get('id') or it.get('qid') or make_stable_id(qtext or f"{k}_{i}")
                entry = dict(it)
                entry['id'] = qid
                # ensure MCQ options and answer fields exist with normalized keys
                if k == 'multiple_choice':
                    entry['options'] = entry.get('options') or entry.get('choices') or []
                    # canonicalize answer field
                    if 'answer' not in entry and 'correct' in entry:
                        entry['answer'] = entry['correct']
                    
                    # Normalize answer to be a letter (A, B, C, D, etc.)
                    answer = entry.get('answer', '')
                    options = entry.get('options', [])
                    
                    # If answer is already a single letter, keep it
                    if len(answer) == 1 and answer.upper() in 'ABCDEFGHIJ':
                        entry['answer'] = answer.upper()
                    # If answer is the full text of an option, convert to letter
                    elif options and answer in options:
                        idx = options.index(answer)
                        entry['answer'] = chr(65 + idx)  # A, B, C, D...
                    # Try to find the answer in options (case-insensitive)
                    elif options:
                        answer_lower = str(answer).lower().strip()
                        for idx, opt in enumerate(options):
                            if str(opt).lower().strip() == answer_lower:
                                entry['answer'] = chr(65 + idx)  # A, B, C, D...
                                break
                        else:
                            # If answer not found in options, default to 'A'
                            if options:
                                entry['answer'] = 'A'
                    else:
                        # No options available, default to 'A'
                        entry['answer'] = 'A'
                
                out[k].append(entry)

        return out

    def extract_json_from_text(self, text: str):
        # try direct parse
        try:
            return json.loads(text)
        except Exception:
            pass

        # find first JSON object
        start = text.find('{')
        if start != -1:
            depth = 0
            for i in range(start, len(text)):
                if text[i] == '{':
                    depth += 1
                elif text[i] == '}':
                    depth -= 1
                    if depth == 0:
                        candidate = text[start:i+1]
                        try:
                            return json.loads(candidate)
                        except Exception:
                            break

        # try to find array
        m = re.search(r"(\[.*\])", text, flags=re.DOTALL)
        if m:
            try:
                return json.loads(m.group(1))
            except Exception:
                pass

        # fallback
        return {'raw': text}
