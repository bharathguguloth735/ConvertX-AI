# 🔐 Security Notice — ConvertXAI

## ⚠️ Credential Rotation Required

If you have ever pushed this repository (or any branch/fork) to a **public Git remote**
(GitHub, GitLab, Bitbucket, etc.), treat the following as **compromised** and rotate
them immediately:

| Credential | Where to Rotate |
|---|---|
| `AI_API_KEY` (Groq/OpenAI) | [console.groq.com](https://console.groq.com) → API Keys → Revoke |
| `MONGODB_URL` (Atlas) | Atlas → Database Access → Edit User → Reset Password |
| `SMTP_PASSWORD` (Gmail App Password) | [myaccount.google.com](https://myaccount.google.com) → Security → App Passwords → Revoke |
| `GOOGLE_CLIENT_SECRET` (OAuth) | [console.cloud.google.com](https://console.cloud.google.com) → APIs & Services → Credentials → Regenerate |
| `FACEBOOK_CLIENT_SECRET` (OAuth) | [developers.facebook.com](https://developers.facebook.com) → App Settings → Regenerate |
| `RAZORPAY_KEY_SECRET` | [dashboard.razorpay.com](https://dashboard.razorpay.com) → Settings → API Keys → Regenerate |

---

## How to Check if Secrets Were Committed

```bash
# Check git history for any secrets (run in repo root)
git log --all -p | grep -E "(API_KEY|SECRET|PASSWORD|mongodb\+srv|gsk_|rzp_)" | head -50
```

If you find any hits, use `git filter-repo` to scrub history:

```bash
pip install git-filter-repo
git filter-repo --path .env --invert-paths
```

---

## Developer Setup — Safe Credential Handling

1. **Never put real credentials in `.env` that is tracked by git.**
   The `.env` file is already in `.gitignore` — keep it that way.

2. **Use `.env.example`** as the template. It contains only placeholder values.

3. **For production**, use a secrets manager:
   - AWS: AWS Secrets Manager or SSM Parameter Store
   - GCP: Secret Manager
   - Self-hosted: HashiCorp Vault
   - Minimum: GitHub/GitLab CI Secrets + environment injection at runtime

4. **Change the default admin password** before any deployment:
   - `FIRST_ADMIN_PASSWORD` must be strong (12+ chars, uppercase, digits, special chars)
   - The app refuses to start in `production` mode with weak/default passwords

---

## Automated Secret Scanning (Recommended for CI)

Add `gitleaks` or `trufflehog` to your CI pipeline:

```yaml
# GitHub Actions example
- name: Scan for secrets
  uses: gitleaks/gitleaks-action@v2
  env:
    GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

---

*Last updated: November 2026*

