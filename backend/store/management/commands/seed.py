import json
import os
from pathlib import Path
from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand
from django.db import connection, transaction
from django.core.management.color import no_style
from store.models import Product, StoreSetting

class Command(BaseCommand):
    help = "Initialize the catalog and optionally an admin from ADMIN_USERNAME/ADMIN_PASSWORD."

    @transaction.atomic
    def handle(self, *args, **options):
        catalog = Path(settings.BASE_DIR).parent / "shared" / "catalog.json"
        # Never restore deleted products or overwrite inventory on subsequent starts.
        _, created = StoreSetting.objects.get_or_create(key="catalog_seeded", defaults={"value": True})
        if created and not Product.objects.exists():
            for item in json.loads(catalog.read_text()):
                Product.objects.get_or_create(pk=item["id"], defaults={("category_id" if k == "category" else k): v for k, v in item.items() if k != "id"})
            for sql in connection.ops.sequence_reset_sql(no_style(), [Product]):
                with connection.cursor() as cursor:
                    cursor.execute(sql)
            self.stdout.write(self.style.SUCCESS("Catalog initialized."))
        username = os.environ.get("ADMIN_USERNAME")
        password = os.environ.get("ADMIN_PASSWORD")
        if username and password and not get_user_model().objects.filter(username=username).exists():
            get_user_model().objects.create_superuser(username=username, password=password, email=os.environ.get("ADMIN_EMAIL", "admin@epure.local"))
            self.stdout.write(self.style.SUCCESS("Administrator created."))
