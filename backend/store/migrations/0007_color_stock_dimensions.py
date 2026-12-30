from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("store", "0006_landing_copy")]
    operations = [
        migrations.AddField(
            model_name="product", name="stock_by_color",
            field=models.BooleanField(default=False),
        ),
        migrations.AddField(
            model_name="product", name="size_type",
            field=models.CharField(max_length=12, default="standard", choices=[
                ("standard", "Tailles standard"), ("dimensions", "Dimensions / texte"),
            ]),
        ),
        migrations.AlterField(
            model_name="orderitem", name="size", field=models.CharField(max_length=80),
        ),
    ]
