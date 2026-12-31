"""Who offers what, exactly as a paper writes it. Shown to the reader, never used for matching."""
import re
from unicodedata import normalize

EMPLOYER = re.compile(
    r"\b(?:employer|company|sponsor)(?:'s)?(?: name)? *[:：] *(.+)|\bname of (?:the )?(?:employer|company) *[:：]? *(.+)"
    r"|(?:কোম্পানির নাম|কোম্পানি|নিয়োগকর্তার নাম|নিয়োগকর্তা) *[:ঃ] *(.+)", re.I)
JOB = re.compile(
    r"\b(?:job title|position|designation|profession|occupation|job category)(?: of \w+)? *[:：] *(.+)"
    r"|^(.{3,50}?)\W+\d{1,4} vacanc"
    r"|(?:পদের নাম|পদবি|পদ|কাজের নাম|কাজ) *[:ঃ] *(.+)", re.I)
COMPANY = re.compile(
    r"\b[A-Z][A-Za-z&.()' -]{2,70}?(?:\bSDN\.? ?BHD\b|\bPTE\.? LTD\b|\bCO\.? LTD\b|\bW\.?L\.?L\b|\bL\.?L\.?C\b|\bLIMITED\b|\bLTD\b)\.?", re.I)
AGENCY = re.compile(r"\brl\b|overseas|recruit|manpower|travels?\b|boesl|আরএল|রিক্রুট|বোয়েসেল", re.I)
STATE = re.compile(r"\bboesl\b|বোয়েসেল", re.I)


LETTER = re.compile(r"গণপ্রজাতন্ত্রী|মন্ত্রণালয়|probashi\.gov\.bd|bmet\.gov\.bd|ministry of expatriates|bureau of manpower", re.I)
# A permission letter is about one job, even when its table could not be read.
PERMIT = re.compile(r"নিয়োগ ?ানুমতি|নিয়োগ অনুমতি|নিয়োগের অনুমতি|recruitment permission", re.I)


def subject(text):
    """The title of a government letter that is not a job permission."""
    text = normalize("NFC", text)
    found = re.search(r"^\W*(?:বিষয়|subject) *[:ঃ] *(.{12,300}(?:\n.+)?)", text, re.I | re.M)
    if found and re.search(normalize("NFC", LETTER.pattern), text, re.I) and not re.search(normalize("NFC", PERMIT.pattern), text, re.I):
        return " ".join(found[1].split())


# Messages often put several labelled facts in one line.
NEXT = re.compile(r"[.,।]\s+(?=[A-Za-z\u0980-\u09ff]+(?: [\w\u0980-\u09ff]+){0,2} *[:：])")


def tidy(value):
    """A blank form or scan noise is not a name."""
    value = NEXT.split(value)[0]
    value = re.split(r"[|;।\t]| {3,}|_{2,}|\.{3,}", value)[0].strip(" .,:-*'\"")
    letters = sum(c.isalpha() or "\u0980" <= c <= "\u09ff" for c in value)
    if re.search(r"\b(?:may|shall|will|must)\b", value, re.I):  # A sentence of a contract.
        return None
    if 3 <= letters and letters >= 0.6 * len(value.replace(" ", "")) and len(value) <= 80:
        return value


def labelled(pattern, lines):
    for line in lines:
        match = pattern.search(line)
        value = match and next(x for x in match.groups() if x)
        # A job title is short, so its sentence ends at the first full stop.
        if value and (value := tidy(re.split(r"\.\s", value)[0] if pattern is JOB else value)):
            yield value


def table_jobs(lines):
    """Rows under a job-title heading. Notices give the English title in brackets."""
    for at, line in enumerate(lines):
        if re.search(r"পদের নাম|job title|name of (?:the )?post", line, re.I):
            for row in lines[at + 1:at + 9]:
                if re.search(r"যোগ্যতা|qualification", row, re.I):
                    return
                if match := re.search(r"\(([A-Z][A-Za-z /&-]{3,50})\)", row):
                    yield match[1]


def stated(text):
    lines = [line[:300] for line in normalize("NFC", text).splitlines()]
    names = list(labelled(EMPLOYER, lines)) or [
        # A message can hold the country and the company in one line, as in "Malaysia. Red Mill Sdn. Bhd."
        re.split(r"(?<=[a-z]{3})(?<!sdn)(?<!pte)\.\s+(?=[A-Z])", m[0], flags=re.I)[-1].strip() for line in lines for m in COMPANY.finditer(line) if not AGENCY.search(m[0])]
    unique = {re.sub(r"\W+", "", name).casefold(): name for name in reversed(names)}
    jobs = list(dict.fromkeys([*labelled(JOB, lines), *table_jobs(lines)]))
    # Two employers leave it open which one is meant.
    return dict(employer=next(iter(unique.values())) if len(unique) == 1 else None, jobs=jobs[:5],
                boesl=bool(STATE.search(normalize("NFC", text))))
