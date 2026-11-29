import base64
import json
import time

from allauth.socialaccount.models import SocialAccount, SocialLogin
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from django.contrib.auth import get_user_model
from django.contrib.sessions.backends.db import SessionStore
from django.contrib.sessions.models import Session
from django.contrib.messages.storage.fallback import FallbackStorage
from django.contrib.sessions.middleware import SessionMiddleware
from django.test import RequestFactory, TestCase, override_settings
from django.urls import reverse

from . import oidc_backchannel
from .adapters import OIDC_SID_SESSION_KEY, MyToolsSocialAccountAdapter
from .test_keycloak_login import ISSUER, KEYCLOAK_SETTINGS

KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
OTHER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


def _enc(data):
    return base64.urlsafe_b64encode(json.dumps(data).encode()).rstrip(b"=").decode()


def logout_token(key=KEY, **overrides):
    claims = {
        "iss": ISSUER,
        "aud": "mytools",
        "iat": time.time(),
        "sid": "kc-session-1",
        "sub": "kc-user-1",
        "events": {oidc_backchannel.BACKCHANNEL_EVENT: {}},
        **overrides,
    }
    claims = {k: v for k, v in claims.items() if v is not None}
    head, body = _enc({"alg": "RS256", "kid": "k1", "typ": "JWT"}), _enc(claims)
    signature = key.sign(f"{head}.{body}".encode(), padding.PKCS1v15(), hashes.SHA256())
    return f"{head}.{body}.{base64.urlsafe_b64encode(signature).rstrip(b'=').decode()}"


@override_settings(**KEYCLOAK_SETTINGS)
class OIDCBackchannelLogoutTests(TestCase):
    url = reverse("oidc_backchannel_logout")

    def setUp(self):
        oidc_backchannel._jwks_cache[ISSUER] = (time.time(), {"k1": KEY.public_key()})
        self.addCleanup(oidc_backchannel._jwks_cache.clear)
        User = get_user_model()
        self.ada = User.objects.create_user("ada", "ada@example.com", "pw")
        self.bob = User.objects.create_user("bob", "bob@example.com", "pw")
        SocialAccount.objects.create(user=self.ada, provider="keycloak", uid="kc-user-1")

    def session(self, user, sid=None):
        store = SessionStore()
        store["_auth_user_id"] = str(user.pk)
        if sid:
            store[OIDC_SID_SESSION_KEY] = sid
        store.create()
        return store.session_key

    def alive(self, key):
        return Session.objects.filter(session_key=key).exists()

    def post(self, token):
        return self.client.post(self.url, {"logout_token": token})

    def test_valid_token_ends_matching_session_only(self):
        doomed = self.session(self.ada, sid="kc-session-1")
        other_device = self.session(self.ada, sid="kc-session-2")
        password_login = self.session(self.ada)
        response = self.post(logout_token())
        self.assertEqual(response.status_code, 200)
        self.assertIn("no-store", response["Cache-Control"])
        self.assertFalse(self.alive(doomed))
        self.assertTrue(self.alive(other_device) and self.alive(password_login))

    def test_sub_only_token_ends_all_sessions_of_that_user(self):
        ada_sessions = [self.session(self.ada, sid="kc-session-1"), self.session(self.ada)]
        bob_session = self.session(self.bob)
        self.assertEqual(self.post(logout_token(sid=None)).status_code, 200)
        self.assertFalse(any(self.alive(key) for key in ada_sessions))
        self.assertTrue(self.alive(bob_session))

    def test_unknown_sid_is_ok(self):
        key = self.session(self.ada, sid="kc-session-2")
        self.assertEqual(self.post(logout_token()).status_code, 200)
        self.assertTrue(self.alive(key))

    def test_invalid_tokens_are_rejected(self):
        key = self.session(self.ada, sid="kc-session-1")
        for token in (logout_token(key=OTHER_KEY), logout_token(aud="other"), "not.a.jwt", ""):
            self.assertEqual(self.post(token).status_code, 400)
        self.assertEqual(self.client.post(self.url).status_code, 400)
        self.assertTrue(self.alive(key))

    def test_only_post_is_allowed(self):
        self.assertEqual(self.client.get(self.url).status_code, 405)

    @override_settings(KEYCLOAK_LOGIN_ENABLED=False)
    def test_not_found_without_keycloak(self):
        self.assertEqual(self.post(logout_token()).status_code, 404)

    def test_keycloak_sign_in_stores_sid(self):
        request = RequestFactory().get("/accounts/oidc/keycloak/login/callback/")
        SessionMiddleware(lambda r: None).process_request(request)
        request._messages = FallbackStorage(request)
        account = SocialAccount(
            provider="keycloak",
            uid="kc-user-1",
            extra_data={"userinfo": {}, "id_token": {"sid": "kc-session-1"}},
        )
        MyToolsSocialAccountAdapter().pre_social_login(request, SocialLogin(user=self.ada, account=account))
        self.assertEqual(request.session[OIDC_SID_SESSION_KEY], "kc-session-1")
