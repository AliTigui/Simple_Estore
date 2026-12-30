from django.db import migrations


def refresh_default_copy(apps, schema_editor):
    Setting = apps.get_model("store", "StoreSetting")
    setting = Setting.objects.filter(key="landing").first()
    if not setting:
        return
    hero = setting.value.get("hero", {})
    updates = {
        "title": [("L’essentiel,", "Sacs &"), ("أناقة بسيطة،", "حقائب")],
        "highlight": [("simplement.", "accessoires."), ("تعبّر عنك.", "وإكسسوارات.")],
        "note": [("Le détail qui vous distingue.", "Paiement à la livraison en Algérie."), ("تفاصيل تميّزك.", "الدفع عند الاستلام في الجزائر.")],
        "image_top": [("LA BEAUTÉ DU SIMPLE", ""), ("جمال البساطة", "")],
        "image_eyebrow": [("NOUVELLE COLLECTION", ""), ("المجموعة الجديدة", "")],
        "image_title": [("Libre d’être vous.", ""), ("كن على طبيعتك.", "")],
    }
    for field, changes in updates.items():
        for language, (old, new) in zip(("fr", "ar"), changes):
            if hero.get(field, {}).get(language) == old:
                hero[field][language] = new
    setting.save(update_fields=["value"])


class Migration(migrations.Migration):
    dependencies = [("store", "0005_checkout_attempt")]
    operations = [migrations.RunPython(refresh_default_copy, migrations.RunPython.noop)]
