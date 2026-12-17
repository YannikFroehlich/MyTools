from urllib.parse import urlencode

from django.conf import settings
from django.contrib import messages
from django.contrib.auth import BACKEND_SESSION_KEY, logout as auth_logout
from django.http import HttpResponse, JsonResponse
from django.shortcuts import redirect, render
from django.urls import Resolver404, resolve, reverse
from django.utils.translation import gettext as _

from .access_control import access_key_for_url_name, user_can_access_key
from .presence_utils import touch_user_presence
from .rate_limits import check_rate_limit, rule_for_request
from .two_factor import (
    begin_pending_two_factor_login,
    is_two_factor_verified,
)


class RateLimitMiddleware:
    """Apply small cache-backed limits to high-risk write/API endpoints."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        return self.get_response(request)

    def process_view(self, request, view_func, view_args, view_kwargs):
        match = getattr(request, "resolver_match", None)
        url_name = getattr(match, "url_name", None)
        rule = rule_for_request(url_name, request.method)
        if not rule:
            return None

        result = check_rate_limit(request, rule)
        if result.allowed:
            return None

        if url_name == "two_factor_verify":
            request.session.flush()
            response = HttpResponse(_("Zu viele Versuche. Bitte melde dich erneut an."), status=429)
            response["Retry-After"] = str(result.retry_after)
            response["X-Content-Type-Options"] = "nosniff"
            return response

        return self._rate_limited_response(request, result.retry_after)

    def _rate_limited_response(self, request, retry_after):
        message = _("Zu viele Anfragen. Bitte warte kurz und versuche es erneut.")
        wants_json = (
            request.path.startswith("/api/")
            or request.headers.get("x-requested-with") == "XMLHttpRequest"
            or "application/json" in request.headers.get("accept", "")
        )
        if wants_json:
            response = JsonResponse({"ok": False, "error": message, "retry_after": retry_after}, status=429)
        else:
            messages.error(request, message)
            response = redirect(request.META.get("HTTP_REFERER") or request.path or reverse(settings.LOGIN_URL))

        response["Retry-After"] = str(retry_after)
        return response


class TwoFactorEnforcementMiddleware:
    """Prevent any authenticated 2FA user from bypassing the pending flow."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        pending_response = self._enforce(request)
        if pending_response:
            return pending_response

        response = self.get_response(request)
        pending_response = self._enforce(request, response=response)
        return pending_response or response

    def _enforce(self, request, response=None):
        user = getattr(request, "user", None)
        if not getattr(user, "is_authenticated", False):
            return None
        if request.path.startswith("/accounts/logout/"):
            return None

        from .models import UserTwoFactorSettings

        if not UserTwoFactorSettings.enabled_for_user(user):
            return None
        if is_two_factor_verified(request, user):
            return None

        backend = request.session.get(BACKEND_SESSION_KEY) or getattr(user, "backend", None)
        next_url = None
        if response is not None and 300 <= response.status_code < 400:
            next_url = response.get("Location")
        next_url = next_url or request.get_full_path()

        auth_logout(request)
        begin_pending_two_factor_login(request, user, backend=backend, next_url=next_url)
        return redirect("two_factor_verify")


class LoginRequiredMiddleware:
    """Require a logged-in user for the app while keeping auth/static/i18n endpoints open."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.user.is_authenticated or self._is_exempt(request.path):
            if request.user.is_authenticated and not self._is_suspension_exempt(request.path):
                from .models import UserSuspension

                suspension = UserSuspension.active_for_user(request.user)
                if suspension and not request.user.is_staff:
                    return render(
                        request,
                        "app/account_suspended.html",
                        {"suspension": suspension},
                        status=403,
                    )
            response = self.get_response(request)
            if request.user.is_authenticated:
                touch_user_presence(request.user)
            return response

        login_url = reverse(settings.LOGIN_URL)
        return redirect(f"{login_url}?{urlencode({'next': request.get_full_path()})}")

    def process_view(self, request, view_func, view_args, view_kwargs):
        if not request.user.is_authenticated or request.path.startswith("/admin/"):
            return None

        try:
            match = request.resolver_match or resolve(request.path_info)
        except Resolver404:
            return None

        access_key = access_key_for_url_name(match.url_name)
        if not access_key or user_can_access_key(request.user, access_key):
            return None

        return self._tool_access_forbidden(request)

    def _is_exempt(self, path):
        file_share_download_pattern = reverse("file_share_download", args=["__token__"])
        file_share_download_prefix, file_share_download_suffix = file_share_download_pattern.split("__token__")
        public_media_prefixes = tuple(
            f"{settings.MEDIA_URL}{prefix}"
            for prefix in ("public/", "profile_pictures/", "profile_banners/", "shortcut_icons/", "avatar_characters/")
        )
        exempt_prefixes = (
            "/accounts/",
            reverse("signup"),
            reverse("oidc_backchannel_logout"),
            reverse("privacy"),
            "/i18n/",
            "/admin/",
            "/media-thumb/",
            "/manifest.webmanifest",
            "/service-worker.js",
            "/offline/",
            settings.STATIC_URL,
            *public_media_prefixes,
        )
        return (
            any(path.startswith(prefix) for prefix in exempt_prefixes if prefix)
            or (path.startswith(file_share_download_prefix) and path.endswith(file_share_download_suffix))
        )

    def _is_suspension_exempt(self, path):
        return path.startswith("/accounts/logout/") or path.startswith("/admin/")

    def _tool_access_forbidden(self, request):
        message = "Dieses Tool oder Spiel ist aktuell nicht für deinen Account freigegeben."
        wants_json = (
            request.path.startswith("/api/")
            or request.headers.get("x-requested-with") == "XMLHttpRequest"
            or "application/json" in request.headers.get("accept", "")
        )
        if wants_json:
            return JsonResponse({"status": "error", "message": message}, status=403)

        messages.error(request, message)
        return redirect("favorites")


class PermissionsPolicyMiddleware:
    """Allow browser APIs the app intentionally uses."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        response["Permissions-Policy"] = "geolocation=(self), microphone=(), camera=()"
        return response


class ContentSecurityPolicyMiddleware:
    """Send the configured CSP header, defaulting to report-only rollout."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        policy = getattr(settings, "CSP_POLICY", "")
        if not policy:
            return response

        header_name = (
            "Content-Security-Policy-Report-Only"
            if getattr(settings, "CSP_REPORT_ONLY", True)
            else "Content-Security-Policy"
        )
        if header_name not in response:
            response[header_name] = policy
        return response
