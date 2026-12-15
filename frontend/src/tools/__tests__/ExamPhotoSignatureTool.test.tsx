import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import ExamPhotoSignatureTool from '../image/ExamPhotoSignatureTool';
import { StudentProgramModal } from '@/components/student/StudentProgramModal';
import { StudentBanner } from '@/components/subscription/StudentBanner';
import { SubscriptionDownloadGate } from '@/components/SubscriptionDownloadGate';

vi.mock('@/api/client', () => ({
  default: {
    post: vi.fn(),
  },
  getUserFriendlyErrorMessage: (err: any) =>
    err?.response?.data?.detail || err?.response?.data?.message || err?.message || 'Processing failed',
}));

vi.mock('react-hot-toast', () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, fallback?: string) => (typeof fallback === 'string' ? fallback : key),
  }),
}));

describe('ExamPhotoSignatureTool Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => 'blob:preview');
    } else {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview');
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    } else {
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => { });
    }
  });

  const renderComponent = () =>
    render(
      <BrowserRouter>
        <ExamPhotoSignatureTool />
      </BrowserRouter>
    );

  it('renders exam categories including Central Exams and State Exams', () => {
    renderComponent();
    expect(screen.getByText(/Signature Studio/i)).toBeDefined();
    expect(screen.getByText(/Central Exams/i)).toBeDefined();
    expect(screen.getByText(/Banking Exams/i)).toBeDefined();
  });

  it('navigates to specific exams list upon category selection', async () => {
    renderComponent();
    const centralCategory = screen.getByText(/Central Exams/i);
    fireEvent.click(centralCategory);

    await waitFor(() => {
      expect(screen.getAllByText(/UPSC CSE\/NDA\/CDS/i).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/SSC CGL\/MTS\/CHSL/i).length).toBeGreaterThan(0);
    });
  });

  it('renders single-line exam boards pill and concise descriptions for mobile and desktop', () => {
    renderComponent();
    expect(screen.getByText('Back to Image Tools')).toBeInTheDocument();
    const pill = screen.getByTestId('exam-boards-pill');
    expect(pill).toHaveTextContent('UPSC • SSC • IBPS • GATE • Passport');
    expect(pill.className).toContain('whitespace-nowrap');
    expect(pill.className).toContain('inline-flex items-center justify-center');
    const icon = pill.querySelector('svg');
    expect(icon?.getAttribute('class')).toContain('shrink-0');

    const subtitle = screen.getByTestId('exam-hero-subtitle');
    expect(subtitle).toHaveTextContent('Resize photos and signatures to exact pixel, DPI, and KB limits.');
    expect(subtitle.className).toContain('whitespace-nowrap');
    expect(subtitle.className).toContain('text-[clamp(0.6125rem,2.75vw,1rem)]');
    const heroHeading = screen.getByRole('heading', { level: 1 });
    expect(heroHeading.className).toContain('whitespace-nowrap');
    expect(heroHeading.className).toContain('text-[clamp(1.1875rem,5.75vw,3rem)]');
    const examBoardsHeading = screen.getByText('Exam Boards & Portals');
    expect(examBoardsHeading).toBeInTheDocument();
    expect(examBoardsHeading.className).toContain('text-base');
    expect(examBoardsHeading.className).toContain('sm:text-lg');
    expect(screen.getByText('Select a category to view exact size rules.')).toBeInTheDocument();
  });

  it('selects exam preset and opens resizer canvas', async () => {
    renderComponent();
    fireEvent.click(screen.getByText(/Central Exams/i));

    await waitFor(() => {
      expect(screen.getAllByText(/UPSC CSE\/NDA\/CDS/i).length).toBeGreaterThan(0);
    });

    const useThisBtn = screen.getAllByRole('button', { name: /Use This/i })[0];
    fireEvent.click(useThisBtn);

    await waitFor(() => {
      expect(screen.getByText(/Click or drag image here/i)).toBeDefined();
      expect(screen.getByText(/Strict Resizer/i)).toBeDefined();
    });
  });

  it('keeps Exam Photo & Signature preset cards, specs, and headers responsive across mobile and tablet without mid-word breaks', async () => {
    renderComponent();
    fireEvent.click(screen.getByText(/Judiciary Exams/i));

    // Exam list renders side-by-side doc type toggle inside vertical header and single-column mobile & tablet card grid below lg (<1024px)
    const cardHeading = await screen.findAllByText('HC Civil Judge/Munsiff');
    expect(cardHeading.length).toBeGreaterThan(0);

    const listToggle = screen.getByTestId('exam-list-doctype-toggle');
    expect(listToggle.className).toContain('grid-cols-2');
    expect(listToggle.className).toContain('lg:flex-row');
    expect(listToggle.className).not.toContain('flex-col');
    expect(listToggle.parentElement?.className).toContain('flex-col');
    expect(listToggle.parentElement?.className).toContain('lg:flex-row');

    const mobileCardGrid = cardHeading[0].closest('.lg\\:hidden');
    expect(mobileCardGrid).not.toBeNull();
    expect(mobileCardGrid?.className).toContain('grid-cols-1');
    expect(mobileCardGrid?.className).not.toContain('sm:grid-cols-2');

    // Hero boards pill & Back to Image Tools hide after entering a category or exam
    expect(screen.queryByTestId('exam-boards-pill')).not.toBeInTheDocument();
    expect(screen.queryByText('Back to Image Tools')).not.toBeInTheDocument();

    // Open Judiciary exam resizer studio
    fireEvent.click(screen.getAllByRole('button', { name: /Use This/i })[0]);

    const resizerHeader = await screen.findByTestId('exam-resizer-header');
    expect(resizerHeader.className).toContain('flex-col');
    expect(resizerHeader.className).toContain('sm:flex-row');
    expect(resizerHeader.parentElement?.className).toContain('space-y-2.5');
    expect(resizerHeader.parentElement?.className).not.toContain('space-y-6');
    expect(screen.queryByText(/Target:\s*200×250px/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId('exam-boards-pill')).not.toBeInTheDocument();
    expect(screen.queryByText('Back to Image Tools')).not.toBeInTheDocument();

    // Document Type picker block is removed from the Resizer Studio screen
    expect(screen.queryByTestId('exam-doctype-list')).not.toBeInTheDocument();
    expect(screen.queryByText('Document Type')).not.toBeInTheDocument();

    // Portal Specifications fit cleanly in 3 side-by-side columns without stacking vertically or wrapping labels on mobile
    const specsGrid = screen.getByTestId('exam-specs-grid');
    expect(specsGrid.className).toContain('grid-cols-3');
    const dimLabel = screen.getByText('Dimensions');
    expect(dimLabel.className).toContain('whitespace-nowrap');
    expect(dimLabel.nextElementSibling?.className).toContain('whitespace-nowrap');
  });

  it('keeps Student Program modal/banner pills single-line and SubscriptionDownloadGate body full-width', () => {
    render(
      <BrowserRouter>
        <StudentBanner
          activePlanId="free"
          studentStatus={null}
          nextPlan={null}
          handleSelectPlan={vi.fn()}
          setIsStudentModalOpen={vi.fn()}
        />
        <StudentProgramModal
          isOpen={true}
          onClose={vi.fn()}
          onVerificationApproved={vi.fn()}
          onProceedToPayment={vi.fn()}
        />
        <SubscriptionDownloadGate
          gate={{
            isSubscriptionLocked: true,
            normalizedRequiredPlan: 'student',
            planLabel: 'Student Plan',
            shortPlanLabel: 'Student',
            toolName: 'Exam Photo & Signature',
            pricingUrl: '/pricing',
            userPlan: 'free',
            isAuthenticated: true,
          } as any}
        >
          <button type="button">Download</button>
        </SubscriptionDownloadGate>
      </BrowserRouter>
    );

    const modalBadge = screen.getByText('SPECIAL STUDENT PROGRAM');
    expect(modalBadge.parentElement?.className).toContain('whitespace-nowrap');
    expect(screen.getByText('₹99 / month').className).toContain('whitespace-nowrap');
    const modalHeader = modalBadge.closest('.relative');
    expect(modalHeader?.className).not.toContain('border-b');
    expect(modalHeader?.className).toContain('pb-2');

    expect(screen.queryByText('Special Student Program')).not.toBeInTheDocument();
    expect(screen.queryByText('Flat ₹99 / Month')).not.toBeInTheDocument();
    expect(screen.getByText(/Verify ID for ₹99 Plan/i)).toBeInTheDocument();

    const gateBox = screen.getByTestId('subscription-download-gate');
    const gateRequiredPill = screen.getByText('Upgrade Required').parentElement;
    expect(gateRequiredPill?.className).toContain('whitespace-nowrap');
    expect(gateBox.textContent).toContain('Upgrade to Download Your Files');
    expect(gateBox.textContent).toContain('You need to upgrade to proceed with downloading this result.');
    expect(gateBox.textContent).toContain('Upgrade to Download');
    expect(gateBox.textContent).not.toMatch(/\bstudent\b/i);
    expect(gateBox.textContent).not.toMatch(/\bsubscription\b/i);
  });

  it('uploads photo, processes via /image/exam-resize, renders verified output, and avoids namedate bleed on signature switch', async () => {
    const apiClientModule = await import('@/api/client');
    const postMock = vi.mocked(apiClientModule.default.post);
    postMock.mockResolvedValueOnce({
      data: {
        status: 'completed',
        output_file_id: 'file-123',
        filename: 'exam_photo_350x450.jpg',
        download_url: '/api/files/download/file-123/exam_photo_350x450.jpg?token=abc',
        width: 350,
        height: 450,
        size_kb: 34.5,
        dpi: 300,
        format: 'JPEG',
        mode: 'photo',
      },
    } as any);

    renderComponent();
    fireEvent.click(screen.getByText(/Central Exams/i));
    await waitFor(() => expect(screen.getAllByText(/UPSC CSE\/NDA\/CDS/i).length).toBeGreaterThan(0));
    fireEvent.click(screen.getAllByRole('button', { name: /Use This/i })[0]);

    // Enable Name & Date Stamp in photo mode, then go back and switch to Signature on Screen 2 -> resets tab back to Strict Resizer + enhance checkbox visible
    fireEvent.click(await screen.findByRole('button', { name: /Name & Date Stamp/i }));
    fireEvent.click(screen.getByRole('button', { name: /Go back/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Signature/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /Use This/i })[0]);
    expect(await screen.findByText(/Whiten Paper & Enhance Pen Contrast/i)).toBeInTheDocument();

    // Go back, switch back to Passport Photo, reopen exam, and upload a file
    fireEvent.click(screen.getByRole('button', { name: /Go back/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Passport Photo/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /Use This/i })[0]);
    await waitFor(() => expect(screen.getByRole('button', { name: /Strict Resizer/i })).toBeInTheDocument());
    const input = document.querySelector('input[type="file"]') as HTMLInputElement;
    const sampleFile = new File(['imgbytes'], 'myphoto.jpg', { type: 'image/jpeg' });
    fireEvent.change(input, { target: { files: [sampleFile] } });

    const processBtn = await screen.findByRole('button', { name: /Generate Compliant Exam Photo/i });
    fireEvent.click(processBtn);

    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith(
        '/image/exam-resize',
        expect.any(FormData),
        expect.objectContaining({ headers: { 'Content-Type': 'multipart/form-data' } })
      );
    });
    const sentFd = postMock.mock.calls[0][1] as FormData;
    expect(sentFd.get('add_name_date')).toBeNull();
    expect(await screen.findByText('Exam Photo Generated!')).toBeInTheDocument();
    expect(screen.getByText(/34\.5 KB \(VERIFIED\)/i)).toBeInTheDocument();
    const resetBtn = screen.getByRole('button', { name: /Reset/i });
    expect(resetBtn.className).toContain('bg-red-600');
    expect(resetBtn.className).toContain('text-white');
  });
});
