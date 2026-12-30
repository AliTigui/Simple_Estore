"""Create a private production environment file with unique deployment credentials."""
import argparse
import os
import re
import secrets
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("--domain", required=True, help="Store hostname, without https://")
parser.add_argument("--email", required=True, help="Administrator and certificate contact")
args = parser.parse_args()
if not re.fullmatch(r"[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?\.[a-zA-Z]{2,}", args.domain):
    parser.error("Supply a valid public hostname.")
if not re.fullmatch(r"[^\s@=]+@[^\s@=]+\.[^\s@=]+", args.email):
    parser.error("Supply a valid email address.")
path = Path(__file__).resolve().parent.parent / ".env.production"
content = {
    "DOMAIN": args.domain.lower(), "ACME_EMAIL": args.email,
    "SECRET_KEY": secrets.token_urlsafe(64),
    "POSTGRES_DB": "mt_luxe", "POSTGRES_USER": "mt_luxe",
    "POSTGRES_PASSWORD": secrets.token_urlsafe(32),
    "ADMIN_USERNAME": "manager", "ADMIN_PASSWORD": secrets.token_urlsafe(24),
    "ADMIN_EMAIL": args.email,
}
try:
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w") as file:
        file.write("\n".join(f"{key}={value}" for key, value in content.items()) + "\n")
except FileExistsError:
    parser.error(".env.production already exists; it has not been overwritten.")
print("Created .env.production (owner access only). Store the administrator password in your password manager.")
