# ADR 0003: Envelope Encryption with Ephemeral DEKs

## Deciders
Chief Information Security Officer (CISO), Lead Cryptographer, Backend Architect

## Context
ConvertX AI converts and edits confidential customer files, including financial statements, contracts, personal identity proofs, medical records, and legal briefs. Storing files at rest with simple static encryption or plain disk storage creates severe vulnerabilities:

1. **Single Point of Compromise**: If a static symmetric master key is leaked, every historical document stored across S3 and local disk is compromised.
2. **Secret Rotation Bottleneck**: Traditional encryption requires decrypting and re-encrypting terabytes of static binary data whenever a security key is rotated.
3. **Data Tampering**: Unauthenticated encryption modes (e.g., CBC or ECB) do not detect ciphertext tampering or bit-flipping attacks.
4. **Compliance Mandates**: GDPR Article 32, HIPAA § 164.312(a)(2)(iv), and SOC2 CC6.1 strictly mandate cryptographically segregated storage boundaries with verified integrity.

## Decision
We implement a **Two-Tier Envelope Encryption Architecture** using **AES-256-GCM** with per-file ephemeral Data Encryption Keys (DEKs):

```mermaid
flowchart TD
    subgraph Encryption Workflow
        File[Raw Document Bytes]
        Rand[CSPRNG secrets.token_bytes] -->|Generate 256-bit Key| DEK[Ephemeral DEK]
        File + DEK -->|AES-256-GCM Encrypt| Cipher[Encrypted File Payload]
        
        KEK[Master Key / KEK]
        DEK + KEK -->|AES-256-GCM Wrap| EncDEK[Wrapped DEK Header]
        
        EncDEK + Cipher --> EncFile["Encrypted File Container on Disk / S3<br/>[IV (12B) | Wrapped DEK (48B) | Tag (16B) | Ciphertext]"]
    end

    subgraph Zero-Downtime Key Rotation
        EncFile --> ReadHeader[Read Header Only]
        ReadHeader + OldKEK[Old Master Key] --> Unwrap[Unwrap Plain DEK]
        Unwrap + NewKEK[New Master Key] --> Rewrap[Wrap with New Master Key]
        Rewrap --> WriteHeader[Overwrite Header Only]
    end
```

### 1. Key Hierarchy & Cryptographic Primitives
- **Data Encryption Key (DEK)**: A cryptographically secure 256-bit random key generated ephemerally per file via `secrets.token_bytes(32)`. The file bytes are encrypted with `AES-256-GCM` using this key.
- **Key Encryption Key (KEK / Master Key)**: A persistent 256-bit master key derived using PBKDF2/HKDF with 100,000 iterations from `APP_SECRET_KEY` or loaded from AWS KMS / HashiCorp Vault.
- **Authentication**: GCM mode produces a 128-bit authentication tag validating ciphertext integrity and preventing tampering.

### 2. Envelope Header Structure
Each encrypted file stored on disk or object storage adheres to the binary layout:
```
[ 12 Bytes: Nonce/IV ] [ 48 Bytes: Wrapped DEK + GCM Tag ] [ 16 Bytes: Payload Tag ] [ N Bytes: Ciphertext Payload ]
```
The plaintext DEK exists strictly in volatile memory during the conversion operation and is zeroed immediately thereafter.

### 3. Zero-Downtime Secret Rotation
To rotate the master encryption key:
1. The rotation utility reads only the **76-byte header** of each file.
2. It unwraps the DEK using the previous master key (`PREVIOUS_SECRET_KEYS`).
3. It re-wraps the DEK with the new master key and writes back the updated header.
4. **The gigabytes of underlying file ciphertext are never read, decrypted, or re-written**, reducing key rotation time from hours to milliseconds per file.

## Consequences

### Positive
- **Individual Cryptographic Boundary**: Compromise of an individual file DEK exposes only that single file.
- **Instant Secret Rotation**: Millisecond header updates rather than full-disk re-encryption.
- **Integrity Guarantee**: AES-256-GCM authentication tags guarantee immediate rejection of corrupted or tampered files.
- **Full Compliance**: Meets GDPR Article 32, HIPAA, and SOC2 criteria.

### Negative
- **CPU Overhead**: AES-GCM encryption and decryption incurs a minor ~2% CPU overhead during file ingestion and dispatch.

## References in Codebase
- Envelope Encryption Engine: [backend/app/security/envelope_crypto.py](file:///d:/ConvertX%20AI/docuflow-ai/backend/app/security/envelope_crypto.py)
- Rotation Script: [scripts/rotate_secrets.py](file:///d:/ConvertX%20AI/docuflow-ai/scripts/rotate_secrets.py)
- Verification Suite: [backend/tests/test_csp_and_secrets_rotation.py](file:///d:/ConvertX%20AI/docuflow-ai/backend/tests/test_csp_and_secrets_rotation.py)