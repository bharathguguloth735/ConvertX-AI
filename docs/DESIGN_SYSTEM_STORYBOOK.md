# 🎨 ConvertXAI — Design System & Storybook Documentation

> **Version**: 1.0.0  
> **Status**: Production-Grade (WCAG 2.1 AA Compliant)  
> **Target Framework**: React 18 + Vite 5 + Tailwind CSS + Lucide Icons  
> **Visual Testing**: Chromatic + Percy + Vitest  

---

## 1. Overview & Architecture

The ConvertXAI Design System provides a standardized, accessible, and high-performance collection of UI components powering the web application, document processing tools, AI intelligence modules, and marketing pages.

Every component in the design system is developed and cataloged using **Storybook** with automatic documentation (`autodocs`), strict TypeScript types, and visual regression snapshot test coverage.

### Component Taxonomy & Storybook Hierarchy

Stories are structured logically within the Storybook sidebar:

```text
├── Design System/
│   ├── Button          # Primary, Secondary, Danger, Ghost, Gradient, Loading
│   ├── Badge           # Pro, Student, Enterprise, Admin, New Feature
│   └── Cards           # ToolCard, AIFeatureCard, Interactive Hover Glow
└── Tools/Common/
    ├── ToolDropZone    # Drag & drop upload target, empty state, active state, file selected
    ├── ToolSpecsCard   # Accepted format badges, processing engine, payload limits
    └── ToolWorkflowSteps # 3-step visual guides for conversion pipelines
```

---

## 2. Design Tokens & Styling Foundations

ConvertXAI uses Tailwind CSS with dedicated design tokens for dark and light theme consistency.

### 2.1 Color Palette & Contrast Ratios (WCAG 2.1 AA)

| Token Name | Light Mode Value | Dark Mode Value | Usage & Accessibility |
|---|---|---|---|
| `brand-500` | `#6366f1` (Indigo) | `#818cf8` | Primary brand accent and focus rings |
| `surface-base` | `#ffffff` | `#020617` (Slate 950) | Root application background |
| `surface-card` | `#f8fafc` | `#0f172a` (Slate 900) | Card and modal containers |
| `text-primary` | `#0f172a` (Slate 900) | `#f8fafc` (Slate 50) | High-contrast headers ($\ge 7:1$) |
| `text-secondary` | `#475569` (Slate 600) | `#cbd5e1` (Slate 300) | Subheadings & descriptions ($\ge 4.5:1$) |
| `text-muted` | `#64748b` (Slate 500) | `#94a3b8` (Slate 400) | Auxiliary timestamps & metadata ($\ge 4.5:1$) |
| `status-emerald` | `#059669` | `#34d399` | Success status, student plan badge |
| `status-amber` | `#d97706` | `#fbbf24` | Pro subscription badge, warnings |
| `status-rose` | `#e11d48` | `#f43f5e` | Danger actions, destructive buttons |

### 2.2 Elevation & Focus Rings

- **Interactive Focus Visible**: All interactive components enforce dual-ring outline styling:
  ```css
  focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500
  ```
- **Motion & Reduced Motion**:
  - Global transitions default to `transition-all duration-200`.
  - Strictly respects system preference via CSS media query:
    ```css
    @media (prefers-reduced-motion: reduce) {
      *, ::before, ::after {
        animation-duration: 0.01ms !important;
        transition-duration: 0.01ms !important;
      }
    }
    ```

---

## 3. Core Component Catalog & Story Specifications

### 3.1 Button (`Design System/Button`)

Foundational interactive element supporting primary, secondary, danger, ghost, and gradient styling, along with accessible loading spinners and icon adornments.

#### Prop Specifications

| Prop | Type | Default | Description |
|---|---|---|---|
| `variant` | `'primary' \| 'secondary' \| 'danger' \| 'ghost' \| 'gradient'` | `'primary'` | Visual hierarchy styling |
| `size` | `'sm' \| 'md' \| 'lg'` | `'md'` | Physical padding and typography scale |
| `loading` | `boolean` | `false` | Shows animated spinner and sets `aria-busy="true"` |
| `disabled` | `boolean` | `false` | Disables pointer events and reduces opacity to 50% |
| `icon` | `React.ReactNode` | `undefined` | Adjacent decorative or informative icon |

#### Story Variations

- **`Primary`**: Main call-to-action (e.g., "Start Conversion").
- **`GradientMagic`**: High-emphasis purple-to-pink gradient for AI features.
- **`Secondary`**: Neutral slate button for non-primary actions.
- **`Danger`**: Rose-red styling for file deletions and destructive flows.
- **`LoadingState`**: Preloader animation with disabled interactions.

---

### 3.2 Badge (`Design System/Badge`)

Compact pill metadata tag for status indicators, roles, and plan tiers.

#### Prop Specifications

| Prop | Type | Default | Description |
|---|---|---|---|
| `label` | `string` | *(required)* | Text content displayed in the pill |
| `variant` | `'free' \| 'pro' \| 'student' \| 'enterprise' \| 'admin' \| 'new'` | `'free'` | Plan category with optional icon pairing |
| `size` | `'sm' \| 'md'` | `'md'` | Size scale (`sm` for tight cards, `md` for headers) |

#### Story Variations

- **`ProPlan`**: Amber pill with `<Crown />` icon.
- **`StudentDiscount`**: Emerald green pill with `<GraduationCap />` icon.
- **`Enterprise`**: Indigo pill with `<Sparkles />` icon.
- **`AdminBadge`**: Purple pill with `<Shield />` icon.
- **`NewFeature`**: Pink pill with subtle pulse animation.

---

### 3.3 Cards (`Design System/Cards`)

Interactive tool catalog card with hover zoom effects, gradient glow backdrops, and accessible semantics.

#### Prop Specifications

| Prop | Type | Default | Description |
|---|---|---|---|
| `title` | `string` | *(required)* | Human-readable tool title |
| `description` | `string` | *(required)* | Feature description |
| `category` | `string` | `'PDF Tools'` | Top-level grouping |
| `badge` | `string` | `undefined` | Optional status chip (e.g., `'POPULAR'`) |

#### Story Variations

- **`DefaultToolCard`**: Document utility layout (e.g., PDF Merger Studio).
- **`AIFeatureCard`**: Neural intelligence tool card with AI tags.

---

### 3.4 ToolDropZone (`Tools/Common/ToolDropZone`)

Universal file drag-and-drop target used across all 72+ ConvertXAI tools.

#### Prop Specifications

| Prop | Type | Description |
|---|---|---|
| `title` | `string` | Primary headline in the drop zone |
| `description` | `string` | Secondary format requirements |
| `acceptedFormats` | `string[]` | Formats displayed as chip badges |
| `maxSizeMB` | `number` | Size limit in megabytes |
| `isDragActive` | `boolean` | Drag-over visual indicator |
| `selectedFile` | `File` | File instance when uploaded |
| `uploadedFileName`| `string` | Name of selected file |

#### Story Variations

- **`EmptyState`**: Initial state waiting for file drop.
- **`DragActiveState`**: Highlighted state during active file dragging.
- **`FileSelectedState`**: Populated state showing file details and replace button.

---

### 3.5 ToolSpecsCard (`Tools/Common/ToolSpecsCard`)

Technical specifications box displaying supported formats, limits, and conversion engine.

#### Story Variations

- **`DefaultPDF`**: Standard PDF conversion engine specs.
- **`HighCapacityVideo`**: Hardware-accelerated FFmpeg 4K UHD transcoder specs.
- **`CustomEngine`**: WebAssembly Tesseract OCR v5.3 specs.

---

### 3.6 ToolWorkflowSteps (`Tools/Common/ToolWorkflowSteps`)

3-step visual sequence guiding users through document transformation workflows.

#### Story Variations

- **`DefaultWorkflow`**: Standard 3-step conversion flow.
- **`CustomPDFMergeWorkflow`**: Multi-file arrangement and merge guide.
- **`AIIntelligenceWorkflow`**: Gemini neural extraction flow.

---

## 4. Visual Regression Testing & CI Automation

Storybook component stories are integrated with **Chromatic** and **Percy** to catch visual regressions automatically:

```bash
# Run local visual regression snapshot suite
npm run test:visual

# Run Storybook dev server
npm run storybook

# Build static Storybook documentation bundle
npm run build-storybook
```

### Visual Regression Configuration Files

- **Chromatic** (`chromatic.config.json`): Configured for multi-viewport testing (`[375, 768, 1280]`) across mobile, tablet, and desktop breakpoints.
- **Percy** (`.percy.yml`): Disables CSS animations and waits for asset discovery before snapshot capture.
- **Automated Test Gate** (`src/test/visualRegression.test.tsx`): 10/10 automated snapshot assertions validating DOM structure and visual token integrity across viewports.

---

## 5. Guide: Authoring New Stories

When creating a new component story in `src/stories/`:

1. **Include Meta with `autodocs`**:
   ```typescript
   const meta: Meta<typeof MyComponent> = {
     title: 'Design System/MyComponent',
     component: MyComponent,
     tags: ['autodocs'],
     parameters: {
       docs: {
         description: {
           component: 'Detailed description of component purpose and usage.',
         },
       },
     },
     argTypes: {
       // Document every prop with control and description
     },
   };
   export default meta;
   ```
2. **Add TSDoc Comments to Every Story Export**:
   Each story variant (`Primary`, `Secondary`, `Disabled`) must include a descriptive JSDoc comment explaining its specific use-case.
3. **Verify Accessibility**:
   Ensure interactive elements have appropriate `:focus-visible` ring tokens, minimum $44 \times 44$px touch targets, and $\ge 4.5:1$ text contrast.
