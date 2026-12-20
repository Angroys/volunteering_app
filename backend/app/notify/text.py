"""Notification texts in Russian and Romanian.

The database writes them in English. The inbox and phone pushes both go
through here, so there is one list. Names, events and anything a person typed
stay as they are; a text that isn't listed is shown unchanged.
"""
from __future__ import annotations

import re

TITLES: dict[str, tuple[str, str]] = {
    "Shift tomorrow: {}": ("Смена завтра: {}", "Tură mâine: {}"),
    "You were assigned: {}": ("Вас назначили: {}", "Ai fost alocat: {}"),
    "Can you help? {}": ("Можете помочь? {}", "Poți ajuta? {}"),
    "Cancelled: {}": ("Отменено: {}", "Anulat: {}"),
    "You run a shift: {}": ("Вы ведёте смену: {}", "Coordonezi o tură: {}"),
    "Not enough people: {}": ("Не хватает людей: {}", "Nu sunt destui oameni: {}"),
    "New access request: {}": ("Новый запрос доступа: {}", "Cerere nouă de acces: {}"),
    "New message from {}": ("Новое сообщение от {}", "Mesaj nou de la {}"),
    "{} wants to join": ("{} хочет присоединиться", "{} vrea să participe"),
    "You’re in: {}": ("Вас приняли: {}", "Ai fost acceptat: {}"),
    "Your request was declined: {}": ("Ваш запрос отклонён: {}", "Cererea ta a fost refuzată: {}"),
    "Friend request from {}": ("{} хочет добавить вас в друзья", "{} vrea să fiți prieteni"),
    "{} accepted your friend request": ("{} теперь у вас в друзьях", "{} ți-a acceptat cererea de prietenie"),
    "{} left the shift": ("{} больше не участвует в смене", "{} a renunțat la tură"),
    "{} wants to share a shift with you": ("{} предлагает разделить смену", "{} vrea să împartă o tură cu tine"),
    "Shift swap offer": ("Предложение обменяться сменами", "Propunere de schimb de ture"),
    "Two volunteers swapped shifts": ("Два волонтёра обменялись сменами", "Doi voluntari au făcut schimb de ture"),
    "Your swap was accepted": ("Ваш обмен принят", "Schimbul tău a fost acceptat"),
    "Your swap was declined": ("Ваш обмен отклонён", "Schimbul tău a fost refuzat"),
    "Two volunteers share a spot": ("Два волонтёра делят одно место", "Doi voluntari împart un loc"),
    "Your split was accepted": ("Смена разделена, партнёр согласен", "Partenerul a acceptat să împartă tura"),
    "Your split was declined": ("Партнёр отказался делить смену", "Partenerul a refuzat să împartă tura"),
    "Your split partner left, you have the whole shift again":
        ("Партнёр отказался, вся смена снова ваша", "Partenerul a renunțat, ai din nou toată tura"),
    "Handover in 15 minutes": ("Передача смены через 15 минут", "Predarea turei în 15 minute"),
}
BODIES: dict[str, tuple[str, str]] = {
    "You no longer have a shift there.": ("У вас там больше нет смены.", "Nu mai ai tură acolo."),
    "coordinator": ("Координатор", "Coordonator"),
    "organizer": ("Организатор", "Organizator"),
}
# Written by people, so never matched against the list.
OWN_WORDS = {"announcement", "help"}
AT = {"reminder", "assigned", "invite"}

_PATTERNS = [(re.compile("^" + re.escape(en).replace(r"\{\}", "(.+)") + "$", re.S), both) for en, both in TITLES.items()]


def translate(kind: str, title: str, body: str | None, lang: str) -> tuple[str, str | None]:
    if lang not in ("ru", "ro") or kind in OWN_WORDS:
        return title, body
    i = 0 if lang == "ru" else 1
    for pattern, both in _PATTERNS:
        if m := pattern.match(title):
            title = both[i].replace("{}", m[1] if m.groups() else "")
            break
    if body in BODIES:
        body = BODIES[body][i]
    elif body and kind in AT:
        body = ", ".join(body.rsplit(" at ", 1))  # "Logistics at Hall A"
    return title, body
