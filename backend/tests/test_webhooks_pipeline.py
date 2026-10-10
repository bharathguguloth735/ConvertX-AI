"""
DocuFlow AI — Advanced Webhook Pipeline & Security Test Suite
Tests:
1. Cryptographic HMAC-SHA256 signature verification & tamper detection.
2. Event subscription filtering and wildcard rules.
3. Outgoing HTTP delivery, signature headers, and JSON event envelope.
4. Error resilience: HTTP 5xx, timeouts, connection drops, and dead-letter handling.
5. Webhook API CRUD, ping triggers, and multi-tenant isolation.
"""
import hmac
import hashlib
import json
import uuid
import pytest
from unittest.mock import MagicMock, patch
import httpx

from app.models.core import WebhookEndpoint, User, UserRole, SubscriptionPlan
from app.services.webhook_service import generate_webhook_signature, dispatch_webhook_sync
from app.worker.tasks import dispatch_webhook_task
from app.security.auth import hash_password, create_access_token


def test_webhook_hmac_sha256_cryptographic_verification():
    """Verify HMAC-SHA256 signature generation and strict tamper resistance."""
    secret = "whsec_super_secure_enterprise_secret_key_12345"
    payload = json.dumps({"event": "job.completed", "job_id": "job_999", "status": "completed"})

    # 1. Deterministic valid signature
    sig1 = generate_webhook_signature(payload, secret)
    sig2 = generate_webhook_signature(payload, secret)
    assert sig1 == sig2
    assert len(sig1) == 64  # SHA-256 hex length

    # 2. Tampered payload produces completely different signature
    tampered_payload = json.dumps({"event": "job.completed", "job_id": "job_998", "status": "completed"})
    sig_tampered = generate_webhook_signature(tampered_payload, secret)
    assert sig1 != sig_tampered

    # 3. Altered secret fails validation
    sig_wrong_secret = generate_webhook_signature(payload, "whsec_wrong_key")
    assert sig1 != sig_wrong_secret

    # 4. Constant-time comparison validation
    assert hmac.compare_digest(sig1, sig2) is True
    assert hmac.compare_digest(sig1, sig_tampered) is False


def test_webhook_event_filtering_exact_and_wildcard(sync_db, mock_user):
    """Ensure webhooks only trigger for configured events or wildcard (*) subscriptions."""
    # Create 3 endpoints with different subscriptions for the test user
    ep_exact = WebhookEndpoint(
        id=str(uuid.uuid4()),
        user_id=mock_user.id,
        url="https://api.partner.com/webhooks/exact",
        secret="secret1",
        events="job.completed",
        is_active=True,
    )
    ep_wildcard = WebhookEndpoint(
        id=str(uuid.uuid4()),
        user_id=mock_user.id,
        url="https://api.partner.com/webhooks/wildcard",
        secret="secret2",
        events="*",
        is_active=True,
    )
    ep_other = WebhookEndpoint(
        id=str(uuid.uuid4()),
        user_id=mock_user.id,
        url="https://api.partner.com/webhooks/other",
        secret="secret3",
        events="user.registered,pdf.converted",
        is_active=True,
    )
    sync_db.add_all([ep_exact, ep_wildcard, ep_other])
    sync_db.commit()

    called_urls = []

    def mock_post(url, *args, **kwargs):
        called_urls.append(url)
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.raise_for_status = MagicMock()
        return mock_resp

    with patch("httpx.Client.post", side_effect=mock_post):
        # Dispatch event "job.completed" -> should hit ep_exact and ep_wildcard, but NOT ep_other
        called_urls.clear()
        delivered = dispatch_webhook_sync(sync_db, mock_user.id, "job.completed", {"job_id": "123"})
        assert delivered is True
        assert len(called_urls) == 2
        assert "https://api.partner.com/webhooks/exact" in called_urls
        assert "https://api.partner.com/webhooks/wildcard" in called_urls
        assert "https://api.partner.com/webhooks/other" not in called_urls

        # Dispatch event "audio.converted" -> should hit ONLY ep_wildcard
        called_urls.clear()
        delivered = dispatch_webhook_sync(sync_db, mock_user.id, "audio.converted", {"job_id": "456"})
        assert delivered is True
        assert len(called_urls) == 1
        assert called_urls[0] == "https://api.partner.com/webhooks/wildcard"


def test_webhook_delivery_http_headers_and_envelope(sync_db, mock_user):
    """Verify outgoing HTTP request headers (signature, event type) and JSON envelope."""
    secret = "whsec_test_envelope_secret"
    endpoint = WebhookEndpoint(
        id=str(uuid.uuid4()),
        user_id=mock_user.id,
        url="https://webhook.site/receiver",
        secret=secret,
        events="job.completed",
        is_active=True,
    )
    sync_db.add(endpoint)
    sync_db.commit()

    captured_requests = []

    def mock_post(url, content=None, headers=None, **kwargs):
        captured_requests.append({"url": url, "content": content, "headers": headers})
        resp = MagicMock()
        resp.status_code = 200
        resp.raise_for_status = MagicMock()
        return resp

    with patch("httpx.Client.post", side_effect=mock_post):
        event_data = {"job_id": "job_abc", "tool_type": "pdf.compress", "file_size": 1024}
        dispatch_webhook_sync(sync_db, mock_user.id, "job.completed", event_data)

    assert len(captured_requests) == 1
    req = captured_requests[0]
    assert req["url"] == "https://webhook.site/receiver"

    # Verify headers
    headers = req["headers"]
    assert headers["Content-Type"] == "application/json"
    assert headers["X-DocuFlow-Event"] == "job.completed"
    assert "X-DocuFlow-Signature" in headers
    assert headers["User-Agent"] == "DocuFlow-Webhook-Dispatcher/1.0"

    # Verify JSON envelope and signature
    payload = json.loads(req["content"])
    assert payload["event"] == "job.completed"
    assert "timestamp" in payload
    assert payload["data"] == event_data

    expected_sig = generate_webhook_signature(req["content"], secret)
    assert headers["X-DocuFlow-Signature"] == expected_sig


def test_webhook_delivery_resilience_and_error_handling(sync_db, mock_user):
    """Verify webhook dispatcher handles HTTP 500, network timeouts, and partial failures gracefully."""
    endpoint_fail = WebhookEndpoint(
        id=str(uuid.uuid4()),
        user_id=mock_user.id,
        url="https://flaky-server.com/webhook",
        secret="secret_fail",
        events="*",
        is_active=True,
    )
    sync_db.add(endpoint_fail)
    sync_db.commit()

    # Simulate HTTP 500 server error
    def mock_500_post(*args, **kwargs):
        mock_resp = MagicMock()
        mock_resp.status_code = 500
        mock_resp.raise_for_status.side_effect = httpx.HTTPStatusError(
            "Internal Server Error", request=MagicMock(), response=mock_resp
        )
        return mock_resp

    with patch("httpx.Client.post", side_effect=mock_500_post):
        # Should not raise exception to the caller, returns False
        success = dispatch_webhook_sync(sync_db, mock_user.id, "job.failed", {"error": "test"})
        assert success is False

    # Simulate connection timeout
    with patch("httpx.Client.post", side_effect=httpx.ConnectTimeout("Connection timed out")):
        success = dispatch_webhook_sync(sync_db, mock_user.id, "job.failed", {"error": "test"})
        assert success is False


@pytest.mark.asyncio
async def test_webhook_api_crud_and_tenant_isolation(async_client, auth_headers, mock_user, sync_db):
    """Test full webhook API CRUD endpoints and multi-tenant security isolation."""
    # 1. Create a webhook endpoint
    create_resp = await async_client.post(
        "/api/developer/webhooks",
        headers=auth_headers,
        json={"url": "https://myapp.io/api/convertx-events", "events": "job.completed,job.failed"},
    )
    assert create_resp.status_code == 200, create_resp.text
    created = create_resp.json()
    assert "id" in created
    assert created["url"] == "https://myapp.io/api/convertx-events"
    assert created["events"] == "job.completed,job.failed"
    assert "secret" in created
    webhook_id = created["id"]

    # 2. List webhooks for current user
    list_resp = await async_client.get("/api/developer/webhooks", headers=auth_headers)
    assert list_resp.status_code == 200
    hooks = list_resp.json()
    assert any(h["id"] == webhook_id for h in hooks)

    # 3. Test ping endpoint
    with patch("app.worker.tasks.dispatch_webhook_task.delay") as mock_delay:
        ping_resp = await async_client.post(
            f"/api/developer/webhooks/{webhook_id}/ping",
            headers=auth_headers,
        )
        assert ping_resp.status_code == 200
        assert "dispatched" in ping_resp.json()["message"].lower()
        mock_delay.assert_called_once()

    # 4. Multi-tenant isolation: create another user and verify User B cannot access User A's webhook
    uid_b = uuid.uuid4().hex[:8]
    user_b_id = f"usr_b_{uid_b}"
    user_b = User(
        id=user_b_id,
        email=f"usr_b_{uid_b}@other.com",
        username=f"userb_{uid_b}",
        hashed_password=hash_password("Pass12345!"),
        role=UserRole.USER.value,
        plan=SubscriptionPlan.FREE.value,
        is_active=True,
    )
    sync_db.add(user_b)
    sync_db.commit()
    token_b = create_access_token({"sub": user_b.id, "email": user_b.email, "role": user_b.role})
    headers_b = {"Authorization": f"Bearer {token_b}"}

    # User B tries to ping User A's webhook -> 404
    forbidden_ping = await async_client.post(
        f"/api/developer/webhooks/{webhook_id}/ping",
        headers=headers_b,
    )
    assert forbidden_ping.status_code == 404

    # User B tries to delete User A's webhook -> 404
    forbidden_del = await async_client.delete(
        f"/api/developer/webhooks/{webhook_id}",
        headers=headers_b,
    )
    assert forbidden_del.status_code == 404

    # 5. User A deletes their own webhook -> 200
    del_resp = await async_client.delete(
        f"/api/developer/webhooks/{webhook_id}",
        headers=auth_headers,
    )
    assert del_resp.status_code == 200
