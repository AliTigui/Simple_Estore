import re
import unicodedata
from rest_framework.exceptions import ValidationError


def normalize_phone(value):
    value = "".join(str(unicodedata.digit(c)) if c.isdecimal() else c for c in value)
    digits = re.sub(r"[\s().-]", "", value)
    if not re.fullmatch(r"\+?\d{9,15}", digits):
        raise ValidationError("Saisissez un numéro de téléphone valide (9 à 15 chiffres).")
    # Accept country-code formats with or without the optional local trunk zero.
    for prefix in ("+213", "00213", "213"):
        if digits.startswith(prefix):
            national = digits[len(prefix):]
            return national if national.startswith("0") else "0" + national
    return digits
