from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [("store", "0004_mt_luxe_brand")]
    operations = [migrations.CreateModel(
        name="CheckoutAttempt",
        fields=[
            ("key", models.UUIDField(primary_key=True, serialize=False)),
            ("payload", models.JSONField()),
            ("created_at", models.DateTimeField(auto_now_add=True)),
            ("order", models.OneToOneField(null=True, on_delete=django.db.models.deletion.CASCADE, to="store.order")),
        ],
    )]
