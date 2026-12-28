from django.db import migrations, models
import django.db.models.deletion


def migrate_inventory(apps, schema_editor):
    Category = apps.get_model("store", "Category")
    Product = apps.get_model("store", "Product")
    OrderItem = apps.get_model("store", "OrderItem")
    Setting = apps.get_model("store", "StoreSetting")
    for slug, fr, ar in [
        ("tshirts", "T-shirts", "تيشيرتات"), ("chemises", "Chemises", "قمصان"),
        ("pantalons", "Pantalons", "بناطيل"), ("mailles", "Mailles", "كنزات"),
    ]:
        Category.objects.get_or_create(id=slug, defaults={"fr": fr, "ar": ar})
    for product in Product.objects.all():
        Category.objects.get_or_create(id=product.category, defaults={"fr": product.category, "ar": product.category})
        reserved = OrderItem.objects.filter(product_id=product.pk, order__status__in=["pending", "preparing", "shipped"]).aggregate(n=models.Sum("quantity"))["n"] or 0
        # Old checkout already deducted these units; restore physical stock once.
        product.stock += reserved
        product.reserved = reserved
        product.save(update_fields=["stock", "reserved"])
    Setting.objects.get_or_create(key="delivery", defaults={"value": {"shipping_fee": "35.00"}})


def restore_checkout_deductions(apps, schema_editor):
    Product = apps.get_model("store", "Product")
    for product in Product.objects.all():
        product.stock -= product.reserved
        product.reserved = 0
        product.save(update_fields=["stock", "reserved"])


class Migration(migrations.Migration):
    dependencies = [("store", "0001_initial")]
    operations = [
        migrations.CreateModel(name="Category", fields=[
            ("id", models.SlugField(max_length=60, primary_key=True, serialize=False)),
            ("fr", models.CharField(max_length=100)), ("ar", models.CharField(max_length=100)),
        ], options={"ordering": ["fr"]}),
        migrations.AddField(model_name="product", name="reserved", field=models.PositiveIntegerField(default=0, editable=False)),
        migrations.RunPython(migrate_inventory, restore_checkout_deductions),
        migrations.AlterField(model_name="product", name="category", field=models.ForeignKey(db_column="category", on_delete=django.db.models.deletion.PROTECT, related_name="products", to="store.category")),
        migrations.AlterField(model_name="product", name="image", field=models.CharField(max_length=1000)),
        migrations.AlterField(model_name="orderitem", name="image", field=models.CharField(max_length=1000)),
        migrations.AlterField(model_name="order", name="status", field=models.CharField(choices=[("pending", "Confirmée"), ("preparing", "En préparation"), ("shipped", "Expédiée"), ("delivered", "Livrée"), ("cancelled", "Annulée"), ("returned", "Retournée")], default="pending", max_length=20)),
        migrations.AddConstraint(model_name="product", constraint=models.CheckConstraint(condition=models.Q(stock__gte=models.F("reserved")), name="stock_covers_reservations")),
    ]
