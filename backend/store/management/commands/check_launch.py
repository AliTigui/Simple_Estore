"""Check concrete deployment inputs without altering merchant data."""
import json
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from store.models import Product, StoreSetting


class Command(BaseCommand):
    help = "Check production settings, merchant details and remaining sample catalog data."

    def handle(self, **options):
        problems = []
        if settings.DEBUG:
            problems.append("DEBUG is enabled; use compose.production.yaml.")
        if not settings.SESSION_COOKIE_SECURE or not settings.SECURE_SSL_REDIRECT:
            problems.append("HTTPS redirects and secure cookies must be enabled.")
        stored = StoreSetting.objects.filter(key="profile").first()
        profile = stored.value if stored else {}
        for field in ("legal_name", "address"):
            if not profile.get(field):
                problems.append(f"Add the store's {field} in Administration → Catégories & livraison.")
        if not (profile.get("email") or profile.get("phone")):
            problems.append("Add a working customer contact email or telephone.")
        for field in ("delivery", "returns"):
            if not all(profile.get(field, {}).get(lang) for lang in ("fr", "ar")):
                problems.append(f"Publish the store's actual {field} conditions in French and Arabic.")
        samples = json.loads((settings.BASE_DIR.parent / "shared" / "catalog.json").read_text())
        sample_images = {item["image"] for item in samples}
        if not Product.objects.exists():
            problems.append("Add your real product catalog before opening orders.")
        elif Product.objects.filter(image__in=sample_images).exists():
            problems.append("Sample catalog photos are still in use. Replace the sample products with real inventory through administration.")
        if Product.objects.filter(image__startswith="http:").exists():
            problems.append("Replace HTTP product image links with HTTPS or uploaded photos.")
        if problems:
            raise CommandError("Launch inputs still required:\n- " + "\n- ".join(problems))
        self.stdout.write(self.style.SUCCESS("Launch configuration and merchant inputs are present."))
