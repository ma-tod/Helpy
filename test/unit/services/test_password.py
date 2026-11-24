from app.src.services.auth.password import get_password_hash, verify_password


def test_verify_password_matches_original():
    hashed = get_password_hash("correct-password")
    assert verify_password("correct-password", hashed) is True


def test_verify_password_rejects_wrong_password():
    hashed = get_password_hash("correct-password")
    assert verify_password("wrong-password", hashed) is False


def test_get_password_hash_does_not_store_plaintext():
    hashed = get_password_hash("correct-password")
    assert hashed != "correct-password"
