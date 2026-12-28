from django.db import migrations


def update_landing(apps, schema_editor):
    Setting = apps.get_model("store", "StoreSetting")
    setting = Setting.objects.filter(key="landing").first()
    if not setting:
        return
    content = setting.value
    hero = content.get("hero", {})
    replacements = {
        "eyebrow": {
            "fr": ("LE NOUVEAU QUOTIDIEN", "MT_LUXE — ACCESSORIES & BAGS"),
            "ar": ("يوم جديد، أسلوب جديد", "MT_LUXE — حقائب وإكسسوارات"),
        },
        "description": {
            "fr": (
                "Des pièces intemporelles. Des matières qu’on aime.\nUn style qui vous ressemble, sans en faire trop.",
                "Sacs et accessoires choisis avec soin.\nLa touche d’élégance qui vous accompagne chaque jour.",
            ),
            "ar": (
                "قطع تتخطى المواسم، وخامات نحبّها.\nأسلوب يشبهك، بكل بساطة.",
                "حقائب وإكسسوارات مختارة بعناية.\nلمسة أناقة ترافقك في كل يوم.",
            ),
        },
        "note": {
            "fr": ("Bien pensé. Bien porté.", "Le détail qui vous distingue."),
            "ar": ("مصمم بعناية. يُرتدى بحب.", "تفاصيل تميّزك."),
        },
    }
    # Replace only untouched defaults; keep any merchant-written copy and photos.
    for field, languages in replacements.items():
        for language, (old, new) in languages.items():
            if hero.get(field, {}).get(language) == old:
                hero[field][language] = new
    if "editorial" in content:
        content["editorial"]["visible"] = False
    setting.value = content
    setting.save(update_fields=["value"])


class Migration(migrations.Migration):
    dependencies = [("store", "0003_manual_delivery_confirmation")]
    operations = [migrations.RunPython(update_landing, migrations.RunPython.noop)]
