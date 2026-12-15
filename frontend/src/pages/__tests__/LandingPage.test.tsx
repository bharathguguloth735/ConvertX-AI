import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import LandingPage from '../LandingPage';

// Mock react-i18next
vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: any) => {
      if (key === 'faqs' && options?.returnObjects) {
        return [
          { q: 'What is ConvertXAI?', a: 'An all-in-one platform.' },
          { q: 'Hidden costs?', a: 'No, it is free.' },
        ];
      }
      if (typeof options === 'string') return options;
      if (options?.defaultValue) return options.defaultValue;
      return key;
    },
    i18n: { language: 'en', changeLanguage: vi.fn() },
  }),
}));

// Mock framer-motion to avoid animation issues
vi.mock('framer-motion', () => {
  const stripMotionProps = (props: any) => {
    const {
      whileHover,
      whileTap,
      whileInView,
      initial,
      animate,
      exit,
      transition,
      viewport,
      variants,
      ...domProps
    } = props;
    return domProps;
  };

  return {
    motion: {
      div: (props: any) => <div {...stripMotionProps(props)} />,
      section: (props: any) => <section {...stripMotionProps(props)} />,
      h2: (props: any) => <h2 {...stripMotionProps(props)} />,
      p: (props: any) => <p {...stripMotionProps(props)} />,
      span: (props: any) => <span {...stripMotionProps(props)} />,
      a: (props: any) => <a {...stripMotionProps(props)} />,
      button: (props: any) => <button {...stripMotionProps(props)} />,
    },
    AnimatePresence: ({ children }: any) => <>{children}</>,
    useInView: () => true,
    useScroll: () => ({ scrollYProgress: { get: () => 0 } }),
    useTransform: () => 0,
    useMotionValue: () => ({ get: () => 0, set: () => {} }),
  };
});

// Mock lucide-react icons to simple spans
vi.mock('lucide-react', () => {
  const iconMock = (name: string) => (props: any) => <span data-testid={`icon-${name}`} {...props} />;
  return {
    FileText: iconMock('FileText'),
    Brain: iconMock('Brain'),
    ArrowRight: iconMock('ArrowRight'),
    Sparkles: iconMock('Sparkles'),
    Search: iconMock('Search'),
    X: iconMock('X'),
    RotateCcw: iconMock('RotateCcw'),
    ChevronDown: iconMock('ChevronDown'),
    Zap: iconMock('Zap'),
    ShieldCheck: iconMock('ShieldCheck'),
    Flame: iconMock('Flame'),
    Camera: iconMock('Camera'),
    Layers: iconMock('Layers'),
    Minimize2: iconMock('Minimize2'),
    Share2: iconMock('Share2'),
    GraduationCap: iconMock('GraduationCap'),
    Video: iconMock('Video'),
    Rocket: iconMock('Rocket'),
    Lock: iconMock('Lock'),
    LockKeyhole: iconMock('LockKeyhole'),
    Hourglass: iconMock('Hourglass'),
    UserCheck: iconMock('UserCheck'),
    BadgeCheck: iconMock('BadgeCheck'),
    Clock: iconMock('Clock'),
    CheckCircle2: iconMock('CheckCircle2'),
    Languages: iconMock('Languages'),
    Target: iconMock('Target'),
  };
});

describe('LandingPage Component', () => {
  beforeAll(() => {
    // Ensure window.matchMedia is available in jsdom environment for useMobileDetect hook
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  const renderLandingPage = () => {
    return render(
      <BrowserRouter>
        <LandingPage />
      </BrowserRouter>
    );
  };

  it('renders landing page without crashing (smoke test)', () => {
    const { container } = renderLandingPage();
    expect(container).toBeInTheDocument();
    expect(container.querySelector('.min-h-screen')).toBeInTheDocument();
  });

  it('renders the hero section with key heading text', () => {
    renderLandingPage();
    const heroHeading = screen.getByRole('heading', { level: 1 });
    expect(heroHeading).toBeInTheDocument();
    // Key text matches either translation key or fallback words
    expect(heroHeading.textContent).toMatch(/(heroTitle|Workspace|Convert|Perfect)/i);

    const prefixLine = heroHeading.firstElementChild as HTMLElement;
    const suffixLine = heroHeading.lastElementChild as HTMLElement;
    expect(prefixLine.className).toContain('block whitespace-nowrap');
    expect(suffixLine.className).toContain('block whitespace-nowrap');
  });

  it('renders at least one tool card/link in the tools grid', () => {
    const { container } = renderLandingPage();
    const toolCards = container.querySelectorAll('.tool-card');
    expect(toolCards.length).toBeGreaterThan(0);

    // Verify presence of tool action indicators
    const openLabels = screen.getAllByText(/(common\.open|Open)/i);
    expect(openLabels.length).toBeGreaterThan(0);
  });

  it('renders the Fast Tools studio section with quick action buttons', () => {
    renderLandingPage();
    const fastToolsHeading = screen.getByRole('heading', { name: /(fastToolsTitle|Fast Tools)/i });
    expect(fastToolsHeading).toBeInTheDocument();
    expect(screen.getByText(/(fastToolsSubtitle|Launch your most-used PDF)/i)).toBeInTheDocument();

    // Verify quick action buttons exist (e.g. Scan Doc, Merge, Compress, etc.)
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBeGreaterThan(0);
  });

  it('renders the AI Intelligence section heading and features', () => {
    renderLandingPage();
    // Heading with "AI" and "Intelligence"
    const aiHeading = screen.getByRole('heading', { name: /AI.*(aiIntelligence|Intelligence)/i });
    expect(aiHeading).toBeInTheDocument();

    // Verify AI cards or actions exist
    const tryToolButtons = screen.getAllByText(/(tryTool|Try Tool)/i);
    expect(tryToolButtons.length).toBeGreaterThan(0);
  });

  it('renders the How It Works section with 3 compact horizontal steps', () => {
    renderLandingPage();
    const howItWorksHeading = screen.getByRole('heading', { name: /How It.*(howItWorks|Works)/i });
    expect(howItWorksHeading).toBeInTheDocument();

    // Horizontal strip on mobile & compact 3-column row on tablet/desktop
    const stepsGrid = screen.getByTestId('how-it-works-grid');
    expect(stepsGrid.className).toContain('flex');
    expect(stepsGrid.className).toContain('overflow-x-auto');
    expect(stepsGrid.className).toContain('md:grid');
    expect(stepsGrid.className).toContain('md:grid-cols-3');
    expect(stepsGrid.className).toContain('lg:gap-6');
    expect(stepsGrid.parentElement?.className).toContain('max-w-5xl');
    expect(stepsGrid.parentElement?.className).toContain('lg:max-w-6xl');

    // Step images or titles are rendered with PC-only size increases
    const stepImages = screen.getAllByRole('img');
    expect(stepImages.length).toBeGreaterThanOrEqual(3);
    const firstStepImageBox = stepImages[0].parentElement;
    expect(firstStepImageBox?.className).toContain('h-28');
    expect(firstStepImageBox?.className).toContain('sm:h-32');
    expect(firstStepImageBox?.className).toContain('lg:h-44');
  });

  it('renders the FAQ section heading and items', () => {
    renderLandingPage();
    const faqHeading = screen.getByRole('heading', { name: /Frequently Asked.*(faqTitle|Questions)/i });
    expect(faqHeading).toBeInTheDocument();

    // Verify mocked FAQs are present with compact question typography
    const firstFaqQuestion = screen.getByText('What is ConvertXAI?');
    expect(firstFaqQuestion).toBeInTheDocument();
    expect(firstFaqQuestion.closest('button')?.className).toContain('text-[13px]');
    expect(firstFaqQuestion.closest('button')?.className).toContain('sm:text-[15px]');
    expect(screen.getByText('Hidden costs?')).toBeInTheDocument();
  });

  it('allows expanding an FAQ item when clicked', () => {
    renderLandingPage();
    const faqQuestion = screen.getByText('What is ConvertXAI?');
    fireEvent.click(faqQuestion);

    // Answer should be visible
    expect(screen.getByText('An all-in-one platform.')).toBeInTheDocument();
  });

  it('verifies CTA and navigation buttons exist on the page', () => {
    renderLandingPage();
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBeGreaterThan(0);

    // Verify presence of category navigation / action triggers
    const allCategoryButton = document.getElementById('cat-btn-all');
    expect(allCategoryButton).toBeInTheDocument();
  });

  it('does not show upfront Pro badges directly on tool cards even for Pro tools', async () => {
    const { useMaintenanceStore } = await import('@/store/maintenanceStore');
    useMaintenanceStore.setState({
      tools: {
        'pdf-compare': {
          id: 'pdf-compare',
          name: 'Compare PDF',
          category: 'pdf',
          enabled: true,
          min_plan: 'pro',
          maintenance_mode: false,
        },
        'batch-converter': {
          id: 'batch-converter',
          name: 'Batch File Converter',
          category: 'pdf',
          enabled: true,
          min_plan: 'pro',
          maintenance_mode: false,
        },
      },
    });

    const { container } = renderLandingPage();
    const cards = Array.from(container.querySelectorAll('.tool-card'));
    expect(cards.length).toBeGreaterThan(0);
    cards.forEach((card) => {
      const badgeTexts = Array.from(card.querySelectorAll('span')).map((el) => el.textContent?.trim());
      expect(badgeTexts).not.toContain('Pro');
      expect(badgeTexts).not.toContain('Student');
      expect(badgeTexts).not.toContain('Enterprise');
    });
  });

  it('shows curated Top 16 tools excluding Fast Tools duplicates and renders "Show All 50+ Tools" CTA on PC viewports', () => {
    const { container } = renderLandingPage();
    const gridCards = Array.from(container.querySelectorAll('#tools-grid-section .tool-card'));
    expect(gridCards).toHaveLength(16);

    const gridTitles = gridCards.map((card) => card.querySelector('h3')?.textContent?.trim());
    for (const fastToolDuplicateTitle of [
      'Merge PDF',
      'Compress PDF',
      'Scan to PDF',
      'Ask Your Document',
      'Social Media Downloader',
      'Exam Photo & Signature',
      'Images to PDF',
      'Video Merger',
    ]) {
      expect(gridTitles).not.toContain(fastToolDuplicateTitle);
    }

    const quickDeck = document.getElementById('quick-studio-deck');
    expect(quickDeck).toHaveTextContent('Scan Doc');
    expect(quickDeck).toHaveTextContent('Merge');
    expect(quickDeck).toHaveTextContent('Social Saver');
    expect(quickDeck).toHaveTextContent('Format Exam');
    expect(screen.queryByText(/Scan documents with camera, merge PDFs/i)).not.toBeInTheDocument();
    expect(document.getElementById('fast-tools-explore-btn')).not.toBeInTheDocument();
    expect(quickDeck?.querySelector('h2 [data-testid="icon-Rocket"]')).toBeInTheDocument();
    expect(quickDeck?.querySelector('h2 [data-testid="icon-Sparkles"]')).not.toBeInTheDocument();

    const pdfCategoryBtn = document.getElementById('cat-btn-pdf');
    expect(pdfCategoryBtn).toBeInTheDocument();
    fireEvent.click(pdfCategoryBtn!);
    expect(container.querySelectorAll('.tool-card').length).toBeGreaterThan(16);

    const allCategoryBtn = document.getElementById('cat-btn-all');
    fireEvent.click(allCategoryBtn!);
    expect(container.querySelectorAll('.tool-card')).toHaveLength(16);

    const showAllBtn = document.getElementById('show-all-tools-btn');
    expect(showAllBtn).toBeInTheDocument();
    expect(showAllBtn).toHaveTextContent(/Show All 50\+ Tools/i);

    fireEvent.click(showAllBtn!);
    expect(window.location.pathname).toBe('/tools');
    window.history.pushState({}, '', '/');
  });

  it('renders expanded AI tools, Platform Overview metrics/suites, Security pillars, and Pricing/Tools CTAs', () => {
    renderLandingPage();

    expect(screen.getByText(/Resume & CV AI \(ATS Score\)/i)).toBeInTheDocument();
    expect(screen.getByText(/AI Document Translator/i)).toBeInTheDocument();
    expect(screen.queryByText(/Document Summarizer/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/AI Summarizer/i)).not.toBeInTheDocument();

    const platformOverview = screen.getByTestId('landing-platform-overview');
    expect(platformOverview).toHaveTextContent('50+');
    expect(platformOverview).toHaveTextContent('20 Credits');
    expect(platformOverview).toHaveTextContent('₹99 / month');
    expect(platformOverview).toHaveTextContent('30+ Formats');
    expect(platformOverview).toHaveTextContent('Multi-Format Engine');
    expect(platformOverview).not.toHaveTextContent('Auto-Cleanup Privacy');
    expect(platformOverview).toHaveTextContent('PDF & Document Studio');
    expect(platformOverview).toHaveTextContent('AI Career & Research');
    expect(platformOverview).toHaveTextContent('Exam & Image Utilities');
    expect(platformOverview).toHaveTextContent('Media & Batch Processing');

    const faqSection = screen.getByTestId('landing-faq-section');
    const securitySection = screen.getByTestId('landing-security-section');
    expect(faqSection.compareDocumentPosition(securitySection) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(securitySection).toHaveTextContent('How We Keep Your Files & Account Safe');
    expect(securitySection).toHaveTextContent('Encrypted Uploads & File Checks');
    expect(securitySection).toHaveTextContent('2-Hour Guest Auto-Cleanup');
    expect(securitySection).toHaveTextContent('Private Accounts & Team Roles');
    expect(securitySection).toHaveTextContent('Safe Links & Trusted Checkout');
    expect(securitySection).toHaveTextContent(/Locked HTTPS\/TLS transfers/i);
    expect(securitySection).toHaveTextContent(/auto-delete after 2 hours/i);
    expect(securitySection).toHaveTextContent(/lockout protection/i);
    expect(securitySection).toHaveTextContent(/zero redirects/i);
    const securityGrid = screen.getByTestId('landing-security-grid');
    expect(securityGrid).toHaveClass('grid-cols-2', 'lg:grid-cols-4');
    expect(securityGrid).not.toHaveClass('grid-cols-1');
    expect(securitySection).toHaveTextContent('₹99/month');
    expect(screen.queryByText('Simple Privacy & Safety Promise')).not.toBeInTheDocument();
    expect(screen.queryByTestId('landing-post-faq-safe-section')).not.toBeInTheDocument();

    const ctaBanner = screen.getByTestId('landing-cta-banner');
    expect(ctaBanner).toHaveClass('flex-col', 'lg:flex-row');
    const ctaActions = screen.getByTestId('landing-cta-actions');
    expect(ctaActions).toHaveClass('grid-cols-1', 'sm:grid-cols-2', 'lg:flex', 'w-full', 'lg:w-auto');

    const toolsCta = screen.getByRole('button', { name: /Explore All Tools/i });
    const pricingCta = screen.getByRole('button', { name: /View Plans & Pricing/i });
    expect(toolsCta).toHaveClass('w-full', 'lg:w-auto', 'justify-center');
    expect(pricingCta).toHaveClass('w-full', 'lg:w-auto', 'justify-center');

    fireEvent.click(pricingCta);
    expect(window.location.pathname).toBe('/pricing');
    window.history.pushState({}, '', '/');
  });
});
