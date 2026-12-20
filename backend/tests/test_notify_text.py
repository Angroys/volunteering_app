from app.notify.text import translate

BODY = "Info desk needs more time. Message your coordinator if you can."


def test_ready_made_stay_request_is_translated():
    title, body = translate("announcement", "Can you stay until 18:30?", BODY, "ru")
    assert title == "Сможете остаться до 18:30?" and body.startswith("Info desk: нужно")
    title, body = translate("announcement", "Can you stay until 18:30?", BODY, "ro")
    assert title == "Poți rămâne până la 18:30?" and body.startswith("Info desk: e nevoie")


def test_own_words_stay_as_typed():
    for title, body in (("Can you stay until 18:30?", "Pizza is on us"), ("Shift tomorrow: bring water", None)):
        assert translate("announcement", title, body, "ru") == (title, body)
    assert translate("announcement", "Can you stay until 18:30?", BODY, "en") == ("Can you stay until 18:30?", BODY)
