from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from app.models import SecurityEvent
from app.trash_utils import TRASH_RETENTION_DAYS, purge_expired_trash


SECURITY_EVENT_RETENTION_DAYS = 180  # steht so in app/templates/app/privacy.html


class Command(BaseCommand):
    help = (
        f"Löscht Papierkorb-Einträge, die älter als {TRASH_RETENTION_DAYS} Tage sind, "
        f"und Sicherheitsereignisse nach {SECURITY_EVENT_RETENTION_DAYS} Tagen."
    )

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", help="Nur die Anzahl anzeigen.")

    def handle(self, *args, **options):
        count = purge_expired_trash(dry_run=options["dry_run"])
        cutoff = timezone.now() - timedelta(days=SECURITY_EVENT_RETENTION_DAYS)
        events = SecurityEvent.objects.filter(created_at__lt=cutoff)
        count += events.count() if options["dry_run"] else events.delete()[0]
        if options["dry_run"]:
            self.stdout.write(f"{count} Einträge würden gelöscht.")
        else:
            self.stdout.write(self.style.SUCCESS(f"{count} abgelaufene Einträge gelöscht."))
