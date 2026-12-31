from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("store", "0008_customer_history")]
    operations = [
        migrations.AddField(
            model_name="product", name="stock_by_size",
            field=models.BooleanField(default=False),
        ),
    ]
