import re
import unicodedata
from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


def link_existing_customers(apps, schema_editor):
    Customer = apps.get_model("store", "Customer")
    Order = apps.get_model("store", "Order")
    database = schema_editor.connection.alias
    for order in Order.objects.using(database).order_by("created_at", "pk").iterator():
        phone = "".join(str(unicodedata.digit(c)) if c.isdecimal() else c for c in order.phone)
        phone = re.sub(r"[\s().-]", "", phone)
        for prefix in ("+213", "00213", "213"):
            if phone.startswith(prefix):
                national = phone[len(prefix):]
                phone = national if national.startswith("0") else "0" + national
                break
        customer, _ = Customer.objects.using(database).update_or_create(
            phone=phone, defaults={"first_name": order.first_name, "last_name": order.last_name},
        )
        Order.objects.using(database).filter(pk=order.pk).update(customer_id=customer.pk)


class Migration(migrations.Migration):
    dependencies = [
        ("store", "0007_color_stock_dimensions"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]
    operations = [
        migrations.CreateModel(name="Customer", fields=[
            ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
            ("phone", models.CharField(max_length=25, unique=True)),
            ("first_name", models.CharField(max_length=80)),
            ("last_name", models.CharField(max_length=80)),
            ("review_status", models.CharField(max_length=12, default="normal", choices=[("normal", "À évaluer"), ("good", "Bon historique"), ("watch", "À surveiller"), ("blocked", "Bloqué")])),
            ("notes", models.TextField(max_length=2000, blank=True)),
            ("created_at", models.DateTimeField(auto_now_add=True)),
            ("updated_at", models.DateTimeField(auto_now=True)),
        ]),
        migrations.CreateModel(name="CustomerActivity", fields=[
            ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
            ("previous_status", models.CharField(max_length=12)),
            ("review_status", models.CharField(max_length=12)),
            ("notes", models.TextField(blank=True)),
            ("created_at", models.DateTimeField(auto_now_add=True)),
            ("actor", models.ForeignKey(null=True, on_delete=django.db.models.deletion.SET_NULL, to=settings.AUTH_USER_MODEL)),
            ("customer", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="activities", to="store.customer")),
        ], options={"ordering": ["-created_at", "-pk"]}),
        migrations.AddField(model_name="order", name="customer", field=models.ForeignKey(null=True, blank=True, related_name="orders", on_delete=django.db.models.deletion.SET_NULL, to="store.customer")),
        migrations.AddField(model_name="order", name="incident_reason", field=models.CharField(max_length=24, blank=True, choices=[
            ("", "Aucun motif renseigné"), ("refused", "Colis refusé"), ("unreachable", "Client injoignable"),
            ("customer_cancelled", "Annulation demandée"), ("damaged", "Article endommagé"),
            ("wrong_item", "Article incorrect"), ("other", "Autre"),
        ])),
        migrations.AddField(model_name="order", name="staff_note", field=models.TextField(max_length=2000, blank=True)),
        migrations.RunPython(link_existing_customers, migrations.RunPython.noop),
    ]
