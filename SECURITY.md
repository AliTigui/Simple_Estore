# Dependency maintenance

## Release audit — 30 December 2026

The web and Expo dependency audits reported zero known vulnerabilities after the release updates. This is a point-in-time package audit, not a guarantee that the applications have no vulnerabilities.

The Python requirements audit reports one unresolved advisory for **Pillow 13.0.0**:

- **CVE-2026-137940 / GHSA-rr9w-vmjp-9cg9**: integer division/modulo overflow in `PIL.ImageMath` on mode-I images.
- No fixed version was published at the time of the audit.
- The application does not import or use `ImageMath`. Its upload endpoint permits only JPEG, PNG and WebP decoding; TIFF uploads are rejected. Uploads are staff-only, limited to 5 MB / 25 megapixels, and re-encoded without metadata.
- These restrictions avoid the documented application path for the advisory; they do not patch Pillow. Monitor the upstream advisory and upgrade when a fixed version is available.

## Expo SDK 54 compatibility

`mobile/package.json` pins patched transitive versions of `postcss`, modern `minimatch`/`glob`, `tar`, and `image-size`. Older glob callers retain their compatible dependency branches. Check the complete dependency tree and audit output when updating Expo.

`image-size` 2 accepts image bytes instead of the filename accepted by version 1. `mobile/patches/metro+0.83.3.patch` makes Metro read those bytes for image assets. `npm ci --prefix mobile` applies the patch automatically through `patch-package`; a clean install and Android bundle export were verified. Review/remove the override and patch together when upgrading Metro.

## Recheck

```bash
npm audit
npm audit --prefix mobile
.venv/bin/pip-audit -r backend/requirements.txt
npm run build
npm run typecheck --prefix mobile
cd mobile
npx expo export --platform android
```

Install `pip-audit` in a development environment; it is not a runtime dependency. Do not suppress the outstanding Python advisory or describe that audit as clean.
