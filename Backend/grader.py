from rapidfuzz import fuzz
from typing import List


def grade_mcq(selected_option: str, correct_option: str) -> dict:
    ok = selected_option.strip().lower() == correct_option.strip().lower()
    return {'correct': ok, 'score': 1.0 if ok else 0.0}


def grade_short_answer(answer: str, reference: str, threshold: float = 70.0) -> dict:
    # use token sort ratio for forgiving matching
    score = fuzz.token_sort_ratio(answer, reference)
    correct = score >= threshold
    return {'correct': correct, 'score': score}


def grade_descriptive(answer: str, reference: str) -> dict:
    # return percentage similarity
    score = fuzz.token_sort_ratio(answer, reference)
    return {'score': score, 'comment': f"Similarity: {score:.1f}%"}
