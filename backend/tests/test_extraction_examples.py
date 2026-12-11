"""Synthetic regression examples, not a clinical accuracy benchmark."""
import pytest
from services.ai_service import fallback_extract

@pytest.mark.parametrize("prompt,expected", [
    ("Dr. Alice Rao. CardioGuard. 4 samples.", {"doctor": "Dr. Alice Rao", "product": "CardioGuard", "samples": 4}),
    ("Doctor Ravi Shah. OncoShield. 2 samples.", {"doctor": "Dr. Ravi Shah", "product": "OncoShield", "samples": 2}),
    ("Follow-up requested.", {"doctor": "", "hospital": "", "product": "", "samples": 0}),
])
def test_synthetic_fallback_examples(prompt, expected):
    output = fallback_extract(prompt)
    for key, value in expected.items():
        assert output[key] == value
    assert output["ai_meta"]["mode"] == "deterministic_fallback"
