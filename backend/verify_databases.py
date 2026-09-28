"""
DocuFlow AI — Live Dual-Database Status Verification

Tests both databases side-by-side:
1. Relational Database (SQLAlchemy / SQLite / PostgreSQL)
2. NoSQL Database (MongoDB Atlas)
3. Hybrid Interoperability (User in SQL, Chat history in MongoDB)
"""
import asyncio
import sys
import io

# Ensure UTF-8 output on Windows consoles
if sys.platform == "win32":
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")

from sqlalchemy import text
from app.database import AsyncSessionLocal
from app.database_mongo import check_mongo_health, get_mongo_db
from app.services.mongo_service import ChatHistoryRepository, DocumentChunkRepository
from app.utils.observability import check_system_readiness

async def main():
    print("=" * 65)
    print(" DOCUFLOW AI -- DUAL-DATABASE (HYBRID) LIVE VERIFICATION")
    print("=" * 65)

    # -------------------------------------------------------------
    # 1. TEST RELATIONAL DATABASE (SQLAlchemy / SQLite / PostgreSQL)
    # -------------------------------------------------------------
    sql_ok = False
    try:
        async with AsyncSessionLocal() as session:
            test_query = (await session.execute(text("SELECT 1"))).scalar()
            user_count = (await session.execute(text("SELECT count(*) FROM users"))).scalar()
            file_count = (await session.execute(text("SELECT count(*) FROM files"))).scalar()
            job_count = (await session.execute(text("SELECT count(*) FROM jobs"))).scalar()
            tx_count = (await session.execute(text("SELECT count(*) FROM payment_transactions"))).scalar()
            print(" [1] RELATIONAL DATABASE (SQLAlchemy / SQLite):")
            print(f"     [OK] Connection: ACTIVE (Query test: {test_query})")
            print(f"     [OK] Users Table: {user_count} registered users")
            print(f"     [OK] Files Ledger: {file_count} tracked files")
            print(f"     [OK] Jobs Queue: {job_count} processing jobs")
            print(f"     [OK] Transactions: {tx_count} payment records")
            sql_ok = True
    except Exception as e:
        print(f" [1] RELATIONAL DATABASE: [FAILED] ({e})")

    # -------------------------------------------------------------
    # 2. TEST NOSQL DATABASE (MongoDB Atlas)
    # -------------------------------------------------------------
    mongo_ok = False
    try:
        health = await check_mongo_health()
        db = get_mongo_db()
        collections = await db.list_collection_names()
        print("\n [2] NOSQL DATABASE (MongoDB Atlas):")
        print(f"     [OK] Connection: {health['status'].upper()} (Cluster: localdev.bebaj78.mongodb.net)")
        print(f"     [OK] Live Network Latency: {health.get('latency_ms')} ms")
        print(f"     [OK] Database: '{health.get('database')}'")
        print(f"     [OK] Active Collections: {collections}")
        mongo_ok = health.get("connected", False)
    except Exception as e:
        print(f" [2] NOSQL DATABASE: [FAILED] ({e})")

    # -------------------------------------------------------------
    # 3. TEST HYBRID INTEROPERABILITY (Write, Read, Query, Delete)
    # -------------------------------------------------------------
    hybrid_ok = False
    try:
        doc_id = "live-verify-doc-001"
        user_id = "live-verify-user-001"

        # Append chat message to MongoDB
        await ChatHistoryRepository.append_message(
            document_id=doc_id,
            user_id=user_id,
            role="user",
            content="Testing live hybrid database sync"
        )
        await ChatHistoryRepository.append_message(
            document_id=doc_id,
            user_id=user_id,
            role="assistant",
            content="Hybrid sync verified successfully with MongoDB Atlas and SQLite.",
            sources=[{"page": 1}]
        )
        conv = await ChatHistoryRepository.get_conversation(doc_id, user_id)
        msg_count = len(conv.get("messages", []))
        await ChatHistoryRepository.clear_conversation(doc_id, user_id)

        print("\n [3] HYBRID CO-OPERATION & DATA FLOW:")
        print(f"     [OK] Chat Write Cycle: SUCCESS (Appended 2 messages)")
        print(f"     [OK] Chat Read Cycle: SUCCESS (Retrieved {msg_count} messages)")
        print(f"     [OK] Chat Cleanup: SUCCESS (Cleared test session)")
        hybrid_ok = (msg_count == 2)
    except Exception as e:
        print(f" [3] HYBRID CO-OPERATION: [FAILED] ({e})")

    # -------------------------------------------------------------
    # 4. SYSTEM READINESS PROBE
    # -------------------------------------------------------------
    print("\n [4] UNIFIED SYSTEM READINESS PROBE (/health/ready):")
    try:
        readiness = await check_system_readiness()
        services = readiness.get("services", {})
        print(f"     - Database (SQL): {services.get('database', {}).get('status')}")
        print(f"     - MongoDB Atlas:  {services.get('mongodb', {}).get('status')} (Latency: {services.get('mongodb', {}).get('latency_ms')} ms)")
        print(f"     - Storage Disk:   {services.get('storage', {}).get('status')} ({services.get('storage', {}).get('free_gb')} GB free)")
        print(f"     - Overall Health: {readiness.get('status').upper()}")
    except Exception as e:
        print(f"     [FAILED] Readiness probe failed: {e}")

    print("=" * 65)
    if sql_ok and mongo_ok and hybrid_ok:
        print(" VERDICT: BOTH DATABASES ARE 100% OPERATIONAL AND WORKING IN HARMONY!")
    else:
        print(" VERDICT: ONE OR MORE DATABASES ENCOUNTERED AN ISSUE.")
    print("=" * 65)

if __name__ == "__main__":
    asyncio.run(main())

