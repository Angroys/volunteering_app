"""The column model, against a local stand-in server. Nothing leaves the machine."""
import json
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest

from app.ingest.llm_mapper import map_unknown_columns
from app.ingest.sniffer import ColumnPick

HEADER = ["Nume", "Wie erreichen", "ana@example.com"]
ROWS = [["Ana Rusu", "069 111 222", "ceva"], ["Ion Popa", "069 111 333", "altceva"]]
PICKED = {"name": ColumnPick(0, 1.0, "Nume", "header")}


@pytest.fixture
def model(monkeypatch):
    seen = {"requests": [], "status": 200, "content": '{"1": "phone"}'}

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            body = self.rfile.read(int(self.headers["Content-Length"])).decode()
            seen["requests"].append((self.path, dict(self.headers), body))
            self.send_response(seen["status"])
            self.end_headers()
            try:
                for _ in range(10 if seen.get("delay") else 0):   # each read is quick, the whole is not
                    self.wfile.write(b" ")
                    self.wfile.flush()
                    time.sleep(seen["delay"])
                self.wfile.write(json.dumps({"choices": [{"message": {"content": seen["content"]}}]}).encode())
            except (BrokenPipeError, ConnectionResetError):
                pass

        def log_message(self, *a):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    monkeypatch.setenv("TGV_INGEST_LLM", "1")
    monkeypatch.setenv("TGV_INGEST_LLM_URL", f"http://127.0.0.1:{server.server_port}/v1")
    monkeypatch.setenv("TGV_INGEST_LLM_API_KEY", "test-key")
    yield seen
    server.shutdown()
    server.server_close()


def ask(missing=("phone", "age")):
    return map_unknown_columns(HEADER, ROWS, list(missing), PICKED)


def test_maps_a_column_and_sends_the_key(model):
    assert ask() == {"phone": 1}
    path, headers, _ = model["requests"][0]
    assert path == "/v1/chat/completions" and headers["Authorization"] == "Bearer test-key"
    assert not headers["User-Agent"].startswith("Python-urllib")


def test_no_personal_data_is_sent(model):
    ask()
    body = model["requests"][0][2]
    for private in ("Ana", "Rusu", "Popa", "069", "111", "example.com"):
        assert private not in body
    assert "999 999 999" in body and "Wie erreichen" in body


@pytest.mark.parametrize("content,expected", [
    ('```json\n{"1": "phone"}\n```', {"phone": 1}),
    ('{"0": "phone"}', {}),                # already used
    ('{"99": "phone", "x": "age"}', {}),   # no such column
    ('{"1": ["phone"], "2": null}', {}),
    ('{"1": "phone", "2": "phone"}', {"phone": 1}),
    ('{"1": "age"}', {}),                  # a phone number is no age
    ('{"1": "none", "2": "password"}', {}),
    ('{"phone": 1}', {}),
    ("[]", {}),
    ("I am not sure", {}),
    (None, {}),
])
def test_answers_are_checked(model, content, expected):
    model["content"] = content
    assert ask() == expected


def test_a_refusal_does_not_stop_the_import(model):
    model["status"] = 429
    assert ask() == {}


def test_not_called_when_off_or_nothing_is_left(model, monkeypatch):
    assert map_unknown_columns(["Nume"], [["Ana Rusu"]], ["phone"], PICKED) == {}
    monkeypatch.setenv("TGV_INGEST_LLM", "0")
    assert ask() == {}
    assert not model["requests"]


@pytest.mark.parametrize("header,cells", [("Mărimea la tricou", ["44", "46"]), ("Размер футболки", ["M", "L"]),
                                          ("Tee fit", ["M", "n/a"]), ("", ["M", "XL", "2XL"])])
def test_a_shirt_size_is_never_a_room(model, header, cells):
    model["content"] = '{"0": "room", "1": "room"}'
    assert map_unknown_columns([header, "Spot"], [[c, "Gate"] for c in cells], ["room"], {}) == {"room": 1}
    sent = json.loads(json.loads(model["requests"][0][2])["messages"][1]["content"])["columns"]
    assert [c["col"] for c in sent] == [1]


def test_a_name_typed_as_a_header_is_masked(model):
    people = ["Orson Plum", "Tilda Wren", "Ana Rusu", "vineri"]
    map_unknown_columns(["Zelda Quimby", "Full Name", "Who is coming", "Free Moments"], [people], ["name"], {})
    body = model["requests"][0][2]
    assert "Quimby" not in body and "Full Name" in body and "Who is coming" in body and "Free Moments" in body


def test_a_slow_answer_is_given_up(model, monkeypatch):
    monkeypatch.setattr("app.ingest.llm_mapper.TIMEOUT", 0.2)
    model["delay"] = 0.1
    assert ask() == {}
