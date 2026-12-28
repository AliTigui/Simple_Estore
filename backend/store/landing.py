import json
from copy import deepcopy
from django.conf import settings
from .models import StoreSetting

DEFAULT_LANDING = json.loads((settings.BASE_DIR.parent / "shared" / "landing.json").read_text())


def landing_content():
    content = deepcopy(DEFAULT_LANDING)
    stored = StoreSetting.objects.filter(key="landing").first()
    if stored:
        for section in content:
            content[section].update(stored.value.get(section, {}))
    return content
