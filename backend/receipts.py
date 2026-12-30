"""Suggest labeled receipt fields. No transaction is recorded by this parser."""

from datetime import datetime
from decimal import Decimal
import re
from unicodedata import normalize

LABEL = re.compile(
    r"^(?P<label>amount paid|amount|total paid|paid|পরিশোধিত টাকা|টাকার পরিমাণ|মোট টাকা|"
    r"date|তারিখ|purpose|description|খাত|বিবরণ|recipient|received by|প্রাপক)\s*[:：]\s*(.+)$", re.I)
MONEY = re.compile(
    r"(?:(BDT|Tk\.?|৳)\s*)?(\d{1,11}|\d{1,3}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+)"
    r"(?:\.(\d\d?))?\s*(BDT|টাকা|৳)?", re.I)


def receipt(pages):
    fields = {}
    invalid = set()
    for page, text in enumerate(pages, 1):
        for line in text.splitlines():
            match = LABEL.fullmatch(normalize("NFC", line.strip()))
            if not match:
                continue
            label = match["label"].casefold()
            raw = match[2].strip()
            value = None
            if label in {"date", "তারিখ"}:
                key = "date"
                for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y"):
                    try:
                        value = datetime.strptime(raw.translate(str.maketrans(
                            "০১২৩৪৫৬৭৮৯", "0123456789")), fmt).date().isoformat()
                        break
                    except ValueError:
                        continue
            elif label in {"recipient", "received by", "প্রাপক", "purpose", "description", "খাত", "বিবরণ"}:
                key = "recipient" if label in {"recipient", "received by", "প্রাপক"} else "purpose"
                value = raw if 0 < len(raw) <= 90 else None
            else:
                key = "amount"
                money = MONEY.fullmatch(raw)
                if money and (money[1] or money[4] or "টাকা" in label):
                    amount = Decimal(money[2].replace(",", "") + "." + (money[3] or "0"))
                    if 0 < amount <= 10**10:
                        value = str(amount)
            if not value or key in fields or key in invalid:
                fields.pop(key, None)
                invalid.add(key)
            else:
                fields[key] = dict(value=value, page=page, quote=line.strip())
    return dict(fields=fields, invalid=sorted(invalid))
