"""Deterministic ATS (Applicant Tracking System) resume scoring & structure analyzer."""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional, Tuple

# Canonical skills mapped to (category, [regex_patterns])
# Regexes use custom boundaries so C++/C#/.NET match accurately and common words like "go" avoid false positives.
SKILL_CATALOG: List[Tuple[str, str, List[str]]] = [
    # Languages
    ("Python", "languages", [r"(?<!\w)python(?!\w)"]),
    ("JavaScript", "languages", [r"(?<!\w)(?:javascript|es6)(?!\w)"]),
    ("TypeScript", "languages", [r"(?<!\w)typescript(?!\w)"]),
    ("Java", "languages", [r"(?<!\w)java(?!script|\w)"]),
    ("C++", "languages", [r"(?<!\w)c\+\+(?!\w)"]),
    ("C#", "languages", [r"(?<!\w)c#(?!\w)"]),
    ("Go", "languages", [r"(?<!\w)golang(?!\w)", r"(?-i:(?<!\w)Go(?!\w))"]),
    ("Rust", "languages", [r"(?<!\w)rust(?!\w)"]),
    ("SQL", "languages", [r"(?<!\w)sql(?!ite|\w)"]),
    ("PHP", "languages", [r"(?<!\w)php(?!\w)"]),
    ("Kotlin", "languages", [r"(?<!\w)kotlin(?!\w)"]),
    ("Swift", "languages", [r"(?<!\w)swift(?!\w)"]),
    ("R", "languages", [r"(?<!\w)r\s+programming(?!\w)", r"(?-i:(?<=[\s,/|:(])R(?=[\s,/|:)]))"]),
    # Frontend & UI
    ("React", "frontend", [r"(?<!\w)react(?:\.?js)?(?!\w)"]),
    ("Next.js", "frontend", [r"(?<!\w)next\.?js(?!\w)"]),
    ("Angular", "frontend", [r"(?<!\w)angular(?!\w)"]),
    ("Vue", "frontend", [r"(?<!\w)vue(?:\.?js)?(?!\w)"]),
    ("HTML", "frontend", [r"(?<!\w)html5?(?!\w)"]),
    ("CSS", "frontend", [r"(?<!\w)css3?(?!\w)"]),
    ("Tailwind CSS", "frontend", [r"(?<!\w)tailwind(?:\s*css)?(?!\w)"]),
    ("Redux", "frontend", [r"(?<!\w)redux(?!\w)"]),
    # Backend & APIs
    ("FastAPI", "backend", [r"(?<!\w)fastapi(?!\w)"]),
    ("Django", "backend", [r"(?<!\w)django(?!\w)"]),
    ("Flask", "backend", [r"(?<!\w)flask(?!\w)"]),
    ("Node.js", "backend", [r"(?<!\w)node(?:\.?js)?(?!\w)"]),
    ("Express", "backend", [r"(?<!\w)express(?:\.?js)?(?!\w)"]),
    ("Spring Boot", "backend", [r"(?<!\w)spring\s*boot(?!\w)"]),
    ("REST API", "backend", [r"(?<!\w)rest(?:ful)?\s*apis?(?!\w)"]),
    ("GraphQL", "backend", [r"(?<!\w)graphql(?!\w)"]),
    ("Microservices", "backend", [r"(?<!\w)microservices?(?!\w)"]),
    ("System Design", "backend", [r"(?<!\w)system\s*design(?!\w)"]),
    # Databases & Caching
    ("PostgreSQL", "data_store", [r"(?<!\w)postgres(?:ql)?(?!\w)"]),
    ("MySQL", "data_store", [r"(?<!\w)mysql(?!\w)"]),
    ("MongoDB", "data_store", [r"(?<!\w)mongo(?:db)?(?!\w)"]),
    ("Redis", "data_store", [r"(?<!\w)redis(?!\w)"]),
    ("Elasticsearch", "data_store", [r"(?<!\w)elasticsearch(?!\w)"]),
    ("SQLite", "data_store", [r"(?<!\w)sqlite(?!\w)"]),
    ("Firebase", "data_store", [r"(?<!\w)firebase(?!\w)"]),
    # Cloud & DevOps
    ("AWS", "cloud", [r"(?<!\w)(?:aws|amazon\s+web\s+services)(?!\w)"]),
    ("GCP", "cloud", [r"(?<!\w)(?:gcp|google\s+cloud)(?!\w)"]),
    ("Azure", "cloud", [r"(?<!\w)azure(?!\w)"]),
    ("Docker", "cloud", [r"(?<!\w)docker(?!\w)"]),
    ("Kubernetes", "cloud", [r"(?<!\w)(?:kubernetes|k8s)(?!\w)"]),
    ("Terraform", "cloud", [r"(?<!\w)terraform(?!\w)"]),
    ("CI/CD", "cloud", [r"(?<!\w)ci\s*/?\s*cd(?!\w)", r"(?<!\w)github\s+actions(?!\w)"]),
    ("Linux", "cloud", [r"(?<!\w)linux(?!\w)"]),
    ("Git", "cloud", [r"(?<!\w)git(?!hub|\w)"]),
    ("GitHub", "cloud", [r"(?<!\w)github(?!\w)"]),
    ("Prometheus", "cloud", [r"(?<!\w)prometheus(?!\w)"]),
    # AI & Data Science
    ("Machine Learning", "ai_data", [r"(?<!\w)machine\s+learning(?!\w)"]),
    ("Deep Learning", "ai_data", [r"(?<!\w)deep\s+learning(?!\w)"]),
    ("PyTorch", "ai_data", [r"(?<!\w)pytorch(?!\w)"]),
    ("TensorFlow", "ai_data", [r"(?<!\w)tensorflow(?!\w)"]),
    ("Scikit-learn", "ai_data", [r"(?<!\w)scikit-?learn(?!\w)", r"(?<!\w)sklearn(?!\w)"]),
    ("NLP", "ai_data", [r"(?<!\w)nlp(?!\w)", r"(?<!\w)natural\s+language\s+processing(?!\w)"]),
    (
        "LLMs",
        "ai_data",
        [r"(?<!\w)llms?(?!\w)", r"(?<!\w)large\s+language\s+models?(?!\w)", r"(?<!\w)generative\s+ai(?!\w)"],
    ),
    ("RAG", "ai_data", [r"(?-i:(?<!\w)RAG(?!\w))", r"(?<!\w)retrieval[- ]augmented\s+generation(?!\w)"]),
    ("Pandas", "ai_data", [r"(?<!\w)pandas(?!\w)"]),
    ("NumPy", "ai_data", [r"(?<!\w)numpy(?!\w)"]),
    ("Data Analysis", "ai_data", [r"(?<!\w)data\s+(?:analysis|analytics)(?!\w)"]),
    ("Tableau", "ai_data", [r"(?<!\w)tableau(?!\w)"]),
    ("Power BI", "ai_data", [r"(?<!\w)power\s*bi(?!\w)"]),
    ("ETL", "ai_data", [r"(?<!\w)etl(?!\w)"]),
    ("Excel", "ai_data", [r"(?<!\w)ms\s+excel(?!\w)", r"(?<!\w)microsoft\s+excel(?!\w)", r"(?-i:(?<!\w)Excel(?!\w))"]),
    ("Statistics", "ai_data", [r"(?<!\w)statistics(?!\w)", r"(?<!\w)statistical\s+(?:analysis|modeling)(?!\w)"]),
    # Testing & Security
    ("Pytest", "quality", [r"(?<!\w)pytest(?!\w)"]),
    ("Jest", "quality", [r"(?<!\w)jest(?!\w)"]),
    ("Playwright", "quality", [r"(?<!\w)playwright(?!\w)"]),
    ("Selenium", "quality", [r"(?<!\w)selenium(?!\w)"]),
    ("Unit Testing", "quality", [r"(?<!\w)unit\s+test(?:ing|s)?(?!\w)"]),
    ("Automation Testing", "quality", [r"(?<!\w)(?:test\s+automation|automation\s+testing)(?!\w)"]),
    ("API Testing", "quality", [r"(?<!\w)api\s+testing(?!\w)"]),
    ("OAuth / JWT", "quality", [r"(?<!\w)(?:oauth2?|jwt)(?!\w)"]),
    # Product, Design & Business
    ("Figma", "product_design", [r"(?<!\w)figma(?!\w)"]),
    ("Wireframing", "product_design", [r"(?<!\w)wirefram(?:e|es|ing)(?!\w)"]),
    ("Prototyping", "product_design", [r"(?<!\w)prototyp(?:e|es|ing)(?!\w)"]),
    ("UI/UX", "product_design", [r"(?<!\w)ui\s*/?\s*ux(?!\w)"]),
    ("Design Systems", "product_design", [r"(?<!\w)design\s+systems?(?!\w)"]),
    ("Accessibility", "product_design", [r"(?<!\w)accessibility(?!\w)", r"(?<!\w)wcag(?!\w)"]),
    ("Agile", "product_design", [r"(?<!\w)agile(?!\w)"]),
    ("Scrum", "product_design", [r"(?<!\w)scrum(?!\w)"]),
    ("Jira", "product_design", [r"(?<!\w)jira(?!\w)"]),
    ("Product Strategy", "product_design", [r"(?<!\w)product\s+strategy(?!\w)"]),
    ("Roadmap", "product_design", [r"(?<!\w)roadmaps?(?!\w)"]),
    ("User Research", "product_design", [r"(?<!\w)user\s+research(?!\w)"]),
    ("A/B Testing", "product_design", [r"(?<!\w)a/b\s+test(?:ing|s)?(?!\w)"]),
    ("Project Management", "product_design", [r"(?<!\w)project\s+management(?!\w)"]),
    ("Stakeholder Management", "product_design", [r"(?<!\w)stakeholder\s+management(?!\w)"]),
    ("SEO", "business", [r"(?<!\w)seo(?!\w)"]),
    ("Google Analytics", "business", [r"(?<!\w)google\s+analytics(?!\w)"]),
    ("CRM", "business", [r"(?<!\w)crm(?!\w)", r"(?<!\w)salesforce(?!\w)", r"(?<!\w)hubspot(?!\w)"]),
    ("Financial Modeling", "business", [r"(?<!\w)financial\s+modeling(?!\w)"]),
    ("Accounting", "business", [r"(?<!\w)accounting(?!\w)", r"(?<!\w)bookkeeping(?!\w)"]),
    ("GAAP", "business", [r"(?<!\w)gaap(?!\w)"]),
    ("SAP", "business", [r"(?-i:(?<!\w)SAP(?!\w))"]),
    ("Talent Acquisition", "business", [r"(?<!\w)talent\s+acquisition(?!\w)", r"(?<!\w)recruiting(?!\w)"]),
    ("Lead Generation", "business", [r"(?<!\w)lead\s+generation(?!\w)"]),
    ("Negotiation", "business", [r"(?<!\w)negotiation(?!\w)"]),
]

SKILL_CATEGORY_MAP: Dict[str, str] = {name: category for name, category, _ in SKILL_CATALOG}
CANONICAL_LOWER_MAP: Dict[str, str] = {name.lower(): name for name, _, _ in SKILL_CATALOG}
SYNTHETIC_FALLBACK_SKILLS = {"document processing", "problem solving", "communication"}

# Domain keyword profiles aligned to common roles
ROLE_KEYWORD_PROFILES: List[Tuple[Tuple[str, ...], str, List[str]]] = [
    (
        ("backend", "architect", "api engineer", "server", "python engineer", "java developer", "golang"),
        "Backend Engineering",
        [
            "Python",
            "SQL",
            "PostgreSQL",
            "FastAPI",
            "REST API",
            "Docker",
            "Kubernetes",
            "Redis",
            "Microservices",
            "CI/CD",
            "AWS",
            "Git",
        ],
    ),
    (
        ("frontend", "react", "angular", "vue", "ui developer", "web designer", "web developer"),
        "Frontend Engineering",
        [
            "JavaScript",
            "TypeScript",
            "React",
            "Next.js",
            "HTML",
            "CSS",
            "Tailwind CSS",
            "Redux",
            "REST API",
            "Jest",
            "Accessibility",
            "Git",
        ],
    ),
    (
        ("fullstack", "full stack", "full-stack", "software engineer", "software developer", "sde"),
        "Fullstack Software Engineering",
        [
            "JavaScript",
            "TypeScript",
            "Python",
            "React",
            "Node.js",
            "SQL",
            "REST API",
            "Docker",
            "Git",
            "CI/CD",
            "PostgreSQL",
            "System Design",
        ],
    ),
    (
        ("machine learning", "ml engineer", "ai engineer", "deep learning", "nlp", "data scientist", "genai"),
        "AI & Machine Learning",
        [
            "Python",
            "Machine Learning",
            "Deep Learning",
            "PyTorch",
            "TensorFlow",
            "NLP",
            "LLMs",
            "RAG",
            "Pandas",
            "Scikit-learn",
            "SQL",
            "Docker",
        ],
    ),
    (
        ("data analyst", "analytics", "business intelligence", "bi analyst", "data engineer"),
        "Data & Analytics",
        ["SQL", "Python", "Excel", "Tableau", "Power BI", "Data Analysis", "Pandas", "ETL", "Statistics", "PostgreSQL"],
    ),
    (
        ("devops", "cloud", "sre", "site reliability", "platform engineer", "infrastructure"),
        "Cloud & DevOps",
        ["Docker", "Kubernetes", "AWS", "GCP", "Terraform", "CI/CD", "Linux", "Git", "Prometheus", "Python"],
    ),
    (
        ("qa", "quality assurance", "sdet", "test engineer", "automation tester"),
        "Quality Assurance & Testing",
        [
            "Automation Testing",
            "Playwright",
            "Selenium",
            "Pytest",
            "Jest",
            "API Testing",
            "CI/CD",
            "SQL",
            "Git",
            "Unit Testing",
        ],
    ),
    (
        ("product manager", "product owner", "product lead", "pm"),
        "Product Management",
        [
            "Product Strategy",
            "Roadmap",
            "Agile",
            "Scrum",
            "Jira",
            "User Research",
            "A/B Testing",
            "Data Analysis",
            "SQL",
            "Stakeholder Management",
        ],
    ),
    (
        ("ui/ux", "ux designer", "ui designer", "product designer"),
        "UI/UX Design",
        [
            "Figma",
            "UI/UX",
            "Wireframing",
            "Prototyping",
            "User Research",
            "Design Systems",
            "Accessibility",
            "HTML",
            "CSS",
        ],
    ),
    (
        ("finance", "accountant", "chartered", "audit", "financial analyst"),
        "Finance & Accounting",
        ["Financial Modeling", "Accounting", "Excel", "GAAP", "SAP", "SQL", "Data Analysis"],
    ),
    (
        ("marketing", "growth", "seo", "digital marketing", "content"),
        "Growth & Digital Marketing",
        ["SEO", "Google Analytics", "A/B Testing", "CRM", "Data Analysis", "Project Management"],
    ),
    (
        ("hr", "human resources", "recruiter", "talent"),
        "People & Talent",
        ["Talent Acquisition", "Project Management", "Stakeholder Management", "Excel", "CRM"],
    ),
    (
        ("sales", "business development", "account executive"),
        "Sales & Business Development",
        ["CRM", "Lead Generation", "Negotiation", "Stakeholder Management", "Excel"],
    ),
]

ACTION_VERB_STEMS = (
    "architected",
    "architect",
    "automated",
    "automate",
    "built",
    "build",
    "collaborated",
    "consolidated",
    "coordinated",
    "created",
    "create",
    "decreased",
    "delivered",
    "deliver",
    "deployed",
    "deploy",
    "designed",
    "design",
    "developed",
    "develop",
    "directed",
    "drove",
    "eliminated",
    "engineered",
    "engineer",
    "enhanced",
    "established",
    "evaluated",
    "executed",
    "expanded",
    "generated",
    "grew",
    "implemented",
    "implement",
    "improved",
    "improve",
    "increased",
    "initiated",
    "integrated",
    "launched",
    "launch",
    "led",
    "lead",
    "managed",
    "manage",
    "mentored",
    "migrated",
    "modernized",
    "negotiated",
    "optimized",
    "optimize",
    "orchestrated",
    "owned",
    "pioneered",
    "planned",
    "produced",
    "published",
    "reduced",
    "reduce",
    "refactored",
    "resolved",
    "scaled",
    "scale",
    "shipped",
    "simplified",
    "spearheaded",
    "standardized",
    "streamlined",
    "structured",
    "supervised",
    "tested",
    "transformed",
    "validated",
)

ACTION_VERB_CANONICAL = {
    "architect": "architected",
    "automate": "automated",
    "build": "built",
    "create": "created",
    "deliver": "delivered",
    "deploy": "deployed",
    "design": "designed",
    "develop": "developed",
    "engineer": "engineered",
    "implement": "implemented",
    "improve": "improved",
    "launch": "launched",
    "lead": "led",
    "manage": "managed",
    "optimize": "optimized",
    "reduce": "reduced",
    "scale": "scaled",
}

ACTION_VERB_RE = re.compile(r"\b(" + "|".join(ACTION_VERB_STEMS) + r")\b", re.IGNORECASE)

SECTION_PATTERNS: Dict[str, re.Pattern[str]] = {
    "summary": re.compile(
        r"^(?:#+\s*)?(?:professional\s+summary|executive\s+summary|summary|profile|career\s+objective|objective|about\s+me)\b[:\s-]*",
        re.IGNORECASE | re.MULTILINE,
    ),
    "experience": re.compile(
        r"^(?:#+\s*)?(?:work\s+experience|professional\s+experience|experience|employment\s+history|employment|work\s+history|career\s+history|internships?)\b[:\s-]*",
        re.IGNORECASE | re.MULTILINE,
    ),
    "projects": re.compile(
        r"^(?:#+\s*)?(?:key\s+projects|academic\s+projects|personal\s+projects|selected\s+projects|projects|portfolio)\b[:\s-]*",
        re.IGNORECASE | re.MULTILINE,
    ),
    "skills": re.compile(
        r"^(?:#+\s*)?(?:technical\s+skills|core\s+competencies|key\s+skills|skills\s*&\s*tools|tools\s*&\s*technologies|technologies|tech\s+stack|skills|proficiencies)\b[:\s-]*",
        re.IGNORECASE | re.MULTILINE,
    ),
    "education": re.compile(
        r"^(?:#+\s*)?(?:education|academic\s+background|academic\s+credentials|qualifications|degrees)\b[:\s-]*",
        re.IGNORECASE | re.MULTILINE,
    ),
    "certifications": re.compile(
        r"^(?:#+\s*)?(?:certifications?|licenses?\s*&\s*certifications?|certificates|awards|honors|achievements|publications)\b[:\s-]*",
        re.IGNORECASE | re.MULTILINE,
    ),
}

EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE_RE = re.compile(r"(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,5}\)|\d{3,5})[\s.-]?\d{3,4}[\s.-]?\d{3,4}")
LINK_RE = re.compile(
    r"(?:https?://[^\s]+|(?:linkedin\.com/in/|github\.com/|gitlab\.com/|kaggle\.com/|behance\.net/|dribbble\.com/|medium\.com/)[^\s]*)",
    re.IGNORECASE,
)
DEGREE_RE = re.compile(
    r"\b(?:b\.?tech|m\.?tech|b\.?e\.?|m\.?e\.?|b\.?sc|m\.?sc|b\.?com|m\.?com|bca|mca|bba|mba|ph\.?d|bachelor(?:'s)?|master(?:'s)?|diploma|associate\s+degree|university|institute\s+of\s+technology|college)\b",
    re.IGNORECASE,
)
CERT_OR_PROJECT_RE = re.compile(
    r"\b(?:certified|certification|certificate|aws\s+certified|coursera|udemy|nptel|hackathon|awarded?|honor|honour|published|patent|scholarship|cgpa|gpa|open[- ]source)\b",
    re.IGNORECASE,
)
DATE_RANGE_RE = re.compile(
    r"\b(?:(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|(?:19|20)\d{2})\s*(?:[-–—]|to)\s*(?:present|current|now|till\s+date|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+\d{4}|(?:19|20)\d{2})\b",
    re.IGNORECASE,
)
BULLET_LINE_RE = re.compile(r"^\s*(?:[•\-\*▪▸◦➤]|(?:\d{1,2}[\.\)]))\s+\S+", re.MULTILINE)

JD_STOPWORDS = {
    "and",
    "the",
    "with",
    "for",
    "from",
    "that",
    "this",
    "will",
    "your",
    "our",
    "you",
    "are",
    "have",
    "has",
    "using",
    "work",
    "working",
    "team",
    "teams",
    "role",
    "position",
    "experience",
    "years",
    "year",
    "strong",
    "ability",
    "skills",
    "required",
    "preferred",
    "requirements",
    "responsibilities",
    "candidate",
    "including",
    "such",
    "build",
    "building",
    "design",
    "develop",
    "developing",
    "manage",
    "plus",
    "nice",
    "bonus",
    "good",
    "excellent",
    "knowledge",
    "understanding",
    "across",
    "within",
    "into",
    "about",
    "more",
    "than",
    "minimum",
    "degree",
    "bachelor",
    "master",
    "related",
    "field",
}


def extract_verified_skills(raw_text: str, extracted_skills: Optional[List[Any]] = None) -> List[str]:
    """Identify unique canonical skills backed by actual text matches or non-placeholder LLM extraction."""
    found: List[str] = []
    seen_lower: set[str] = set()

    for canonical, _, patterns in SKILL_CATALOG:
        if any(re.search(pat, raw_text, re.IGNORECASE) for pat in patterns):
            if canonical.lower() not in seen_lower:
                found.append(canonical)
                seen_lower.add(canonical.lower())

    low_raw = raw_text.lower()
    if isinstance(extracted_skills, list):
        for item in extracted_skills:
            if not isinstance(item, str):
                continue
            skill = item.strip()
            if not skill:
                continue
            low_skill = skill.lower()
            if low_skill in SYNTHETIC_FALLBACK_SKILLS and low_skill not in low_raw:
                continue
            canonical = CANONICAL_LOWER_MAP.get(low_skill, skill)
            if canonical.lower() not in seen_lower:
                found.append(canonical)
                seen_lower.add(canonical.lower())

    return found


def _has_valid_phone(raw_text: str, extracted_phone: str) -> Optional[str]:
    candidates = ([extracted_phone] if extracted_phone else []) + [m.group(0) for m in PHONE_RE.finditer(raw_text)]
    for cand in candidates:
        cleaned = cand.strip()
        if not cleaned:
            continue
        # Reject plain year ranges like 2020-2024
        if re.fullmatch(r"(?:19|20)\d{2}\s*[-–—]\s*(?:19|20)\d{2}", cleaned):
            continue
        digits = re.sub(r"\D", "", cleaned)
        has_phone_format = bool(re.search(r"[\+\(\)\-\s\.]", cleaned))
        if (has_phone_format and 10 <= len(digits) <= 15) or (not has_phone_format and 10 <= len(digits) <= 13):
            return cleaned
    return None


def _extract_quantified_metrics(raw_text: str) -> List[str]:
    """Detect real quantified achievement metrics while stripping dates, years, emails, and phone numbers."""
    scrubbed = re.sub(r"---\s*Page\s*\d+\s*---", " ", raw_text)
    scrubbed = EMAIL_RE.sub(" ", scrubbed)
    scrubbed = LINK_RE.sub(" ", scrubbed)
    # Strip formatted phone numbers (with separators/+()/country code) or 10+ digit phone strings without eating short KPIs
    scrubbed = re.sub(
        r"(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,5}\)[\s.-]?|\d{3,5}[\s.-])\d{3,4}[\s.-]?\d{3,4}\b|\b\d{10,13}\b", " ", scrubbed
    )
    scrubbed = re.sub(r"\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b", " ", scrubbed)
    scrubbed = DATE_RANGE_RE.sub(" ", scrubbed)
    scrubbed = re.sub(r"\b(?:19|20)\d{2}\b", " ", scrubbed)

    patterns = [
        r"\b\d+(?:\.\d+)?%",
        r"(?:₹|\$|€|£)\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:k|m|b|l|cr|lakh|crore|million|billion))?\b",
        r"\b\d+(?:\.\d+)?[xX]\b",
        r"\b\d[\d,]*(?:\.\d+)?[kKmMbB]\+\b",
        r"\b\d[\d,]*(?:\.\d+)?[kKmM]\s+(?:users|requests|rps|req/s|daily|monthly|downloads|views|customers|clients|records|rows|transactions|events)\b",
        r"\b\d+\+\s*(?:users|clients|customers|projects|engineers|developers|members|services|microservices|apis|endpoints|models|deployments|students|countries|reports|pipelines|modules|features|prs)\b",
        r"\b(?:top\s+\d+%?|#\d+|rank(?:ed)?\s*#?\d+|(?:cgpa|gpa)\s*[:of]*\s*\d+(?:\.\d+)?(?:/\d+(?:\.\d+)?)?)\b",
    ]
    found: List[str] = []
    seen: set[str] = set()
    for pat in patterns:
        for match in re.finditer(pat, scrubbed, re.IGNORECASE):
            val = re.sub(r"\s+", " ", match.group(0).strip())
            low = val.lower()
            if val and low not in seen:
                found.append(val)
                seen.add(low)
    return found


def _extract_action_verbs(raw_text: str) -> List[str]:
    found: List[str] = []
    seen: set[str] = set()
    for match in ACTION_VERB_RE.finditer(raw_text):
        word = match.group(1).lower()
        canonical = ACTION_VERB_CANONICAL.get(word, word)
        if canonical not in seen:
            found.append(canonical)
            seen.add(canonical)
    return found


def _extract_target_keywords(
    raw_text: str,
    verified_skills: List[str],
    target_role: str,
    job_description: str,
) -> Tuple[str, str, List[str]]:
    """Determine benchmark keywords from job description, target role, or inferred domain profile."""
    jd = (job_description or "").strip()
    role = (target_role or "").strip()

    if jd and len(jd.split()) >= 5:
        jd_skills = extract_verified_skills(jd, [])
        if len(jd_skills) < 5:
            existing_low = {s.lower() for s in jd_skills}
            for token in re.findall(r"\b[A-Za-z][A-Za-z0-9+#./-]{2,}\b", jd):
                low = token.lower().strip(".,-:/")
                if len(low) < 3 or low in JD_STOPWORDS or low in existing_low:
                    continue
                # Prioritize capitalized or domain-looking words when taxonomy hits are scarce
                if token[0].isupper() or any(ch.isdigit() or ch in "+#" for ch in token):
                    jd_skills.append(token.strip(".,:/"))
                    existing_low.add(low)
                if len(jd_skills) >= 12:
                    break
        if jd_skills:
            return "job_description", role or "Pasted Job Description", jd_skills[:14]

    if role:
        low_role = role.lower()
        for triggers, label, profile_skills in ROLE_KEYWORD_PROFILES:
            if any(re.search(r"(?<!\w)" + re.escape(tr) + r"(?!\w)", low_role) for tr in triggers):
                role_specific = extract_verified_skills(role, [])
                merged = list(dict.fromkeys(role_specific + profile_skills))
                return "target_role", f"{role} ({label})", merged[:12]

        custom_tokens = [
            tok.strip(".,:/")
            for tok in re.findall(r"\b[A-Za-z][A-Za-z0-9+#./-]{2,}\b", role)
            if tok.lower()
            not in {"senior", "junior", "lead", "staff", "principal", "associate", "intern", "and", "the", "for"}
        ]
        baseline = list(
            dict.fromkeys(custom_tokens + verified_skills[:4] + ["Git", "Communication", "Problem Solving"])
        )
        return "target_role", role, baseline[:10]

    # Auto-infer closest role profile from resume skills when no explicit role was supplied
    low_raw = raw_text.lower()
    skill_low_set = {s.lower() for s in verified_skills}
    best_label = "General ATS Competency"
    best_skills: List[str] = []
    best_hits = 0

    for _, label, profile_skills in ROLE_KEYWORD_PROFILES:
        hits = sum(
            1
            for sk in profile_skills
            if sk.lower() in skill_low_set or re.search(r"(?<!\w)" + re.escape(sk.lower()) + r"(?!\w)", low_raw)
        )
        if hits > best_hits:
            best_hits = hits
            best_label = f"{label} (Detected)"
            best_skills = profile_skills

    if best_hits >= 2 and best_skills:
        return "general", best_label, best_skills[:10]

    return (
        "general",
        "General ATS Benchmark",
        ["Skills", "Work Experience", "Education", "Project Management", "Git", "SQL", "Python", "Data Analysis"],
    )


def _category_status(score: int, max_score: int) -> str:
    if max_score <= 0:
        return "needs_work"
    pct = (score / max_score) * 100.0
    if pct >= 80.0:
        return "strong"
    if pct >= 55.0:
        return "good"
    return "needs_work"


def compute_resume_ats_score(
    *,
    raw_text: str,
    extracted: Dict[str, Any],
    target_role: str = "",
    job_description: str = "",
) -> Dict[str, Any]:
    """Compute a deterministic 0-100 ATS compatibility score, 5-part breakdown, checks, keyword audit & tips."""
    clean_body = re.sub(r"---\s*Page\s*\d+\s*---", "\n", raw_text or "").strip()
    words = [w for w in re.split(r"\s+", clean_body) if w]
    word_count = len(words)
    estimated_pages = max(1, (word_count + 499) // 500) if word_count else 1
    non_empty_lines = [ln.strip() for ln in clean_body.splitlines() if ln.strip()]

    # ── 1. Contact & Profile (15 pts max) ─────────────────────────────────────
    candidate_name = str(extracted.get("candidate_name") or "").strip()
    has_name = bool(candidate_name) and candidate_name.lower() not in {"candidate profile", "unknown", "n/a", "none"}

    raw_email_match = EMAIL_RE.search(clean_body)
    email = str(extracted.get("email") or "").strip() or (raw_email_match.group(0) if raw_email_match else "")
    has_email = bool(EMAIL_RE.search(email))

    phone = _has_valid_phone(clean_body, str(extracted.get("phone") or ""))
    has_phone = bool(phone)

    links = [m.group(0) for m in LINK_RE.finditer(clean_body)]
    has_links = len(links) > 0

    sections_present = {name: bool(pat.search(clean_body)) for name, pat in SECTION_PATTERNS.items()}
    has_summary_content = sections_present["summary"] or (word_count >= 120 and len(non_empty_lines) >= 5)

    contact_score = (
        (3 if has_name else 0)
        + (4 if has_email else 0)
        + (4 if has_phone else 0)
        + (2 if has_links else 0)
        + (2 if has_summary_content else 0)
    )
    contact_missing = []
    if not has_name:
        contact_missing.append("clear full name header")
    if not has_email:
        contact_missing.append("email address")
    if not has_phone:
        contact_missing.append("phone number")
    if not has_links:
        contact_missing.append("LinkedIn/GitHub link")
    if not has_summary_content:
        contact_missing.append("professional summary")

    contact_feedback = (
        "All core contact details, links, and profile summary detected."
        if not contact_missing
        else f"Missing or incomplete: {', '.join(contact_missing[:3])}."
    )

    # ── 2. Structure & Formatting (20 pts max) ────────────────────────────────
    exp_list = [
        e
        for e in (extracted.get("experience") or [])
        if isinstance(e, dict) and any(str(v).strip() for v in e.values())
    ]
    edu_list = [
        e for e in (extracted.get("education") or []) if isinstance(e, dict) and any(str(v).strip() for v in e.values())
    ]

    has_edu_section = sections_present["education"] or len(edu_list) >= 1 or bool(DEGREE_RE.search(clean_body))
    has_skills_section = sections_present["skills"]
    has_bonus_section = (
        sections_present["summary"] or sections_present["projects"] or sections_present["certifications"]
    )

    if sections_present["experience"]:
        exp_heading_pts = 4
    elif sections_present["projects"] or len(exp_list) >= 1:
        exp_heading_pts = 2
    else:
        exp_heading_pts = 0

    edu_heading_pts = 4 if sections_present["education"] else (2 if has_edu_section else 0)
    skills_heading_pts = 4 if has_skills_section else 0
    bonus_section_pts = 2 if has_bonus_section else 0

    if 250 <= word_count <= 1200:
        length_pts = 4
        length_ok = True
        length_detail = f"{word_count} words (~{estimated_pages} pg) — ideal ATS depth"
    elif (120 <= word_count < 250) or (1200 < word_count <= 1800):
        length_pts = 2
        length_ok = False
        length_detail = (
            f"{word_count} words — slightly short (target 250–1,000 words)"
            if word_count < 250
            else f"{word_count} words — consider trimming below 1,200 words"
        )
    else:
        length_pts = 1 if word_count >= 40 else 0
        length_ok = False
        length_detail = (
            f"{word_count} words — too brief for strong ATS ranking"
            if word_count < 120
            else f"{word_count} words — overly dense; summarize older roles"
        )

    bullet_count = len(BULLET_LINE_RE.findall(clean_body))
    if bullet_count >= 3 or len(non_empty_lines) >= 12:
        scannability_pts = 2
    elif len(non_empty_lines) >= 6:
        scannability_pts = 1
    else:
        scannability_pts = 0

    structure_score = (
        exp_heading_pts + edu_heading_pts + skills_heading_pts + bonus_section_pts + length_pts + scannability_pts
    )
    missing_sections = []
    if not sections_present["experience"]:
        missing_sections.append("Work Experience")
    if not sections_present["skills"]:
        missing_sections.append("Skills")
    if not sections_present["education"]:
        missing_sections.append("Education")
    if not sections_present["summary"] and not sections_present["projects"]:
        missing_sections.append("Summary or Projects")

    structure_feedback = (
        f"Clean standard sections detected ({word_count} words, {bullet_count} structured bullet points)."
        if not missing_sections and length_ok
        else (f"Add clear headings for: {', '.join(missing_sections[:3])}." if missing_sections else length_detail)
    )

    # ── 3. Skills & Role Keywords (25 pts max) ────────────────────────────────
    verified_skills = extract_verified_skills(clean_body, extracted.get("skills"))
    n_skills = len(verified_skills)
    distinct_categories = {SKILL_CATEGORY_MAP.get(sk, "other") for sk in verified_skills}

    if n_skills >= 10:
        skill_breadth_pts = 12
    elif n_skills >= 6:
        skill_breadth_pts = 9
    elif n_skills >= 3:
        skill_breadth_pts = 6
    elif n_skills >= 1:
        skill_breadth_pts = 3
    else:
        skill_breadth_pts = 0

    if n_skills >= 5 and len(distinct_categories) >= 2:
        diversity_pts = 3
    elif n_skills >= 3:
        diversity_pts = 2
    elif n_skills >= 1:
        diversity_pts = 1
    else:
        diversity_pts = 0

    audit_source, benchmark_label, expected_keywords = _extract_target_keywords(
        clean_body, verified_skills, target_role, job_description
    )
    low_clean = clean_body.lower()
    skill_lows = {s.lower() for s in verified_skills}

    matched_keywords: List[str] = []
    missing_keywords: List[str] = []
    for kw in expected_keywords:
        kw_low = kw.lower()
        is_hit = kw_low in skill_lows or bool(re.search(r"(?<!\w)" + re.escape(kw_low) + r"(?!\w)", low_clean))
        if is_hit:
            matched_keywords.append(kw)
        else:
            missing_keywords.append(kw)

    denom = max(1, min(len(expected_keywords), 10 if audit_source == "job_description" else 8))
    match_ratio = min(1.0, len(matched_keywords) / denom) if expected_keywords else 0.0
    if audit_source == "general":
        keyword_match_pts = min(9, round(match_ratio * 9))
        if n_skills >= 8 and keyword_match_pts < 7:
            keyword_match_pts = 7
    else:
        keyword_match_pts = round(match_ratio * 10)

    match_rate = round((len(matched_keywords) / len(expected_keywords)) * 100) if expected_keywords else 0
    skills_score = skill_breadth_pts + diversity_pts + keyword_match_pts

    skills_feedback = (
        f"{n_skills} verified skills detected; {len(matched_keywords)}/{len(expected_keywords)} {benchmark_label} keywords matched."
        if expected_keywords
        else f"{n_skills} verified skills identified across your resume."
    )

    # ── 4. Work Experience & Quantified Impact (25 pts max) ───────────────────
    n_exp = len(exp_list)
    if n_exp >= 2:
        exp_depth_pts = 8
    elif n_exp == 1:
        exp_depth_pts = 7 if sections_present["projects"] else 5
    elif sections_present["projects"] and word_count >= 60:
        exp_depth_pts = 4
    else:
        exp_depth_pts = 0

    date_ranges = DATE_RANGE_RE.findall(clean_body)
    single_years = re.findall(r"\b(?:19|20)\d{2}\b", clean_body)
    if date_ranges or re.search(r"\b\d+\+?\s+years?\s+(?:of\s+)?experience\b", low_clean):
        timeline_pts = 5
    elif len(set(single_years)) >= 2:
        timeline_pts = 3
    elif len(single_years) >= 1:
        timeline_pts = 1
    else:
        timeline_pts = 0

    action_verbs_found = _extract_action_verbs(clean_body)
    n_verbs = len(action_verbs_found)
    if n_verbs >= 6:
        verbs_pts = 6
    elif n_verbs >= 3:
        verbs_pts = 4
    elif n_verbs >= 1:
        verbs_pts = 2
    else:
        verbs_pts = 0

    metrics_found = _extract_quantified_metrics(clean_body)
    n_metrics = len(metrics_found)
    if n_metrics >= 4:
        metrics_pts = 6
    elif n_metrics >= 2:
        metrics_pts = 4
    elif n_metrics >= 1:
        metrics_pts = 2
    else:
        metrics_pts = 0

    experience_score = exp_depth_pts + timeline_pts + verbs_pts + metrics_pts
    exp_notes = []
    if n_exp == 0 and not sections_present["projects"]:
        exp_notes.append("no structured work/project roles parsed")
    if timeline_pts < 3:
        exp_notes.append("missing clear date ranges")
    if n_verbs < 3:
        exp_notes.append("use more strong action verbs")
    if n_metrics < 2:
        exp_notes.append("quantify outcomes with numbers/%")
    experience_feedback = (
        f"Strong execution history: {n_verbs} action verbs and {n_metrics} measurable metrics detected."
        if not exp_notes
        else f"To strengthen impact: {', '.join(exp_notes[:3])}."
    )

    # ── 5. Education, Certifications & Readability (15 pts max) ───────────────
    degree_hits = DEGREE_RE.findall(clean_body)
    has_edu_year_or_inst = bool(
        (
            edu_list
            and any(
                str(e.get("year") or "").strip()
                or (str(e.get("institution") or "").strip() not in {"", "Extracted from Resume"})
                for e in edu_list
            )
        )
        or (degree_hits and re.search(r"\b(?:19|20)\d{2}\b", clean_body))
    )
    if edu_list or degree_hits:
        edu_pts = 8 if has_edu_year_or_inst else 5
    else:
        edu_pts = 0

    cert_hits = CERT_OR_PROJECT_RE.findall(clean_body)
    unique_cert_markers = (
        len({c.lower() for c in cert_hits})
        + (1 if sections_present["certifications"] else 0)
        + (1 if sections_present["projects"] else 0)
    )
    if unique_cert_markers >= 2:
        cert_pts = 4
    elif unique_cert_markers == 1:
        cert_pts = 2
    else:
        cert_pts = 0

    alpha_chars = sum(1 for ch in clean_body if ch.isalpha())
    upper_chars = sum(1 for ch in clean_body if ch.isupper())
    upper_ratio = (upper_chars / alpha_chars) if alpha_chars else 0.0
    if word_count >= 50 and upper_ratio < 0.72:
        readability_pts = 3
    elif word_count >= 15:
        readability_pts = 2
    else:
        readability_pts = 1

    education_score = edu_pts + cert_pts + readability_pts
    edu_feedback = (
        "Academic credentials, additional proof points, and clean text formatting verified."
        if edu_pts >= 8 and cert_pts >= 2
        else (
            "Add your graduation year, institution, or relevant certifications to maximize credential score."
            if edu_pts < 8 or cert_pts < 2
            else "Clean formatting; add certifications or standout projects to stand out."
        )
    )

    # ── Exact Sum Breakdown & Grade ───────────────────────────────────────────
    breakdown = [
        {
            "key": "contact",
            "label": "Contact & Profile",
            "score": contact_score,
            "max_score": 15,
            "percentage": round((contact_score / 15) * 100),
            "status": _category_status(contact_score, 15),
            "feedback": contact_feedback,
        },
        {
            "key": "structure",
            "label": "Structure & Formatting",
            "score": structure_score,
            "max_score": 20,
            "percentage": round((structure_score / 20) * 100),
            "status": _category_status(structure_score, 20),
            "feedback": structure_feedback,
        },
        {
            "key": "skills",
            "label": "Skills & Role Keywords",
            "score": skills_score,
            "max_score": 25,
            "percentage": round((skills_score / 25) * 100),
            "status": _category_status(skills_score, 25),
            "feedback": skills_feedback,
        },
        {
            "key": "experience",
            "label": "Experience & Impact",
            "score": experience_score,
            "max_score": 25,
            "percentage": round((experience_score / 25) * 100),
            "status": _category_status(experience_score, 25),
            "feedback": experience_feedback,
        },
        {
            "key": "education",
            "label": "Education & Credentials",
            "score": education_score,
            "max_score": 15,
            "percentage": round((education_score / 15) * 100),
            "status": _category_status(education_score, 15),
            "feedback": edu_feedback,
        },
    ]

    total_score = sum(item["score"] for item in breakdown)
    max_score = sum(item["max_score"] for item in breakdown)

    if total_score >= 85:
        grade = "Excellent"
        band = "excellent"
        verdict = "ATS-ready resume with strong structure, role keyword coverage, and measurable impact."
    elif total_score >= 70:
        grade = "Good"
        band = "good"
        verdict = "Competitive ATS score with clear sections; targeted metrics or role keywords can push this past 85."
    elif total_score >= 50:
        grade = "Fair"
        band = "fair"
        verdict = (
            "Moderate ATS compatibility. Strengthen missing sections, measurable results, and role-specific keywords."
        )
    else:
        grade = "Needs Work"
        band = "needs_work"
        verdict = "Low ATS readiness. Add standard headings, verifiable skills, experience dates, and quantified achievements."

    # ── Structure & Hygiene Checklist (10 checks) ─────────────────────────────
    structure_checks = [
        {
            "key": "email",
            "label": "Email Address",
            "passed": has_email,
            "detail": email if has_email else "No valid email found",
        },
        {
            "key": "phone",
            "label": "Phone Number",
            "passed": has_phone,
            "detail": phone if has_phone else "No phone number detected",
        },
        {
            "key": "links",
            "label": "LinkedIn / Portfolio",
            "passed": has_links,
            "detail": f"{len(links)} profile link(s) detected" if has_links else "Add LinkedIn or GitHub URL",
        },
        {
            "key": "summary_section",
            "label": "Summary / Profile",
            "passed": has_summary_content,
            "detail": "Executive summary detected" if has_summary_content else "Add a concise 2–3 line career summary",
        },
        {
            "key": "experience_section",
            "label": "Experience Section",
            "passed": sections_present["experience"] or n_exp >= 1,
            "detail": f"{max(n_exp, 1 if sections_present['experience'] else 0)} role(s)/section found"
            if (sections_present["experience"] or n_exp >= 1)
            else "Missing Work Experience heading",
        },
        {
            "key": "skills_section",
            "label": "Skills Section",
            "passed": has_skills_section,
            "detail": f"{n_skills} skills parsed" if has_skills_section else "Add a dedicated Skills heading",
        },
        {
            "key": "education_section",
            "label": "Education Section",
            "passed": has_edu_section,
            "detail": "Academic credential found" if has_edu_section else "Add degree & institution details",
        },
        {
            "key": "action_verbs",
            "label": "Strong Action Verbs",
            "passed": n_verbs >= 3,
            "detail": f"{n_verbs} distinct action verb(s) found",
        },
        {
            "key": "quantified_metrics",
            "label": "Quantified Metrics",
            "passed": n_metrics >= 2,
            "detail": f"{n_metrics} measurable KPI(s) detected"
            if n_metrics
            else "Add %, revenue, time, or scale impact",
        },
        {"key": "length", "label": "Optimal Word Count", "passed": length_ok, "detail": length_detail},
    ]

    # ── Prioritized Recommendations ───────────────────────────────────────────
    recommendations: List[Dict[str, Any]] = []
    if n_metrics < 2:
        recommendations.append(
            {
                "priority": "high",
                "category": "Experience & Impact",
                "title": "Quantify achievements with concrete metrics",
                "detail": "Include measurable numbers such as percentage improvements (e.g. 'Reduced API latency by 42%'), team/user scale, or budget impact.",
                "potential_gain": 6 - metrics_pts,
            }
        )
    if missing_keywords and audit_source != "general":
        recommendations.append(
            {
                "priority": "high",
                "category": "Skills & Role Keywords",
                "title": f"Incorporate missing {benchmark_label} keywords",
                "detail": f"Consider weaving relevant skills naturally into your experience bullets and skills list: {', '.join(missing_keywords[:6])}.",
                "potential_gain": max(2, 10 - keyword_match_pts),
            }
        )
    elif audit_source == "general":
        recommendations.append(
            {
                "priority": "medium",
                "category": "Skills & Role Keywords",
                "title": "Specify a Target Role or Job Description",
                "detail": "Enter a Target Role or paste a Job Description before analyzing to unlock tailored keyword-gap scoring.",
                "potential_gain": max(1, 10 - keyword_match_pts),
            }
        )
    if missing_sections:
        recommendations.append(
            {
                "priority": "high" if len(missing_sections) >= 2 else "medium",
                "category": "Structure & Formatting",
                "title": "Use standard ATS section headings",
                "detail": f"Label sections clearly using standard headings such as: {', '.join(missing_sections)}.",
                "potential_gain": min(8, 20 - structure_score),
            }
        )
    if timeline_pts < 5:
        recommendations.append(
            {
                "priority": "medium",
                "category": "Experience & Impact",
                "title": "Include clear employment date ranges",
                "detail": "Format role timelines consistently (e.g. 'Jan 2022 – Present') so ATS parsers calculate tenure accurately.",
                "potential_gain": 5 - timeline_pts,
            }
        )
    if n_verbs < 6:
        recommendations.append(
            {
                "priority": "medium" if n_verbs < 3 else "low",
                "category": "Experience & Impact",
                "title": "Start bullets with strong action verbs",
                "detail": "Lead bullet points with ownership verbs like Architected, Engineered, Reduced, Scaled, Launched, or Automated.",
                "potential_gain": 6 - verbs_pts,
            }
        )
    if not has_links or not has_email or not has_phone:
        recommendations.append(
            {
                "priority": "high" if (not has_email or not has_phone) else "low",
                "category": "Contact & Profile",
                "title": "Complete header contact details & links",
                "detail": f"Ensure your header contains: {', '.join(contact_missing[:3])}.",
                "potential_gain": 15 - contact_score,
            }
        )
    if not length_ok:
        recommendations.append(
            {
                "priority": "medium",
                "category": "Structure & Formatting",
                "title": "Optimize overall resume word density",
                "detail": length_detail,
                "potential_gain": 4 - length_pts,
            }
        )

    # Keep only actionable items with positive potential gain, sorted highest gain first
    recommendations = [r for r in recommendations if r["potential_gain"] > 0]
    priority_rank = {"high": 0, "medium": 1, "low": 2}
    recommendations.sort(key=lambda r: (priority_rank.get(r["priority"], 2), -r["potential_gain"]))

    return {
        "score": total_score,
        "max_score": max_score,
        "grade": grade,
        "band": band,
        "target_role": target_role.strip() or None,
        "benchmark_label": benchmark_label,
        "summary": verdict,
        "word_count": word_count,
        "estimated_pages": estimated_pages,
        "links_found": links[:5],
        "breakdown": breakdown,
        "structure_checks": structure_checks,
        "keyword_audit": {
            "matched": matched_keywords,
            "missing": missing_keywords[:12],
            "match_rate": match_rate,
            "source": audit_source,
        },
        "metrics_found": metrics_found[:10],
        "action_verbs_found": action_verbs_found[:15],
        "recommendations": recommendations[:6],
    }
