from django.db import migrations, models


def preserve_existing_quotes(apps, schema_editor):
    apps.get_model("store", "Order").objects.update(shipping_confirmed=True)


class Migration(migrations.Migration):
    dependencies = [("store", "0002_inventory_categories")]
    operations = [
        migrations.AddField(model_name="order", name="shipping_confirmed", field=models.BooleanField(default=False)),
        migrations.RunPython(preserve_existing_quotes, migrations.RunPython.noop),
    ]
