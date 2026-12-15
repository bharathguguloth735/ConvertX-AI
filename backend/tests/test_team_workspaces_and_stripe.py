"""
ConvertXAI — Pillar 5 Integration Tests: Team Workspaces & Global Stripe Gateway
Tests multi-tenant team workspaces, RBAC, seat licensing quotas,
brand watermarks, and international multi-currency Stripe checkout.
"""

import uuid
from datetime import datetime, timezone

import pytest
from app.api.payments import (
    CreateStripeSessionRequest,
    VerifyStripeSessionRequest,
    _generate_stripe_token,
    _verify_stripe_token,
    create_stripe_checkout_session,
    get_supported_currencies,
    verify_stripe_payment,
)
from app.api.workspaces import (
    AcceptInviteRequest,
    CreateWorkspaceRequest,
    InviteMemberRequest,
    UpdateMemberRoleRequest,
    UpdateWorkspaceRequest,
    accept_workspace_invite,
    create_workspace,
    get_workspace_details,
    invite_workspace_member,
    remove_member,
    update_member_role,
    update_workspace_settings,
)
from app.models import Organization, OrganizationMember, User
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession


@pytest.mark.asyncio
class TestTeamWorkspacesAndStripe:
    @pytest.fixture
    async def db(self):
        from app.database import AsyncSessionLocal, create_tables

        await create_tables()
        async with AsyncSessionLocal() as session:
            yield session
            await session.rollback()

    async def _create_test_user(self, db: AsyncSession, username: str, plan: str = "business") -> User:
        user = User(
            id=str(uuid.uuid4()),
            email=f"{username}_{uuid.uuid4().hex[:6]}@example.com",
            username=f"{username}_{uuid.uuid4().hex[:4]}",
            hashed_password="mock_hashed_password",
            full_name=f"Test {username.title()}",
            role="user",
            plan=plan,
            is_active=True,
            created_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)
        return user

    async def test_supported_currencies_and_pricing(self):
        """Verify global multi-currency catalog returns USD, EUR, GBP, INR with seat tiers."""
        catalog = await get_supported_currencies()
        assert "currencies" in catalog
        assert "USD" in catalog["currencies"]
        assert "EUR" in catalog["currencies"]
        assert "GBP" in catalog["currencies"]
        assert "INR" in catalog["currencies"]

        plans = catalog["plans"]
        assert plans["pro"]["seats"] == 5
        assert plans["business"]["seats"] == 20
        assert plans["enterprise"]["seats"] == 100
        assert plans["pro"]["prices"]["USD"] == 9.99

    async def test_stripe_token_security_and_signature(self):
        """Test cryptographic HMAC signature generation and tamper detection for Stripe sessions."""
        session_id = f"cs_test_{uuid.uuid4().hex[:10]}"
        token = _generate_stripe_token(session_id, "pro", "USD", 9.99)
        assert token and len(token) == 64

        # Valid verification
        assert _verify_stripe_token(session_id, "pro", "USD", 9.99, token) is True

        # Tampered amount
        assert _verify_stripe_token(session_id, "pro", "USD", 0.99, token) is False

        # Tampered currency
        assert _verify_stripe_token(session_id, "pro", "EUR", 9.99, token) is False

        # Tampered session
        assert _verify_stripe_token("cs_tampered", "pro", "USD", 9.99, token) is False

    async def test_create_and_verify_stripe_checkout(self, db: AsyncSession):
        """Test complete Stripe checkout session generation and payment verification with seat provisioning."""
        user = await self._create_test_user(db, "stripe_buyer", plan="free")

        # Create session
        req = CreateStripeSessionRequest(
            plan_id="business",
            currency="USD",
            billing_email=user.email,
            billing_name=user.full_name,
        )
        session_data = await create_stripe_checkout_session(req, current_user=user, db=db)
        assert session_data["success"] is True
        assert session_data["amount"] == 29.99
        assert session_data["currency"] == "USD"
        assert session_data["seats"] == 20
        assert "signature_token" in session_data

        # Verify payment
        verify_req = VerifyStripeSessionRequest(
            session_id=session_data["session_id"],
            plan_id="business",
            currency="USD",
            amount=29.99,
            signature_token=session_data["signature_token"],
            billing_name=user.full_name,
            billing_email=user.email,
        )
        res = await verify_stripe_payment(verify_req, current_user=user, db=db)
        assert res["success"] is True
        assert res["plan"] == "business"
        assert res["seats_allocated"] == 20
        assert "INV-CNTAI-STRIPE-" in res["invoice_number"]

        # Ensure user plan is upgraded
        await db.refresh(user)
        assert user.plan == "business"

        # Ensure auto-provisioned organization exists with 20 seats
        org_res = await db.execute(select(Organization).where(Organization.owner_id == user.id))
        org = org_res.scalar_one_or_none()
        assert org is not None
        assert org.max_seats == 20
        assert org.plan == "business"

        # Idempotency test: repeating same verification succeeds without duplicate transaction
        repeat_res = await verify_stripe_payment(verify_req, current_user=user, db=db)
        assert repeat_res["success"] is True
        assert "already processed" in repeat_res["message"]

    async def test_workspace_creation_and_details(self, db: AsyncSession):
        """Test team workspace creation with brand watermark settings and seat allocation."""
        owner = await self._create_test_user(db, "org_owner", plan="pro")

        create_req = CreateWorkspaceRequest(
            name="Alpha Engineering",
            brand_watermark_text="Confidential - Alpha Inc",
        )
        created = await create_workspace(create_req, current_user=owner, db=db)
        assert created["success"] is True
        workspace_id = created["workspace"]["id"]
        assert created["workspace"]["max_seats"] == 5
        assert created["workspace"]["brand_watermark_text"] == "Confidential - Alpha Inc"

        # Query details
        details = await get_workspace_details(workspace_id, current_user=owner, db=db)
        assert details["workspace"]["name"] == "Alpha Engineering"
        assert details["workspace"]["used_seats"] == 1
        assert len(details["members"]) == 1
        assert details["members"][0]["role"] == "owner"
        assert details["members"][0]["is_self"] is True

    async def test_workspace_settings_update_rbac(self, db: AsyncSession):
        """Test workspace settings modification and RBAC enforcement."""
        owner = await self._create_test_user(db, "settings_owner", plan="business")
        other_user = await self._create_test_user(db, "unauthorized_user", plan="free")

        created = await create_workspace(CreateWorkspaceRequest(name="DevOps Team"), current_user=owner, db=db)
        workspace_id = created["workspace"]["id"]

        # Unauthorized user cannot update settings
        with pytest.raises(HTTPException) as exc_info:
            await update_workspace_settings(
                workspace_id, UpdateWorkspaceRequest(name="Hacked Name"), current_user=other_user, db=db
            )
        assert exc_info.value.status_code == 403

        # Owner can update name and brand watermark
        updated = await update_workspace_settings(
            workspace_id,
            UpdateWorkspaceRequest(name="Global DevOps", brand_watermark_text="DevOps Confidential"),
            current_user=owner,
            db=db,
        )
        assert updated["success"] is True
        assert updated["workspace"]["name"] == "Global DevOps"
        assert updated["workspace"]["brand_watermark_text"] == "DevOps Confidential"

    async def test_invite_member_and_seat_capacity_enforcement(self, db: AsyncSession):
        """Test team member invitations, invite tokens, and strict seat capacity limits."""
        owner = await self._create_test_user(db, "quota_owner", plan="pro")  # 5 seats

        # Create workspace with max 2 seats manually for strict quota testing
        org = Organization(
            id=str(uuid.uuid4()),
            name="Strict Quota Org",
            slug=f"quota-org-{uuid.uuid4().hex[:6]}",
            owner_id=owner.id,
            plan="pro",
            max_seats=2,  # 1 owner + 1 guest maximum
            created_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
        db.add(org)
        owner_member = OrganizationMember(
            id=str(uuid.uuid4()),
            organization_id=org.id,
            user_id=owner.id,
            role="owner",
            status="active",
            joined_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
        db.add(owner_member)
        await db.commit()

        # First invite consumes remaining seat (1 active + 1 invite = 2 seats)
        inv_res = await invite_workspace_member(
            org.id, InviteMemberRequest(email="first_hire@example.com", role="member"), current_user=owner, db=db
        )
        assert inv_res["success"] is True
        token = inv_res["invite"]["token"]

        # Second invite exceeds capacity and must be rejected with 400
        with pytest.raises(HTTPException) as exc_info:
            await invite_workspace_member(
                org.id, InviteMemberRequest(email="second_hire@example.com", role="member"), current_user=owner, db=db
            )
        assert exc_info.value.status_code == 400
        assert "seat capacity" in exc_info.value.detail.lower()

        # Accept the first invitation with a new user
        new_user = await self._create_test_user(db, "first_hire", plan="free")
        accept_res = await accept_workspace_invite(
            AcceptInviteRequest(invite_token=token), current_user=new_user, db=db
        )
        assert accept_res["success"] is True
        assert accept_res["role"] == "member"

        # Verify new member is active in workspace
        details = await get_workspace_details(org.id, current_user=owner, db=db)
        assert details["workspace"]["used_seats"] == 2
        member_emails = [m["email"] for m in details["members"]]
        assert new_user.email in member_emails

    async def test_member_role_update_and_removal(self, db: AsyncSession):
        """Test promoting member to Admin and removing member to reclaim seat."""
        owner = await self._create_test_user(db, "rbac_owner", plan="business")
        member_user = await self._create_test_user(db, "rbac_member", plan="free")

        created = await create_workspace(CreateWorkspaceRequest(name="Product Studio"), current_user=owner, db=db)
        workspace_id = created["workspace"]["id"]

        # Add member
        member_record = OrganizationMember(
            id=str(uuid.uuid4()),
            organization_id=workspace_id,
            user_id=member_user.id,
            role="member",
            status="active",
            joined_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
        db.add(member_record)
        await db.commit()

        # Promote to Admin
        role_res = await update_member_role(
            workspace_id, member_record.id, UpdateMemberRoleRequest(role="admin"), current_user=owner, db=db
        )
        assert role_res["success"] is True
        assert role_res["role"] == "admin"

        # Cannot demote owner
        owner_res = await db.execute(
            select(OrganizationMember).where(
                OrganizationMember.organization_id == workspace_id, OrganizationMember.user_id == owner.id
            )
        )
        owner_member = owner_res.scalar_one()
        with pytest.raises(HTTPException) as exc_info:
            await update_member_role(
                workspace_id, owner_member.id, UpdateMemberRoleRequest(role="member"), current_user=owner, db=db
            )
        assert exc_info.value.status_code == 400

        # Remove member
        remove_res = await remove_member(workspace_id, member_record.id, current_user=owner, db=db)
        assert remove_res["success"] is True
        assert "Seat has been reclaimed" in remove_res["message"]

        # Confirm seat count decremented
        details = await get_workspace_details(workspace_id, current_user=owner, db=db)
        assert details["workspace"]["used_seats"] == 1

    async def test_stripe_webhook_signature_verification(self):
        """Test Stripe webhook signature validation, replay attack prevention, and tamper resistance."""
        import hashlib
        import hmac
        import json
        import time

        from app.api.payments import verify_stripe_webhook_signature

        secret = "whsec_test_secret_key_12345"
        payload = json.dumps({"type": "checkout.session.completed", "id": "evt_test123"}).encode("utf-8")
        now = int(time.time())

        # 1. Valid signature
        signed_payload = f"{now}.".encode() + payload
        v1_sig = hmac.new(secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest()
        sig_header = f"t={now},v1={v1_sig}"
        assert verify_stripe_webhook_signature(payload, sig_header, secret) is True

        # 2. Tampered signature
        tampered_sig = sig_header[:-4] + "0000"
        assert verify_stripe_webhook_signature(payload, tampered_sig, secret) is False

        # 3. Expired timestamp (> 300s old, replay attack)
        expired_ts = now - 600
        expired_signed = f"{expired_ts}.".encode() + payload
        expired_v1 = hmac.new(secret.encode("utf-8"), expired_signed, hashlib.sha256).hexdigest()
        expired_header = f"t={expired_ts},v1={expired_v1}"
        assert verify_stripe_webhook_signature(payload, expired_header, secret) is False

        # 4. Missing secret or header
        assert verify_stripe_webhook_signature(payload, "", secret) is False
        assert verify_stripe_webhook_signature(payload, sig_header, "") is False

    async def test_workspace_realtime_collaboration_presence_and_comments(self, db: AsyncSession):
        """Test real-time workspace collaboration presence, activity logs, and team comments."""
        from app.api.workspaces import (
            CreateWorkspaceRequest,
            WorkspaceCommentRequest,
            create_workspace,
            get_workspace_activity,
            get_workspace_presence,
            list_workspace_comments,
            post_workspace_comment,
            workspace_presence_manager,
        )

        owner = await self._create_test_user(db, "realtime_collab_owner", plan="business")
        created = await create_workspace(
            CreateWorkspaceRequest(name="Realtime Design Ops"),
            current_user=owner,
            db=db,
        )
        ws_id = created["workspace"]["id"]

        # 1. Check initial presence
        presence = await get_workspace_presence(ws_id, current_user=owner, db=db)
        assert presence["workspace_id"] == ws_id
        assert isinstance(presence["active_collaborators"], list)

        # 2. Post collaborative comment
        comment_req = WorkspaceCommentRequest(
            content="Team: Please review the brand watermark settings before exporting Q4 report.",
            target_name="Q4_Financial_Report.pdf",
        )
        comment_res = await post_workspace_comment(ws_id, comment_req, current_user=owner, db=db)
        assert comment_res["success"] is True
        assert "Q4_Financial_Report.pdf" in comment_res["comment"]["target_name"]

        # 3. Retrieve workspace comments
        comments_list = await list_workspace_comments(ws_id, current_user=owner, db=db)
        assert len(comments_list["comments"]) >= 1
        assert comments_list["comments"][0]["content"] == comment_req.content

        # 4. Add collaborative activity and check stream
        await workspace_presence_manager.add_activity(
            ws_id,
            {
                "id": "act_test_1",
                "type": "file_converted",
                "user_id": owner.id,
                "user_name": getattr(owner, "full_name", None) or owner.username or owner.email,
                "description": "Converted 12 PDFs in batch mode",
                "timestamp": "2026-11-22T00:00:00Z",
            },
        )
        activity_res = await get_workspace_activity(ws_id, current_user=owner, db=db)
        assert len(activity_res["activities"]) >= 1
        assert "Converted 12 PDFs" in activity_res["activities"][0]["description"]
